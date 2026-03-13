// ================================================================
//  controllers/admin.js — estadísticas y config del vendedor
// ================================================================

const { query, run, getOne } = require("../database");

// ── GET /api/admin/stats ───────────────────────────────────────
function getStats(req, res) {
  const sid = req.sellerId;

  const productos  = getOne("SELECT COUNT(*) as total FROM products WHERE seller_id = ?", [sid]);
  const disponible = getOne("SELECT COUNT(*) as total FROM products WHERE seller_id = ? AND estado='disponible'", [sid]);
  const vendidos   = getOne("SELECT COUNT(*) as total FROM products WHERE seller_id = ? AND estado='vendido'", [sid]);
  const pedidos    = getOne("SELECT COUNT(*) as total FROM orders WHERE seller_id = ?", [sid]);
  const pendientes = getOne("SELECT COUNT(*) as total FROM orders WHERE seller_id = ? AND estado='pendiente'", [sid]);
  const recaudado  = getOne("SELECT COALESCE(SUM(total),0) as total FROM orders WHERE seller_id = ? AND estado IN ('pagado','enviado')", [sid]);

  res.json({
    productos:         productos.total,
    disponibles:       disponible.total,
    vendidos:          vendidos.total,
    pedidos_total:     pedidos.total,
    pedidos_pendiente: pendientes.total,
    recaudado:         recaudado.total,
  });
}

module.exports = { getStats };
