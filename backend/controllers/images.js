// ================================================================
//  controllers/images.js — Upload y eliminación de imágenes
// ================================================================

const fs   = require("fs");
const path = require("path");
const { UPLOAD_DIR } = require("../middleware/upload");

// ── POST /api/images/upload ────────────────────────────────────
// Recibe uno o más archivos en el campo "fotos"
// Devuelve array de URLs públicas
function uploadImages(req, res) {
  if (!req.files || req.files.length === 0) {
    return res.status(400).json({ error: "No se recibió ninguna imagen" });
  }

  const urls = req.files.map(f => `/uploads/${f.filename}`);
  res.status(201).json({ ok: true, urls });
}

// ── DELETE /api/images/:filename ───────────────────────────────
// Solo puede borrar archivos dentro de UPLOAD_DIR
function deleteImage(req, res) {
  const { filename } = req.params;

  // Seguridad: solo nombre de archivo, sin rutas relativas
  if (filename.includes("/") || filename.includes("..") || !filename.startsWith("img_")) {
    return res.status(400).json({ error: "Nombre de archivo inválido" });
  }

  const filepath = path.join(UPLOAD_DIR, filename);

  if (!fs.existsSync(filepath)) {
    return res.status(404).json({ error: "Imagen no encontrada" });
  }

  fs.unlinkSync(filepath);
  res.json({ ok: true });
}

module.exports = { uploadImages, deleteImage };
