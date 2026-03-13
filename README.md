# 👗 Tienda Ropa Segunda Mano — MVP v2.1

Plataforma ligera para que hasta **10 vendedoras** vendan ropa personal usada mediante **transferencia bancaria**. Sin pasarela de pago, sin marketplace complejo. Diseñada para simplicidad, estabilidad y uso desde celular.

---

## ✨ Funcionalidades

| Módulo | Descripción |
|--------|-------------|
| 🛍️ Catálogo público | Listado de prendas con fotos, talla, precio y estado |
| 🛒 Carrito | Agrupado por vendedora, separación automática al pagar |
| 📝 Checkout | Pedido por transferencia, número único generado automáticamente |
| 🔐 Multi-vendedor | Cada vendedora tiene su cuenta, productos y datos bancarios propios |
| 📸 Subida de fotos | Hasta 5 fotos por prenda, desde cámara o galería (móvil y PC) |
| 📦 Panel de vendedora | Gestión de prendas, pedidos y configuración bancaria |
| ⏱️ Liberación de reservas | Cancela pedidos sin pago después de 24h |
| 📱 Diseño responsive | Optimizado para celular, tablet y escritorio |

---

## 🏗️ Arquitectura

\`\`\`
tienda-ropa/
├── backend/
│   ├── controllers/
│   │   ├── sellers.js      ← Registro, login, perfil, config bancaria
│   │   ├── products.js     ← CRUD productos (validado por seller_id)
│   │   ├── orders.js       ← Pedidos, estado, liberación de reservas
│   │   ├── images.js       ← Upload y eliminación de imágenes
│   │   └── admin.js        ← Estadísticas por vendedora
│   ├── middleware/
│   │   ├── auth.js         ← JWT + requireAuth
│   │   └── upload.js       ← Multer, límite 5 MB, tipos permitidos
│   ├── routes/index.js     ← Todas las rutas API
│   ├── database.js         ← SQLite con sql.js (sin binarios nativos)
│   ├── server.js           ← Express, CORS, logger
│   ├── package.json
│   └── .env.example        ← Variables de entorno de ejemplo
├── frontend/
│   ├── index.html          ← Tienda pública (React 18 CDN + Babel)
│   ├── admin.html          ← Panel vendedora
│   ├── css/styles.css      ← Estilos mobile-first
│   ├── js/api.js           ← Cliente HTTP centralizado
│   └── uploads/            ← Imágenes subidas (generada automáticamente)
└── database/
    └── store.db            ← Se genera automáticamente al iniciar
\`\`\`

### Stack tecnológico

| Capa | Tecnología |
|------|-----------|
| Frontend | HTML · CSS · JavaScript · React 18 (CDN, sin build step) |
| Backend | Node.js · Express 4 |
| Base de datos | SQLite via sql.js (puro JS, sin binarios nativos) |
| Autenticación | JWT firmado manualmente con crypto (HMAC SHA-256) + bcryptjs para contraseñas |
| Archivos | Multer para upload de imágenes |

---

## 🚀 Instalación

### 1. Descomprimir el proyecto

\`\`\`bash
unzip micatalogo.zip
cd tienda-ropa
\`\`\`

### 2. Instalar dependencias

\`\`\`bash
cd backend
npm install
\`\`\`

### 3. Configurar variables de entorno

\`\`\`bash
cp .env.example .env
\`\`\`

Edita `.env`:

\`\`\`env
PORT=3001
JWT_SECRET=pon_aqui_una_clave_larga_y_aleatoria
CORS_ORIGIN=
NODE_ENV=development
LOG_REQUESTS=true
\`\`\`

> ⚠️ **Importante:** En producción cambia `JWT_SECRET` por una cadena larga y aleatoria. Nunca subas `.env` al repositorio.

### 4. Iniciar el servidor

\`\`\`bash
npm start
# o en modo desarrollo (reinicia automáticamente):
npm run dev
\`\`\`

### 5. Abrir en el navegador

| URL | Descripción |
|-----|-------------|
| `http://localhost:3001` | Tienda pública |
| `http://localhost:3001/admin.html` | Panel de vendedora |

---

## 👤 Primeros pasos (vendedora)

1. Abre `http://localhost:3001/admin.html`
2. Haz clic en **"Crear cuenta"**
3. Completa nombre, apellido, email y contraseña
4. Inicia sesión
5. Ve a **⚙️ Configuración → Datos de transferencia** y guarda tu banco y WhatsApp
6. Ve a **👚 Mis prendas → "Nueva prenda"** y publica tus productos con fotos

---

## 🛍️ Flujo de compra (compradora)

1. Navega el catálogo en `http://localhost:3001`
2. Agrega prendas al carrito (se separan automáticamente por vendedora)
3. Haz clic en **"Pagar carrito"** en el bloque de la vendedora
4. Completa tu nombre (email y teléfono opcionales)
5. Recibe el **número de pedido** (ej: `ORD-20260312-A3F2B1`)
6. Realiza la transferencia bancaria con ese número en el comentario
7. Envía el comprobante por WhatsApp

> Si hay prendas de múltiples vendedoras, se genera un pedido y transferencia separada por cada una.

---

## 🔌 API Endpoints

### Públicos

| Método | Ruta | Descripción |
|--------|------|-------------|
| `POST` | `/api/login` | Login → token JWT |
| `POST` | `/api/sellers/register` | Registrar nueva vendedora |
| `GET` | `/api/products` | Catálogo (`?estado=&seller_id=`) |
| `GET` | `/api/products/:id` | Detalle de producto |
| `POST` | `/api/orders` | Crear pedido (todos los items = mismo vendedor) |
| `GET` | `/api/public/config?seller_id=X` | Datos bancarios públicos |
| `GET` | `/api/public/sellers` | Lista de vendedoras |

### Protegidos (header `x-admin-token: <token>`)

| Método | Ruta | Descripción |
|--------|------|-------------|
| `POST` | `/api/logout` | Cerrar sesión |
| `GET/PUT` | `/api/sellers/me` | Perfil / editar perfil |
| `GET/PUT` | `/api/sellers/me/config` | Config bancaria |
| `GET` | `/api/products/mine` | Mis productos |
| `POST` | `/api/products` | Crear producto |
| `PUT/DELETE` | `/api/products/:id` | Editar / eliminar producto |
| `GET` | `/api/orders` | Mis pedidos |
| `GET` | `/api/orders/:id` | Detalle de pedido |
| `PUT` | `/api/orders/:id/status` | Cambiar estado |
| `POST` | `/api/orders/release-expired` | Liberar reservas vencidas |
| `POST` | `/api/images/upload` | Subir fotos (campo `fotos`) |
| `DELETE` | `/api/images/:filename` | Eliminar foto |
| `GET` | `/api/admin/stats` | Estadísticas propias |

---

## 🔧 Variables de entorno

| Variable | Default | Descripción |
|----------|---------|-------------|
| `PORT` | `3001` | Puerto del servidor |
| `JWT_SECRET` | *(requerido)* | Clave para tokens JWT |
| `CORS_ORIGIN` | `""` | Orígenes permitidos (vacío = localhost en dev) |
| `NODE_ENV` | `development` | `development` o `production` |
| `LOG_REQUESTS` | `true` | Log de requests en consola |

### Ejemplo producción

\`\`\`env
PORT=3001
JWT_SECRET=Xk9mP2qLrT8vNzJcFwHsYbEuAgDiOh5x
CORS_ORIGIN=https://mitienda.cl
NODE_ENV=production
LOG_REQUESTS=false
\`\`\`

---

## 🔒 Reglas de negocio

- **Un pedido = un vendedor.** El carrito agrupa por vendedora y genera pedidos separados. El backend rechaza pedidos con productos de distintas vendedoras.
- **Stock automático:** pedido creado → prendas a `reservado`. Pagado/enviado → `vendido`. Cancelado → `disponible`.
- **Reservas vencidas:** pedidos `pendiente` por más de 24h se liberan manualmente desde el panel.
- **Imágenes:** guardadas en `frontend/uploads/`, servidas en `/uploads/`. Máximo 5 fotos por prenda, 5 MB por archivo.

---

## 🚢 Despliegue en hosting

1. Sube todos los archivos **excepto** `node_modules/`, `.env` y `database/store.db`
2. En el servidor ejecuta `npm install` dentro de `backend/`
3. Crea `.env` con valores de producción
4. Inicia con PM2:
   \`\`\`bash
   npm install -g pm2
   pm2 start backend/server.js --name tienda-ropa
   pm2 save
   \`\`\`

### ¿Se pierden los usuarios al subir al hosting?

**Sin el `.db`:** la base de datos se crea vacía. Registra las cuentas reales desde el panel.

**Con el `.db`:** usuarios y datos quedan tal como estaban localmente.

Para eliminar solo las cuentas de prueba sin borrar el resto:

\`\`\`bash
node -e "
const { initDB, run } = require('./backend/database');
initDB().then(() => {
  run('DELETE FROM sellers');
  run('DELETE FROM seller_config');
  console.log('Cuentas de prueba eliminadas.');
  process.exit();
});
"
\`\`\`

---

*v2.1 — MVP para venta de ropa usada por transferencia bancaria*
