// ================================================================
//  controllers/sellers.js — Registro, login y perfil de vendedores
// ================================================================

const { query, run, getOne } = require("../database");
const { verifyLogin, hashPassword } = require("../middleware/auth");

const SELLER_CONFIG_KEYS = [
  "banco_nombre", "banco_cuenta", "banco_titular",
  "banco_rut",    "banco_tipo",   "whatsapp_numero",
  "banco_email",
];
const VALID_GENEROS = ["", "F", "M", "O"];

function normalizeText(v, max = 120) {
  return String(v || "").replace(/[<>]/g, "").trim().slice(0, max);
}

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isStrongPassword(password) {
  return /^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(password || "");
}

async function register(req, res) {
  const nombre   = normalizeText(req.body.nombre, 60);
  const apellido = normalizeText(req.body.apellido, 60);
  const email    = normalizeEmail(req.body.email);
  const genero   = normalizeText(req.body.genero, 1).toUpperCase();
  const password = String(req.body.password || "");

  if (!nombre) return res.status(400).json({ error: "El nombre es obligatorio" });
  if (!apellido) return res.status(400).json({ error: "El apellido es obligatorio" });
  if (!email || !isValidEmail(email)) return res.status(400).json({ error: "Email inválido" });
  if (!VALID_GENEROS.includes(genero)) return res.status(400).json({ error: "Género inválido" });
  if (!isStrongPassword(password)) {
    return res.status(400).json({ error: "La contraseña debe tener al menos 8 caracteres, una letra y un número" });
  }

  const existing = getOne("SELECT id FROM sellers WHERE email = ?", [email]);
  if (existing) return res.status(409).json({ error: "Ya existe una cuenta con ese email" });

  const hash = await hashPassword(password);
  run(
    "INSERT INTO sellers(nombre, apellido, email, genero, password_hash) VALUES(?,?,?,?,?)",
    [nombre, apellido, email, genero, hash]
  );

  const newId  = query("SELECT last_insert_rowid() as id")[0].id;
  const seller = getOne("SELECT id, nombre, apellido, email, genero, created_at FROM sellers WHERE id = ?", [newId]);

  for (const key of SELLER_CONFIG_KEYS) {
    run("INSERT OR IGNORE INTO seller_config(seller_id, key, value) VALUES(?,?,?)", [newId, key, ""]);
  }

  res.status(201).json({ ok: true, seller });
}

async function login(req, res) {
  const email = normalizeEmail(req.body.email);
  const password = String(req.body.password || "");

  if (!email || !password) return res.status(400).json({ error: "Email y contraseña requeridos" });

  const result = await verifyLogin(email, password);
  if (!result) return res.status(401).json({ error: "Email o contraseña incorrectos" });

  const seller = getOne("SELECT id, nombre, apellido, email, genero FROM sellers WHERE id = ?", [result.sellerId]);
  res.json({ ok: true, token: result.token, seller });
}

function logout(_req, res) {
  res.json({ ok: true });
}

function getProfile(req, res) {
  const seller = getOne(
    "SELECT id, nombre, apellido, email, genero, created_at FROM sellers WHERE id = ?",
    [req.sellerId]
  );
  if (!seller) return res.status(404).json({ error: "Vendedor no encontrado" });
  res.json(seller);
}

async function updateProfile(req, res) {
  const nombre = req.body.nombre !== undefined ? normalizeText(req.body.nombre, 60) : undefined;
  const apellido = req.body.apellido !== undefined ? normalizeText(req.body.apellido, 60) : undefined;
  const genero = req.body.genero !== undefined ? normalizeText(req.body.genero, 1).toUpperCase() : undefined;
  const password_actual = String(req.body.password_actual || "");
  const nueva_password = String(req.body.nueva_password || "");

  if (genero !== undefined && !VALID_GENEROS.includes(genero)) {
    return res.status(400).json({ error: "Género inválido" });
  }

  if (nueva_password) {
    if (!password_actual) return res.status(400).json({ error: "Debes ingresar tu contraseña actual" });
    if (!isStrongPassword(nueva_password)) {
      return res.status(400).json({ error: "La nueva contraseña debe tener al menos 8 caracteres, una letra y un número" });
    }

    const seller = getOne("SELECT password_hash FROM sellers WHERE id = ?", [req.sellerId]);
    const { verifyPassword } = require("../middleware/auth");
    const ok = await verifyPassword(password_actual, seller.password_hash);
    if (!ok) return res.status(401).json({ error: "Contraseña actual incorrecta" });

    const hash = await hashPassword(nueva_password);
    run("UPDATE sellers SET password_hash = ? WHERE id = ?", [hash, req.sellerId]);
  }

  if (nombre !== undefined && !nombre) return res.status(400).json({ error: "El nombre no puede quedar vacío" });
  if (apellido !== undefined && !apellido) return res.status(400).json({ error: "El apellido no puede quedar vacío" });

  if (nombre !== undefined) run("UPDATE sellers SET nombre = ? WHERE id = ?", [nombre, req.sellerId]);
  if (apellido !== undefined) run("UPDATE sellers SET apellido = ? WHERE id = ?", [apellido, req.sellerId]);
  if (genero !== undefined) run("UPDATE sellers SET genero = ? WHERE id = ?", [genero, req.sellerId]);

  res.json({ ok: true });
}

function getSellerConfig(req, res) {
  const rows = query("SELECT key, value FROM seller_config WHERE seller_id = ?", [req.sellerId]);
  res.json(Object.fromEntries(rows.map(r => [r.key, r.value])));
}

function updateSellerConfig(req, res) {
  for (const key of SELLER_CONFIG_KEYS) {
    if (req.body[key] !== undefined) {
      run(
        "INSERT INTO seller_config(seller_id,key,value) VALUES(?,?,?) ON CONFLICT(seller_id,key) DO UPDATE SET value=excluded.value",
        [req.sellerId, key, normalizeText(req.body[key], 180)]
      );
    }
  }
  res.json({ ok: true });
}

function listPublicSellers(_req, res) {
  const sellers = query("SELECT id, nombre, apellido FROM sellers ORDER BY nombre ASC");
  res.json(sellers);
}

function getPublicConfig(req, res) {
  const { seller_id } = req.query;

  // Fallback base: config global (admin_config)
  const fallbackRows = query(
    "SELECT key, value FROM admin_config WHERE key IN ('banco_nombre','banco_cuenta','banco_titular','banco_rut','banco_tipo','banco_email','whatsapp_numero')"
  );
  const fallback = Object.fromEntries(fallbackRows.map(r => [r.key, r.value]));

  if (seller_id) {
    const sellerRows = query("SELECT key, value FROM seller_config WHERE seller_id = ?", [seller_id]);
    const sellerCfg  = Object.fromEntries(sellerRows.map(r => [r.key, r.value]));
    // Mezclar: datos del seller tienen prioridad, pero se completan con fallback global
    return res.json({ ...fallback, ...sellerCfg });
  }

  res.json(fallback);
}

module.exports = { register, login, logout, getProfile, updateProfile, getSellerConfig, updateSellerConfig, listPublicSellers, getPublicConfig };
