// ================================================================
//  database.js — con soporte multi-vendedor
// ================================================================

const path = require("path");
const fs   = require("fs");

const DB_PATH = path.join(__dirname, "..", "database", "store.db");

let db;
let SQL;

async function initDB() {
  if (db) return db;
  const initSqlJs = require("sql.js");
  SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  db.run("PRAGMA foreign_keys = ON");
  db.run("PRAGMA journal_mode = WAL");

  _createSchema();
  _runMigrations();
  _seedIfEmpty();
  save();
  return db;
}

function save() {
  if (!db) return;
  const data = db.export();
  const dir  = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

function _createSchema() {
  db.run(`
    CREATE TABLE IF NOT EXISTS sellers (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre        TEXT    NOT NULL,
      apellido      TEXT    NOT NULL DEFAULT '',
      email         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
      genero        TEXT    NOT NULL DEFAULT '',
      password_hash TEXT    NOT NULL,
      created_at    TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS seller_config (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      seller_id INTEGER NOT NULL REFERENCES sellers(id) ON DELETE CASCADE,
      key       TEXT    NOT NULL,
      value     TEXT    NOT NULL DEFAULT '',
      UNIQUE(seller_id, key)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS products (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      seller_id   INTEGER REFERENCES sellers(id) ON DELETE SET NULL,
      nombre      TEXT    NOT NULL,
      precio      INTEGER NOT NULL,
      talla       TEXT    NOT NULL DEFAULT '',
      estado      TEXT    NOT NULL DEFAULT 'disponible'
                          CHECK(estado IN ('disponible','reservado','vendido')),
      imagen      TEXT    NOT NULL DEFAULT '',
      descripcion TEXT    NOT NULL DEFAULT '',
      created_at  TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS orders (
      id_pedido      TEXT    PRIMARY KEY,
      seller_id      INTEGER REFERENCES sellers(id) ON DELETE SET NULL,
      cliente_nombre TEXT    NOT NULL,
      cliente_email  TEXT    NOT NULL DEFAULT '',
      cliente_tel    TEXT    NOT NULL DEFAULT '',
      fecha          TEXT    NOT NULL DEFAULT (datetime('now','localtime')),
      estado         TEXT    NOT NULL DEFAULT 'pendiente'
                             CHECK(estado IN ('pendiente','pagado','enviado','cancelado')),
      total          INTEGER NOT NULL DEFAULT 0,
      notas          TEXT    NOT NULL DEFAULT ''
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS order_items (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      pedido_id   TEXT    NOT NULL REFERENCES orders(id_pedido) ON DELETE CASCADE,
      producto_id INTEGER NOT NULL REFERENCES products(id),
      precio      INTEGER NOT NULL,
      nombre      TEXT    NOT NULL,
      talla       TEXT    NOT NULL DEFAULT ''
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS admin_config (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `);
}

function _runMigrations() {
  try { db.run("ALTER TABLE products ADD COLUMN seller_id INTEGER REFERENCES sellers(id) ON DELETE SET NULL"); } catch (_) {}
  try { db.run("ALTER TABLE orders   ADD COLUMN seller_id INTEGER REFERENCES sellers(id) ON DELETE SET NULL"); } catch (_) {}
}

function _seedIfEmpty() {
  // Solo configuración básica — sin productos de muestra
  db.run("INSERT OR IGNORE INTO admin_config(key,value) VALUES('whatsapp_numero','56912345678')");
  db.run("INSERT OR IGNORE INTO admin_config(key,value) VALUES('password_hash','ac9689e2272427085e35b9d3e3e8bed88cb3434828b43b86fc0596cad4c6e270')");
}

function query(sql, params = []) {
  const stmt = db.prepare(sql);
  const rows = [];
  stmt.bind(params);
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

function run(sql, params = []) {
  db.run(sql, params);
  save();
}

function getOne(sql, params = []) {
  return query(sql, params)[0] ?? null;
}

module.exports = { initDB, query, run, getOne, save };
