// ================================================================
//  middleware/auth.js — bcrypt + JWT firmado con HMAC SHA-256
// ================================================================

const { getOne } = require("../database");
const crypto  = require("crypto");
const bcrypt  = require("bcryptjs");

const SALT_ROUNDS      = 10;
const SESSION_TTL_SEC  = 8 * 60 * 60; // 8 horas
const NODE_ENV         = process.env.NODE_ENV || "development";
const JWT_SECRET       = process.env.JWT_SECRET || "";

if (NODE_ENV === "production" && !JWT_SECRET) {
  console.error("ERROR: JWT_SECRET no está definido. Debes configurar JWT_SECRET en las variables de entorno.");
  process.exit(1);
}

const EFFECTIVE_JWT_SECRET = JWT_SECRET || "dev-only-jwt-secret-change-me";

function base64url(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function fromBase64url(input) {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad = normalized.length % 4 ? "=".repeat(4 - (normalized.length % 4)) : "";
  return Buffer.from(normalized + pad, "base64").toString("utf8");
}

function signJwt(payload, expiresInSec = SESSION_TTL_SEC) {
  const header = { alg: "HS256", typ: "JWT" };
  const exp = Math.floor(Date.now() / 1000) + expiresInSec;
  const body = { ...payload, exp };
  const encodedHeader = base64url(JSON.stringify(header));
  const encodedBody   = base64url(JSON.stringify(body));
  const data = `${encodedHeader}.${encodedBody}`;
  const signature = crypto
    .createHmac("sha256", EFFECTIVE_JWT_SECRET)
    .update(data)
    .digest("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
  return `${data}.${signature}`;
}

function verifyJwt(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [encodedHeader, encodedBody, signature] = parts;
  const data = `${encodedHeader}.${encodedBody}`;
  const expected = crypto
    .createHmac("sha256", EFFECTIVE_JWT_SECRET)
    .update(data)
    .digest("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const payload = JSON.parse(fromBase64url(encodedBody));
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

async function hashPassword(password) {
  return bcrypt.hash(password, SALT_ROUNDS);
}

async function verifyPassword(password, hash) {
  if (/^[0-9a-f]{64}$/.test(hash)) {
    const sha256 = crypto.createHash("sha256").update(password).digest("hex");
    return sha256 === hash;
  }
  return bcrypt.compare(password, hash);
}

async function verifyLogin(email, password) {
  const seller = getOne(
    "SELECT id, password_hash FROM sellers WHERE email = ?",
    [email.trim().toLowerCase()]
  );
  if (!seller) return null;
  const ok = await verifyPassword(password, seller.password_hash);
  if (!ok) return null;
  return { token: signJwt({ sid: seller.id }), sellerId: seller.id };
}

function requireAuth(req, res, next) {
  const token = req.headers["x-admin-token"] || (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return res.status(401).json({ error: "Token requerido" });

  const payload = verifyJwt(token);
  if (!payload?.sid) return res.status(401).json({ error: "Sesión expirada o inválida" });

  req.sellerId = payload.sid;
  req.auth = payload;
  next();
}

module.exports = { verifyLogin, requireAuth, hashPassword, verifyPassword, signJwt, verifyJwt, SESSION_TTL_SEC };
