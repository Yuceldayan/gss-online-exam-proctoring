// src/api/http.js
//
// Tüm HTTP çağrılarının tek giriş noktası.
//
// ENV DEĞİŞKENİ:
//   VITE_API_BASE  → backend kök URL'i (örn. "http://localhost:8081")
//                    Boş bırakılırsa relative path kullanılır (Vite proxy senaryosu).
//
// EXPORT'LAR:
//   - getToken / setToken / clearToken         (token storage)
//   - decodeJwtPayload / decodeRoleFromJwt     (JWT helpers)
//   - api { get, post, put, patch, del }       (JSON HTTP client)
//   - API_BASE                                 (string, asset URL'leri kurmak için)
//   - resolveAssetUrl(path)                    (image vb. statik dosya URL'leri için)
//   - authFetch(path, options)                 (Authorization header'lı düz fetch — blob/stream için)
//   - STORAGE_PREFIX / THEME_KEY / LANG_KEY    (FAZ 3: namespace'li localStorage)

export const API_BASE = import.meta.env.VITE_API_BASE ?? "";

// ─── LocalStorage namespace (FAZ 3) ────────────────────────────────
// Tüm GSS key'leri "gss:" prefix'i altında — başka uygulamalarla çakışmasın.
// Eski key'leri (token, me, theme, lang) yenilerine migrate eden tek-seferlik
// fonksiyon aşağıda. Boot anında main.jsx'in import zincirinde otomatik çalışır.
export const STORAGE_PREFIX = "gss:";

const TOKEN_KEY = `${STORAGE_PREFIX}token`;
const ME_KEY    = `${STORAGE_PREFIX}me`;
export const THEME_KEY = `${STORAGE_PREFIX}theme`;
export const LANG_KEY  = `${STORAGE_PREFIX}lang`;

// Eski key → yeni key map (migration için)
const LEGACY_KEY_MAP = {
  token: TOKEN_KEY,
  me:    ME_KEY,
  theme: THEME_KEY,
  lang:  LANG_KEY,
};

/**
 * Eski (prefix'siz) localStorage key'lerini yeni prefix'li hâle taşır.
 * Tek seferlik bir migration — modül import edildiğinde otomatik çalışır.
 * Idempotent: aynı key zaten yenide varsa eskisini siler ve devam eder.
 */
(function migrateLocalStorageKeys() {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    for (const [oldKey, newKey] of Object.entries(LEGACY_KEY_MAP)) {
      const oldVal = window.localStorage.getItem(oldKey);
      if (oldVal == null) continue;
      // Yeni key zaten varsa eskiyi silmek yeterli; veriyi ezme
      if (window.localStorage.getItem(newKey) == null) {
        window.localStorage.setItem(newKey, oldVal);
      }
      window.localStorage.removeItem(oldKey);
    }
  } catch {
    // localStorage erişilemiyorsa (private mode vb.) sessizce yut
  }
})();

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(ME_KEY);
}

function base64UrlDecode(str) {
  try {
    const pad = "=".repeat((4 - (str.length % 4)) % 4);
    const base64 = (str + pad).replace(/-/g, "+").replace(/_/g, "/");

    return decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0"))
        .join("")
    );
  } catch {
    return "";
  }
}

export function decodeJwtPayload(token) {
  try {
    const part = token?.split(".")?.[1];
    if (!part) return null;

    const json = base64UrlDecode(part);
    return json ? JSON.parse(json) : null;
  } catch {
    return null;
  }
}

export function decodeRoleFromJwt(token) {
  const payload = decodeJwtPayload(token);

  const role =
    payload?.role ||
    payload?.authority ||
    (Array.isArray(payload?.authorities) ? payload.authorities[0] : null);

  if (typeof role === "string") return role;
  if (role && typeof role === "object" && role.authority) {
    return role.authority;
  }

  return null;
}

/**
 * Statik asset URL'i (görsel, foto vs.) kurar.
 *  - Tam URL (http(s)://) ise olduğu gibi döner
 *  - "/uploads/x.jpg" gibi relative path ise API_BASE ekler
 *  - Boş/null ise "" döner
 *
 * Backend `/uploads/**` ve `/api/admin/face-enrollments/{id}/photos/{kind}`
 * gibi yolları aynı origin'den serve ettiği için bu helper'la birleştiriyoruz.
 */
export function resolveAssetUrl(path) {
  if (!path) return "";
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  if (!API_BASE) return path; // proxy senaryosu — relative bırak
  if (path.startsWith("/")) return `${API_BASE}${path}`;
  return `${API_BASE}/${path}`;
}

/**
 * Auth header'lı düz fetch. JSON parse YAPMAZ — Response objesini döner.
 * Kullanım: blob/stream/binary download (örn. fetchPhotoBlobUrl).
 */
export async function authFetch(path, options = {}) {
  const token = getToken();
  const headers = { ...(options.headers || {}) };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  return fetch(`${API_BASE}${path}`, { ...options, headers });
}

async function request(path, options = {}) {
  const token = getToken();
  const headers = { ...(options.headers || {}) };
  const body = options.body;

  const isFormData =
    typeof FormData !== "undefined" && body instanceof FormData;

  if (body && !isFormData && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  if (isFormData) {
    delete headers["Content-Type"];
  }

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    body,
  });

  if (res.status === 204) {
    return null;
  }

  const contentType = res.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");

  const data = isJson
    ? await res.json().catch(() => null)
    : await res.text().catch(() => "");

  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      clearToken();
    }

    const message =
      (data && (data.message || data.error || data.detail)) ||
      (typeof data === "string" && data) ||
      `HTTP ${res.status}`;

    const err = new Error(message);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

function normalizeBody(body, options = {}) {
  if (body instanceof FormData) {
    return body;
  }

  if (options.body !== undefined) {
    return options.body;
  }

  if (body === undefined) {
    return undefined;
  }

  return JSON.stringify(body);
}

export const api = {
  get: (path, options = {}) =>
    request(path, {
      ...options,
      method: "GET",
    }),

  post: (path, body, options = {}) =>
    request(path, {
      ...options,
      method: "POST",
      body: normalizeBody(body, options),
    }),

  put: (path, body, options = {}) =>
    request(path, {
      ...options,
      method: "PUT",
      body: normalizeBody(body, options),
    }),

  patch: (path, body, options = {}) =>
    request(path, {
      ...options,
      method: "PATCH",
      body: normalizeBody(body, options),
    }),

  del: (path, options = {}) =>
    request(path, {
      ...options,
      method: "DELETE",
    }),
};