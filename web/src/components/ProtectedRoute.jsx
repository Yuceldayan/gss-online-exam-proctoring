// src/components/ProtectedRoute.jsx
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { getToken, decodeRoleFromJwt, clearToken } from "../api/http";

function safeDecodeRole(token) {
  try {
    return decodeRoleFromJwt(token);
  } catch {
    return null;
  }
}

export default function ProtectedRoute({ allowRoles, children }) {
  const location = useLocation();
  const token = getToken();

  // Token yoksa login
  if (!token) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location.pathname + location.search }}
      />
    );
  }

  // Token var ama decode yok -> bozuk/expired
  const role = safeDecodeRole(token);
  if (!role) {
    clearToken();
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location.pathname + location.search }}
      />
    );
  }

  // Role check
  const needRoleCheck = Array.isArray(allowRoles) && allowRoles.length > 0;
  if (needRoleCheck && !allowRoles.includes(role)) {
    return (
      <Navigate
        to="/403"
        replace
        state={{ deniedFrom: location.pathname + location.search }}
      />
    );
  }

  return children ? children : <Outlet />;
}
