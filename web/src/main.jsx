import { StrictMode, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./i18n";
import { THEME_KEY } from "./api/http"; // FAZ 3: namespaced storage key

// ✅ Tek global CSS burada
import "./styles/global.css";

import CssBaseline from "@mui/material/CssBaseline";
import { ThemeProvider } from "@mui/material/styles";
import { getTheme } from "./theme";

function Root() {
  const [mode, setMode] = useState(() => {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === "dark" ? "dark" : "light";
  });

  const theme = useMemo(() => getTheme(mode), [mode]);

  // ✅ CSS tarafındaki body.dark ile senkron
  useEffect(() => {
    document.body.classList.toggle("dark", mode === "dark");
  }, [mode]);

  function toggleTheme() {
    setMode((prev) => {
      const next = prev === "light" ? "dark" : "light";
      localStorage.setItem(THEME_KEY, next);
      return next;
    });
  }

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <App mode={mode} toggleTheme={toggleTheme} />
    </ThemeProvider>
  );
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Root />
  </StrictMode>
);