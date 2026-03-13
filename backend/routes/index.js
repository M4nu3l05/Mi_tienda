// ================================================================
//  routes/index.js
// ================================================================

const express = require("express");
const router  = express.Router();
const rateLimit = require("express-rate-limit");

const { requireAuth }  = require("../middleware/auth");
const { upload }       = require("../middleware/upload");
const products = require("../controllers/products");
const orders   = require("../controllers/orders");
const sellers  = require("../controllers/sellers");
const admin    = require("../controllers/admin");
const images   = require("../controllers/images");

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { error: "Demasiados intentos de acceso. Espera 15 minutos." },
  standardHeaders: true,
  legacyHeaders: false,
});

router.post("/login", loginLimiter, sellers.login);
router.post("/logout", requireAuth, sellers.logout);
router.post("/sellers/register", sellers.register);
router.get ("/sellers/me", requireAuth, sellers.getProfile);
router.put ("/sellers/me", requireAuth, sellers.updateProfile);
router.get ("/sellers/me/config", requireAuth, sellers.getSellerConfig);
router.put ("/sellers/me/config", requireAuth, sellers.updateSellerConfig);

router.get("/products", products.getProducts);
router.get("/products/mine", requireAuth, products.getMyProducts);
router.get("/products/:id", products.getProduct);
router.post("/products", requireAuth, products.createProduct);
router.put("/products/:id", requireAuth, products.updateProduct);
router.delete("/products/:id", requireAuth, products.deleteProduct);

router.post("/orders", orders.createOrder);
router.get ("/orders", requireAuth, orders.getOrders);
router.get ("/orders/:id", requireAuth, orders.getOrder);
router.put ("/orders/:id/status", requireAuth, orders.updateOrderStatus);
router.post("/orders/release-expired", requireAuth, orders.releaseExpired);

router.get("/public/config", sellers.getPublicConfig);
router.get("/public/sellers", sellers.listPublicSellers);

router.post("/images/upload", requireAuth, upload.array("fotos", 5), images.uploadImages);
router.delete("/images/:filename", requireAuth, images.deleteImage);

router.get("/admin/stats", requireAuth, admin.getStats);

module.exports = router;
