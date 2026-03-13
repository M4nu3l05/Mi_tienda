// ================================================================
//  server.js
// ================================================================
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const path = require("path");
const { initDB } = require("./database");

const PORT = process.env.PORT || 3001;
const LOG_REQUESTS = process.env.LOG_REQUESTS !== "false";
const NODE_ENV = process.env.NODE_ENV || "development";
const CORS_ORIGIN = process.env.CORS_ORIGIN || "";

function buildCorsOptions() {
  const allowList = CORS_ORIGIN
    ? CORS_ORIGIN.split(",").map(s => s.trim()).filter(Boolean)
    : (NODE_ENV === "production"
        ? []
        : ["http://localhost:3001", "http://127.0.0.1:3001", "http://localhost:5500", "http://127.0.0.1:5500"]);

  return {
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      if (allowList.includes(origin)) return callback(null, true);
      return callback(new Error("Origen no permitido por CORS"));
    },
    methods: ["GET", "POST", "PUT", "DELETE"],
    allowedHeaders: ["Content-Type", "x-admin-token", "Authorization"],
  };
}

async function startServer() {
  await initDB();
  console.log("✅  Base de datos inicializada");

  const app = express();
  app.use(cors(buildCorsOptions()));
  app.use(express.json({ limit: "2mb" }));

  if (LOG_REQUESTS) {
    app.use((req, _res, next) => {
      const ts = new Date().toISOString().slice(11, 23);
      console.log(`[${ts}] ${req.method} ${req.path}`);
      next();
    });
  }

  app.use(express.static(path.join(__dirname, "..", "frontend")));
  app.use("/uploads", express.static(path.join(__dirname, "..", "frontend", "uploads")));
  app.use("/api", require("./routes/index"));

  app.get("*", (req, res) => {
    res.sendFile(path.join(__dirname, "..", "frontend", "index.html"));
  });

  app.use((err, _req, res, _next) => {
    console.error("[ERROR]", err.message);
    if (String(err.message || "").includes("CORS")) {
      return res.status(403).json({ error: "Origen no permitido" });
    }
    res.status(500).json({ error: "Error interno del servidor" });
  });

  app.listen(PORT, () => {
    console.log(`
🛍️   Servidor en http://localhost:${PORT}`);
    console.log(`📦   API en http://localhost:${PORT}/api`);
    console.log(`🔐   Panel vendedor: http://localhost:${PORT}/admin.html`);
    console.log(`🌐   CORS permitido: ${CORS_ORIGIN || (NODE_ENV === "production" ? "(ninguno configurado)" : "localhost / 127.0.0.1")}`);
    console.log(`
   Registra tu cuenta en /admin.html → "Crear cuenta"
`);
  });
}

startServer().catch(err => { console.error("Error fatal:", err); process.exit(1); });
