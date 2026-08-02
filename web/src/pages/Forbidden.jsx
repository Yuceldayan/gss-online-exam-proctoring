// src/pages/Forbidden.jsx
import { useMemo } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Box, Paper, Typography, Button, Stack, Chip } from "@mui/material";
import BlockRoundedIcon from "@mui/icons-material/BlockRounded";
import HomeRoundedIcon from "@mui/icons-material/HomeRounded";
import LoginRoundedIcon from "@mui/icons-material/LoginRounded";
import { clearToken, getToken, decodeRoleFromJwt } from "../api/http";

export default function Forbidden() {
  const nav = useNavigate();
  const location = useLocation();

  const token = getToken();
  const role = useMemo(() => {
    if (!token) return "GUEST";
    try {
      return decodeRoleFromJwt(token) || "UNKNOWN";
    } catch {
      return "UNKNOWN";
    }
  }, [token]);

  const deniedFrom = location.state?.deniedFrom || location.state?.from || "";

  return (
    <Box sx={{ minHeight: "70vh", display: "grid", placeItems: "center", px: 2 }}>
      <Paper
        variant="outlined"
        sx={{
          width: "100%",
          maxWidth: 680,
          borderRadius: 3,
          p: { xs: 2.5, sm: 3.5 },
        }}
      >
        <Stack direction="row" gap={1.2} alignItems="center">
          <BlockRoundedIcon />
          <Typography variant="h5" fontWeight={950}>
            403 — Yetkisiz Erişim
          </Typography>
          <Box sx={{ flex: 1 }} />
          <Chip label={`Role: ${role}`} variant="outlined" />
        </Stack>

        <Typography color="text.secondary" sx={{ mt: 1 }}>
          Bu sayfaya erişim yetkin yok. Eğer yanlış hesapla giriş yaptıysan çıkış yapıp tekrar deneyebilirsin.
        </Typography>

        {deniedFrom && (
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
            Denenen sayfa: <b>{deniedFrom}</b>
          </Typography>
        )}

        <Stack direction={{ xs: "column", sm: "row" }} gap={1} sx={{ mt: 2.5 }}>
          <Button
            variant="contained"
            startIcon={<HomeRoundedIcon />}
            onClick={() => nav("/dashboard", { replace: true })}
            sx={{ borderRadius: 2, fontWeight: 900, textTransform: "none" }}
          >
            Dashboard’a Dön
          </Button>

          <Button
            variant="outlined"
            startIcon={<LoginRoundedIcon />}
            onClick={() => {
              clearToken();
              nav("/login", { replace: true });
            }}
            sx={{ borderRadius: 2, fontWeight: 900, textTransform: "none" }}
          >
            Çıkış Yap / Login
          </Button>
        </Stack>
      </Paper>
    </Box>
  );
}
