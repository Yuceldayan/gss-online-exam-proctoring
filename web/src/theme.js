import { createTheme } from "@mui/material/styles";

export function getTheme(mode = "light") {
  const isDark = mode === "dark";

  return createTheme({
    palette: {
      mode,

      primary: {
        main: "#1D4ED8", // kurumsal mavi
      },

      background: {
        default: isDark ? "#0B1220" : "#F5F7FB",
        paper: isDark ? "#111827" : "#FFFFFF",
      },

      text: {
        primary: isDark ? "#E5E7EB" : "#0F172A",
        secondary: isDark ? "#94A3B8" : "#475569",
      },

      divider: isDark
        ? "rgba(255,255,255,0.08)"
        : "#E5E7EB",
    },

    shape: {
      borderRadius: 12,
    },

    typography: {
      fontFamily:
        "system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif",

      h4: { fontWeight: 900 },
      h5: { fontWeight: 900 },
      button: { fontWeight: 800 },
    },

    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            backgroundColor: isDark ? "#0B1220" : "#F5F7FB",
          },
        },
      },

      MuiPaper: {
        styleOverrides: {
          root: {
            border: isDark
              ? "1px solid rgba(255,255,255,0.08)"
              : "1px solid #E5E7EB",
          },
        },
      },

      MuiButton: {
        styleOverrides: {
          root: {
            textTransform: "none",
            borderRadius: 10,
          },
        },
      },
    },
  });
}
