import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import ExamPage from "./pages/ExamPage";
import ExamLobby from "./pages/ExamLobby.jsx";
import Login from "./pages/Login.jsx";
import ForgotPassword from "./pages/ForgotPassword.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import AdminPanel from "./pages/AdminPanel.jsx";
import AdminFaceEnrollments from "./pages/AdminFaceEnrollments.jsx";
import TeacherQuestions from "./pages/TeacherQuestions.jsx";
import TeacherExams from "./pages/TeacherExams.jsx";
import TeacherAssessments from "./pages/TeacherAssessments.jsx";
import Forbidden from "./pages/Forbidden.jsx";

// STUDENT
import StudentExams from "./pages/StudentExams.jsx";
import StudentProfile from "./pages/StudentProfile.jsx";

// ✅ YENİ - Genel sayfalar (her rol için ortak)
import ProfilePage from "./pages/ProfilePage.jsx";
import SettingsPage from "./pages/SettingsPage.jsx";

import ProtectedRoute from "./components/ProtectedRoute.jsx";
import AppShell from "./components/AppShell.jsx";
import { getToken } from "./api/http";

export default function App({ mode, toggleTheme }) {
  const token = getToken();

  return (
    <BrowserRouter>
      <Routes>
        {/* PUBLIC */}
        <Route
          path="/login"
          element={<Login mode={mode} toggleTheme={toggleTheme} />}
        />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/403" element={<Forbidden />} />

        {/* ═══════════════════════════════════════════════════════════════
            AppShell wrapper — sidebar + header gösteren rotalar
            ═══════════════════════════════════════════════════════════════ */}
        <Route
          element={
            <ProtectedRoute>
              <AppShell mode={mode} toggleTheme={toggleTheme} />
            </ProtectedRoute>
          }
        >
          <Route path="/dashboard" element={<Dashboard />} />

          {/* ✅ YENİ - Genel: Profilim + Ayarlar (her rol erişebilir,
              yalnızca authenticated kontrolü gerek — ProtectedRoute
              outer wrapper'da zaten yapılıyor) */}
          <Route path="/profile" element={<ProfilePage />} />
          <Route
            path="/settings"
            element={<SettingsPage mode={mode} toggleTheme={toggleTheme} />}
          />

          {/* ADMIN */}
          <Route element={<ProtectedRoute allowRoles={["ADMIN"]} />}>
            <Route path="/admin" element={<AdminPanel />} />
            <Route path="/admin/face-enrollments" element={<AdminFaceEnrollments />} />
          </Route>

          {/* TEACHER + ADMIN */}
          <Route element={<ProtectedRoute allowRoles={["TEACHER", "ADMIN"]} />}>
            <Route path="/teacher/questions" element={<TeacherQuestions />} />
            <Route path="/teacher/exams" element={<TeacherExams />} />
            <Route path="/teacher/assessments" element={<TeacherAssessments />} />
          </Route>

          {/* STUDENT — sadece liste ve profil */}
          <Route element={<ProtectedRoute allowRoles={["STUDENT"]} />}>
            <Route path="/student/exams" element={<StudentExams />} />
            <Route path="/student/profile" element={<StudentProfile />} />
          </Route>
        </Route>

        {/* ═══════════════════════════════════════════════════════════════
            LOBBY + EXAM — AppShell YOK
            ═══════════════════════════════════════════════════════════════ */}
        <Route element={<ProtectedRoute allowRoles={["STUDENT"]} />}>
          <Route path="/exam/:examId/lobby" element={<ExamLobby />} />
          <Route path="/exam/:examId" element={<ExamPage />} />
        </Route>

        {/* DEFAULT */}
        <Route
          path="/"
          element={<Navigate to={token ? "/dashboard" : "/login"} replace />}
        />
        <Route
          path="*"
          element={<Navigate to={token ? "/dashboard" : "/login"} replace />}
        />
      </Routes>
    </BrowserRouter>
  );
}