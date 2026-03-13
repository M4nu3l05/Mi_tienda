// ================================================================
//  js/api.js — Cliente HTTP con manejo de sesión JWT
// ================================================================

const API_BASE = "/api";

// ── Utilidades JWT (decodificación local, sin verificar firma) ─
// Permite leer la fecha de expiración sin hacer un round-trip al servidor.
const jwt = {
  /** Decodifica el payload de un JWT (solo base64, no verifica firma). */
  decode(token) {
    try {
      const part = token.split(".")[1];
      if (!part) return null;
      const normalized = part.replace(/-/g, "+").replace(/_/g, "/");
      const pad = normalized.length % 4 ? "=".repeat(4 - (normalized.length % 4)) : "";
      return JSON.parse(atob(normalized + pad));
    } catch { return null; }
  },

  /** Devuelve true si el token existe y aún no expiró (margen 60 s). */
  isValid(token) {
    if (!token) return false;
    const payload = this.decode(token);
    if (!payload?.exp) return false;
    return payload.exp > Math.floor(Date.now() / 1000) + 60;
  },

  /** Segundos que faltan para que expire (puede ser negativo). */
  secondsLeft(token) {
    const payload = this.decode(token);
    if (!payload?.exp) return -1;
    return payload.exp - Math.floor(Date.now() / 1000);
  },
};

// ── Evento global de sesión expirada ──────────────────────────
// Cualquier módulo puede escuchar "auth:expired" para reaccionar.
function emitExpired(reason) {
  window.dispatchEvent(new CustomEvent("auth:expired", { detail: { reason } }));
}

// ── Limpieza de sesión local ───────────────────────────────────
function clearSession() {
  localStorage.removeItem("seller_token");
  localStorage.removeItem("seller_data");
}

function notifySessionChange(type, message) {
  try {
    localStorage.setItem("seller_session_event", JSON.stringify({
      type,
      message: message || "",
      at: Date.now()
    }));
  } catch {}
}

// ── apiFetch: cliente centralizado con interceptor 401 ─────────
async function apiFetch(path, options = {}) {
  const token = localStorage.getItem("seller_token");

  // Verificación local antes de siquiera hacer el request:
  // si el token ya expiró localmente, salir de inmediato.
  if (token && !jwt.isValid(token)) {
    clearSession();
    emitExpired("token_expired_local");
    throw new Error("Sesión expirada. Inicia sesión nuevamente.");
  }

  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(token ? { "x-admin-token": token, "Authorization": `Bearer ${token}` } : {}),
      ...options.headers,
    },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  // Interceptor global de 401: sesión rechazada por el servidor
  if (res.status === 401) {
    clearSession();
    emitExpired("server_401");
    throw new Error("Sesión expirada. Inicia sesión nuevamente.");
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
  return data;
}

// ── api: métodos de negocio ────────────────────────────────────
const api = {
  // Expone utilidades JWT para uso desde admin.html
  jwt,
  clearSession,
  emitExpired,
  notifySessionChange,

  uploadImages: async (files) => {
    const token = localStorage.getItem("seller_token");

    if (token && !jwt.isValid(token)) {
      clearSession();
      emitExpired("token_expired_local");
      throw new Error("Sesión expirada. Inicia sesión nuevamente.");
    }

    const form = new FormData();
    for (const f of files) form.append("fotos", f);

    const res = await fetch(`${API_BASE}/images/upload`, {
      method: "POST",
      headers: token ? { "x-admin-token": token, "Authorization": `Bearer ${token}` } : {},
      body: form,
    });

    if (res.status === 401) {
      clearSession();
      emitExpired("server_401");
      throw new Error("Sesión expirada. Inicia sesión nuevamente.");
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
    return data;
  },

  deleteImage:    (filename)      => apiFetch(`/images/${filename}`, { method: "DELETE" }),

  getProducts:    (params = {})   => {
    const qs = new URLSearchParams(params).toString();
    return apiFetch(`/products${qs ? "?" + qs : ""}`);
  },
  getProduct:     (id)            => apiFetch(`/products/${id}`),
  getMyProducts:  (params = {})   => {
    const qs = new URLSearchParams(params).toString();
    return apiFetch(`/products/mine${qs ? "?" + qs : ""}`);
  },
  createProduct:  (data)          => apiFetch("/products",      { method: "POST", body: data }),
  updateProduct:  (id, data)      => apiFetch(`/products/${id}`, { method: "PUT",  body: data }),
  deleteProduct:  (id)            => apiFetch(`/products/${id}`, { method: "DELETE" }),

  createOrder:    (payload)       => apiFetch("/orders",                   { method: "POST", body: payload }),
  getOrders:      (params = {})   => {
    const qs = new URLSearchParams(params).toString();
    return apiFetch(`/orders${qs ? "?" + qs : ""}`);
  },
  getOrder:       (id)            => apiFetch(`/orders/${id}`),
  updateOrderStatus: (id, estado) => apiFetch(`/orders/${id}/status`,      { method: "PUT",  body: { estado } }),
  releaseExpired: ()              => apiFetch("/orders/release-expired",   { method: "POST" }),

  register:       (data)          => apiFetch("/sellers/register",         { method: "POST", body: data }),
  login:          (email, pass)   => apiFetch("/login",                    { method: "POST", body: { email, password: pass } }),
  logout:         ()              => apiFetch("/logout",                   { method: "POST" }),
  getProfile:     ()              => apiFetch("/sellers/me"),
  updateProfile:  (data)          => apiFetch("/sellers/me",               { method: "PUT",  body: data }),
  getSellerConfig:  ()            => apiFetch("/sellers/me/config"),
  updateSellerConfig: (data)      => apiFetch("/sellers/me/config",        { method: "PUT",  body: data }),

  getPublicConfig: (seller_id)    => apiFetch(`/public/config${seller_id ? "?seller_id=" + seller_id : ""}`),
  getStats:        ()             => apiFetch("/admin/stats"),
};

window.api = api;
