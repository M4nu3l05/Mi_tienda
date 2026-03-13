// ================================================================
//  controllers/orders.js — pedidos, validaciones y reglas de estado
// ================================================================

const crypto = require("crypto");
const { query, run, getOne } = require("../database");

const VALID_ESTADOS = ["pendiente", "pagado", "enviado", "cancelado"];
const EXPIRY_HOURS = 24;
const STATUS_TRANSITIONS = {
  pendiente: ["pagado", "cancelado"],
  pagado: ["enviado"],
  enviado: [],
  cancelado: [],
};

function generateOrderId() {
  const ymd = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const random = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `ORD-${ymd}-${random}`;
}

function sanitize(str, max = 200) {
  return typeof str === "string" ? str.replace(/[<>]/g, "").trim().slice(0, max) : "";
}

function hydrateOrderItems(pedidoId) {
  return query(
    `SELECT oi.*, p.imagen
     FROM order_items oi
     LEFT JOIN products p ON p.id = oi.producto_id
     WHERE oi.pedido_id = ?`,
    [pedidoId]
  );
}

function createOrder(req, res) {
  const cliente_nombre = sanitize(req.body.cliente_nombre, 120);
  const cliente_email = sanitize(req.body.cliente_email || "", 120);
  const cliente_tel = sanitize(req.body.cliente_tel || "", 40);
  const notas = sanitize(req.body.notas || "", 350);
  const items = req.body.items;

  if (!cliente_nombre) return res.status(400).json({ error: "El nombre del cliente es obligatorio" });
  if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ error: "El carrito está vacío" });

  const ids = items.map(i => Number(i?.id)).filter(Boolean);
  const uniqueIds = [...new Set(ids)];
  if (uniqueIds.length !== ids.length) return res.status(400).json({ error: "No se permiten productos repetidos en un mismo pedido" });

  const problemas = [];
  let total = 0;
  let sellerId = null;
  const orderItems = [];

  for (const id of uniqueIds) {
    const p = getOne("SELECT * FROM products WHERE id = ?", [id]);
    if (!p) {
      problemas.push(`Producto ID ${id} no existe`);
      continue;
    }
    if (p.estado !== "disponible") {
      problemas.push(`"${p.nombre}" no está disponible (${p.estado})`);
      continue;
    }
    if (!sellerId) sellerId = p.seller_id || null;
    // REGLA CORE: un pedido = un vendedor. Si hay mezcla, se rechaza.
    if (p.seller_id && sellerId && p.seller_id !== sellerId) {
      return res.status(400).json({
        error: "Pedido inválido: todos los productos deben pertenecer al mismo vendedor",
        detalle: "Separa los productos por vendedor y crea un pedido distinto para cada uno",
      });
    }
    total += p.precio;
    orderItems.push({ producto_id: p.id, precio: p.precio, nombre: p.nombre, talla: p.talla, imagen: p.imagen });
  }

  if (problemas.length) return res.status(409).json({ error: "Productos no disponibles", detalle: problemas });

  const id_pedido = generateOrderId();
  run(
    "INSERT INTO orders(id_pedido, seller_id, cliente_nombre, cliente_email, cliente_tel, total, notas) VALUES(?,?,?,?,?,?,?)",
    [id_pedido, sellerId, cliente_nombre, cliente_email, cliente_tel, total, notas]
  );

  for (const oi of orderItems) {
    run("INSERT INTO order_items(pedido_id,producto_id,precio,nombre,talla) VALUES(?,?,?,?,?)", [id_pedido, oi.producto_id, oi.precio, oi.nombre, oi.talla]);
    run("UPDATE products SET estado = 'reservado' WHERE id = ?", [oi.producto_id]);
  }

  let banco = {};
  if (sellerId) {
    const rows = query("SELECT key, value FROM seller_config WHERE seller_id = ?", [sellerId]);
    banco = Object.fromEntries(rows.map(r => [r.key, r.value]));
  }
  if (!Object.keys(banco).length) {
    const rows = query("SELECT key, value FROM admin_config WHERE key LIKE 'banco_%' OR key='whatsapp_numero'");
    banco = Object.fromEntries(rows.map(r => [r.key, r.value]));
  }

  res.status(201).json({
    ok: true,
    id_pedido,
    total,
    items: orderItems,
    banco,
    seller_id: sellerId,
    mensaje: "Pedido creado. Realiza la transferencia con el número de pedido en el comentario.",
  });
}

function getOrders(req, res) {
  const { estado } = req.query;
  let sql = `SELECT o.* FROM orders o WHERE o.seller_id = ?`;
  const params = [req.sellerId];
  if (estado && VALID_ESTADOS.includes(estado)) { sql += " AND o.estado = ?"; params.push(estado); }
  sql += " ORDER BY o.fecha DESC";

  const orders = query(sql, params);
  for (const order of orders) order.items = hydrateOrderItems(order.id_pedido);
  res.json(orders);
}

function getOrder(req, res) {
  const order = getOne("SELECT * FROM orders WHERE id_pedido = ? AND seller_id = ?", [req.params.id, req.sellerId]);
  if (!order) return res.status(404).json({ error: "Pedido no encontrado" });
  order.items = hydrateOrderItems(req.params.id);
  res.json(order);
}

function updateOrderStatus(req, res) {
  const { estado } = req.body;
  const { id } = req.params;

  if (!VALID_ESTADOS.includes(estado)) {
    return res.status(400).json({ error: `estado debe ser: ${VALID_ESTADOS.join(", ")}` });
  }

  const order = getOne("SELECT * FROM orders WHERE id_pedido = ? AND seller_id = ?", [id, req.sellerId]);
  if (!order) return res.status(404).json({ error: "Pedido no encontrado" });
  if (order.estado === estado) return res.json({ ok: true, id_pedido: id, nuevo_estado: estado });

  const allowed = STATUS_TRANSITIONS[order.estado] || [];
  if (!allowed.includes(estado)) {
    return res.status(409).json({ error: `No se puede cambiar un pedido ${order.estado} a ${estado}` });
  }

  run("UPDATE orders SET estado = ? WHERE id_pedido = ?", [estado, id]);
  const items = query("SELECT producto_id FROM order_items WHERE pedido_id = ?", [id]);

  if (estado === "pagado" || estado === "enviado") {
    for (const item of items) run("UPDATE products SET estado = 'vendido' WHERE id = ?", [item.producto_id]);
  } else if (estado === "cancelado" && order.estado === "pendiente") {
    for (const item of items) run("UPDATE products SET estado = 'disponible' WHERE id = ?", [item.producto_id]);
  }

  res.json({ ok: true, id_pedido: id, nuevo_estado: estado });
}

function releaseExpired(req, res) {
  const cutoff = new Date(Date.now() - EXPIRY_HOURS * 60 * 60 * 1000).toISOString().replace("T", " ").slice(0, 19);
  const expired = query(
    `SELECT id_pedido FROM orders
     WHERE seller_id = ? AND estado = 'pendiente' AND fecha < ?`,
    [req.sellerId, cutoff]
  );

  let liberados = 0;
  for (const { id_pedido } of expired) {
    const items = query("SELECT producto_id FROM order_items WHERE pedido_id = ?", [id_pedido]);
    for (const item of items) run("UPDATE products SET estado = 'disponible' WHERE id = ?", [item.producto_id]);
    run("UPDATE orders SET estado = 'cancelado' WHERE id_pedido = ?", [id_pedido]);
    liberados++;
  }

  res.json({ ok: true, liberados, mensaje: `${liberados} pedido(s) vencido(s) liberado(s)` });
}

module.exports = { createOrder, getOrders, getOrder, updateOrderStatus, releaseExpired };
