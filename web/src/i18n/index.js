// src/i18n/index.js
//
// i18n (Internationalization) konfigürasyonu.
// react-i18next üzerine kurulu — TR (default) ve EN destekleniyor.
//
// Akış:
//   1. LanguageDetector localStorage'da "gss:lang" key'ini arar
//   2. Yoksa browser'ın navigator.language'ına bakar
//   3. Hâlâ yoksa fallbackLng = "tr" kullanılır
//   4. Kullanıcı dili değiştirince i18n.changeLanguage() çağrılır,
//      localStorage'a yazılır, bütün useTranslation() hook'ları
//      otomatik re-render olur.
//
// Kullanım (her component'te):
//   import { useTranslation } from "react-i18next";
//   const { t } = useTranslation();
//   <Typography>{t("login.title")}</Typography>

import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";

import tr from "./locales/tr.json";
import en from "./locales/en.json";

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      tr: { translation: tr },
      en: { translation: en },
    },
    fallbackLng: "tr",
    supportedLngs: ["tr", "en"],

    interpolation: {
      escapeValue: false, // React zaten XSS escape ediyor
    },

    detection: {
      // Sıralama: önce localStorage, sonra browser
      order: ["localStorage", "navigator"],
      // FAZ 3: gss: prefix'i (http.js LANG_KEY ile aynı string)
      lookupLocalStorage: "gss:lang",
      caches: ["localStorage"],
    },

    // Eksik key'leri uyar (geliştirme aşamasında faydalı)
    saveMissing: false,
    returnNull: false,
  });

export default i18n;