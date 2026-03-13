// ================================================================
//  controllers/products.js — con seller_id y validaciones reforzadas
// ================================================================

const { query, run, getOne } = require("../database");

const VALID_ESTADOS = ["disponible", "reservado", "vendido"];

function isValidUrl(url) {
  if (!url) return true;
  if (url.startsWith("/uploads/")) return true;
  try {
    new URL(url);
    return true;
  } catch {
    return false;
  }
}

function sanitize(str, max = 500) {
  if (typeof str !== "string") return str;
  return str.replace(/[<>]/g, "").trim().slice(0, max);
}

function normalizeTalla(talla) {
  if (talla === undefined || talla === null) return "";
  const clean = sanitize(String(talla), 20);
  if (!clean) return "";
  return clean.toUpperCase();
}

function isValidTalla(talla) {
  if (talla === undefined || talla === null || String(talla).trim() === "") return true;

  const cleanTalla = normalizeTalla(talla);

  // Letras válidas + talla única + tallas numéricas chilenas/europeas
  return /^(XS|S|M|L|XL|XXL|XXXL|ÚNICA|UNICA|\d{1,3})$/.test(cleanTalla);
}

function parseImageList(imagen) {
  if (!imagen) return [];
  if (typeof imagen !== "string") return [];
  if (imagen.startsWith("[")) {
    try {
      const arr = JSON.parse(imagen);
      return Array.isArray(arr) ? arr : [];
    } catch {
      throw new Error("El formato de imágenes no es válido");
    }
  }
  return [imagen];
}

function getProducts(req, res) {
  const { estado, seller_id } = req.query;
  let sql = `
    SELECT p.*, s.nombre as seller_nombre, s.apellido as seller_apellido
    FROM products p
    LEFT JOIN sellers s ON p.seller_id = s.id
  `;
  const params = [];
  const conds = [];

  if (estado && VALID_ESTADOS.includes(estado)) {
    conds.push("p.estado = ?");
    params.push(estado);
  }

  if (seller_id) {
    conds.push("p.seller_id = ?");
    params.push(seller_id);
  }

  if (conds.length) sql += " WHERE " + conds.join(" AND ");
  sql += " ORDER BY p.created_at DESC";

  res.json(query(sql, params));
}

function getMyProducts(req, res) {
  const { estado } = req.query;
  let sql = "SELECT * FROM products WHERE seller_id = ?";
  const params = [req.sellerId];

  if (estado && VALID_ESTADOS.includes(estado)) {
    sql += " AND estado = ?";
    params.push(estado);
  }

  sql += " ORDER BY created_at DESC";
  res.json(query(sql, params));
}

function getProduct(req, res) {
  const product = getOne(
    `SELECT p.*, s.nombre as seller_nombre, s.apellido as seller_apellido
     FROM products p LEFT JOIN sellers s ON p.seller_id = s.id
     WHERE p.id = ?`,
    [req.params.id]
  );

  if (!product) return res.status(404).json({ error: "Producto no encontrado" });
  res.json(product);
}

function validatePayload({ nombre, precio, talla, descripcion, imagen }) {
  if (nombre !== undefined && !sanitize(nombre, 120)) {
    throw new Error("El nombre es obligatorio");
  }

  if (precio !== undefined) {
    const p = parseInt(precio, 10);
    if (Number.isNaN(p) || p <= 0) {
      throw new Error("El precio debe ser un número positivo");
    }
  }

  if (talla !== undefined) {
    const cleanTalla = normalizeTalla(talla);
    if (cleanTalla && !isValidTalla(cleanTalla)) {
      throw new Error("La talla debe ser XS, S, M, L, XL, XXL, XXXL, Única o un número como 34, 36, 38, 40");
    }
  }

  if (descripcion !== undefined && sanitize(descripcion, 500).length > 500) {
    throw new Error("La descripción no puede superar los 500 caracteres");
  }

  if (imagen !== undefined) {
    const urls = parseImageList(imagen);
    for (const u of urls) {
      if (!isValidUrl(u)) {
        throw new Error("La URL de imagen no es válida: " + u);
      }
    }
  }
}

function createProduct(req, res) {
  try {
    const { nombre, precio, talla, descripcion, imagen } = req.body;
    validatePayload({ nombre, precio, talla, descripcion, imagen });

    run(
      "INSERT INTO products(seller_id, nombre, precio, talla, descripcion, imagen) VALUES(?,?,?,?,?,?)",
      [
        req.sellerId,
        sanitize(nombre, 120),
        parseInt(precio, 10),
        normalizeTalla(talla || ""),
        sanitize(descripcion || "", 500),
        sanitize(imagen || "", 4000),
      ]
    );

    const newId = query("SELECT last_insert_rowid() as id")[0].id;
    res.status(201).json(getOne("SELECT * FROM products WHERE id = ?", [newId]));
  } catch (err) {
    res.status(400).json({ error: err.message || "No se pudo crear el producto" });
  }
}

function updateProduct(req, res) {
  const { nombre, precio, talla, descripcion, imagen, estado } = req.body;
  const { id } = req.params;

  const existing = getOne("SELECT id, seller_id FROM products WHERE id = ?", [id]);
  if (!existing) return res.status(404).json({ error: "Producto no encontrado" });

  if (existing.seller_id && existing.seller_id !== req.sellerId) {
    return res.status(403).json({ error: "No tienes permiso para editar este producto" });
  }

  if (estado && !VALID_ESTADOS.includes(estado)) {
    return res.status(400).json({ error: `estado debe ser: ${VALID_ESTADOS.join(", ")}` });
  }

  try {
    validatePayload({ nombre, precio, talla, descripcion, imagen });

    run(
      `UPDATE products SET
         nombre      = COALESCE(?, nombre),
         precio      = COALESCE(?, precio),
         talla       = COALESCE(?, talla),
         descripcion = COALESCE(?, descripcion),
         imagen      = COALESCE(?, imagen),
         estado      = COALESCE(?, estado)
       WHERE id = ?`,
      [
        nombre !== undefined ? sanitize(nombre, 120) : null,
        precio !== undefined ? parseInt(precio, 10) : null,
        talla !== undefined ? normalizeTalla(talla) : null,
        descripcion !== undefined ? sanitize(descripcion, 500) : null,
        imagen !== undefined ? sanitize(imagen, 4000) : null,
        estado || null,
        id,
      ]
    );

    res.json(getOne("SELECT * FROM products WHERE id = ?", [id]));
  } catch (err) {
    res.status(400).json({ error: err.message || "No se pudo actualizar el producto" });
  }
}

function deleteProduct(req, res) {
  const existing = getOne("SELECT id, seller_id, estado FROM products WHERE id = ?", [req.params.id]);
  if (!existing) return res.status(404).json({ error: "Producto no encontrado" });

  if (existing.seller_id && existing.seller_id !== req.sellerId) {
    return res.status(403).json({ error: "No tienes permiso para eliminar este producto" });
  }

  if (existing.estado !== "disponible") {
    return res.status(409).json({ error: "No se puede eliminar un producto reservado o vendido" });
  }

  run("DELETE FROM products WHERE id = ?", [req.params.id]);
  res.json({ ok: true });
}

module.exports = {
  getProducts,
  getMyProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct
};