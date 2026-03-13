// ================================================================
//  middleware/upload.js — Manejo de imágenes con multer
//  Guarda en /frontend/uploads/  (servido estáticamente por Express)
// ================================================================

const multer = require("multer");
const path   = require("path");
const fs     = require("fs");
const crypto = require("crypto");

// Carpeta donde se guardan las imágenes
const UPLOAD_DIR = path.join(__dirname, "..", "..", "frontend", "uploads");

// Crear carpeta si no existe
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// Tipos MIME permitidos
const ALLOWED_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"];

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),

  filename: (_req, file, cb) => {
    const ext    = path.extname(file.originalname).toLowerCase() || ".jpg";
    const unique = crypto.randomBytes(8).toString("hex");
    cb(null, `img_${Date.now()}_${unique}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024,   // 5 MB máximo por imagen
    files: 5,                      // máximo 5 archivos a la vez
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_TYPES.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Solo se permiten imágenes (JPG, PNG, WEBP, GIF)"));
    }
  },
});

module.exports = { upload, UPLOAD_DIR };
