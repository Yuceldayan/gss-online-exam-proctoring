// vite.config.js
//
// Vite konfigürasyonu — GSS Frontend
//
// ✅ HAFTA 8 — Bug #20 FIX:
//   Production build'de tüm console.* ve debugger çağrıları otomatik silinir.
//   Vite v5+ default minifier'ı esbuild'tir; "drop" seçeneği bytecode seviyesinde
//   bu çağrıları kaldırır — bundle boyutu küçülür, jüri DevTools açtığında temiz
//   bir console görür.
//
//   Dev modunda (npm run dev) console.* çağrıları DOKUNULMAZ; debugging için
//   gereklidir. Sadece "npm run build" çıktısı temizlenir.

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// defineConfig'in fonksiyonel formu — { mode } verilir, dev/prod ayırt edebiliriz
export default defineConfig(({ mode }) => {
  const isProd = mode === "production";

  return {
    plugins: [react()],

    server: {
      port: 5173,
      open: true,
      proxy: {
        "/api": {
          target: "http://127.0.0.1:8081", // ✅ 8081 + IPv4 (localhost yerine 127.0.0.1)
          changeOrigin: true,
          secure: false,
        },
        // ✅ Backend statik dosyaları (yüklenen kimlik kartı, selfie vs.)
        "/uploads": {
          target: "http://127.0.0.1:8081",
          changeOrigin: true,
          secure: false,
        },
      },
    },

    build: {
      sourcemap: true,   // Hata stack-trace'leri okunabilir kalsın
      outDir: "dist",
      // Default minifier zaten esbuild — explicit yazmak iyi pratik
      minify: "esbuild",
    },

    // ✅ HAFTA 8 — Bug #20: Production'da console.* + debugger sil
    //
    // Drop seçenekleri:
    //   - 'console'  → console.log, .warn, .error, .info, .debug HEPSİ
    //   - 'debugger' → "debugger;" statement'ları
    //
    // Eğer console.error'ları prod'da TUTMAK istersen (kritik hatalar için),
    // drop yerine pure kullan:
    //   pure: ['console.log', 'console.info', 'console.debug', 'console.warn']
    // Bu, error'ları korur ama diğerlerini tree-shake'ler.
    //
    // Bitirme projesi için hepsini silmek daha temiz — jüri DevTools açarsa
    // "spam" görmesin.
    esbuild: {
      drop: isProd ? ["console", "debugger"] : [],
    },
  };
});