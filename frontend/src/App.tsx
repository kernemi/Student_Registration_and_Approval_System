import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './state/AuthContext.js';
import { ServiceStatusProvider, ServiceUnavailableBanner } from './state/ServiceStatus.js';
import { AppShell } from './components/AppShell.js';
import { IndexRedirect } from './components/IndexRedirect.js';
import { RequireRole } from './components/RequireRole.js';
import { RequireAuth } from './components/RequireAuth.js';
import { LandingPage } from './pages/LandingPage.js';
import { LoginPage } from './pages/LoginPage.js';
import { ApplicationFormPage } from './pages/ApplicationFormPage.js';
import { MyFeesPage } from './pages/MyFeesPage.js';
import { MockCheckoutPage } from './pages/MockCheckoutPage.js';
import { NotificationsPage } from './pages/NotificationsPage.js';
import { RegistrarApplicantPage } from './pages/RegistrarApplicantPage.js';
import { RegistrarDashboard } from './pages/RegistrarDashboard.js';
import { RegistrarReportsPage } from './pages/RegistrarReportsPage.js';
import { AdminDashboard } from './pages/AdminDashboard.js';
import { ItDashboard } from './pages/ItDashboard.js';
import { StudentDashboard } from './pages/StudentDashboard.js';
import { StudentHelpPage } from './pages/StudentHelpPage.js';
import { NotFoundPage } from './pages/NotFoundPage.js';

export function AppRoutes() {
  return (
    <>
      <ServiceUnavailableBanner />
      <Routes>
        <Route path="/" element={<IndexRedirect />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/checkout/mock" element={<MockCheckoutPage />} />
        <Route element={<AppShell />}>
          <Route
            path="/notifications"
            element={
              <RequireAuth>
                <NotificationsPage />
              </RequireAuth>
            }
          />
          <Route
            path="/admin"
            element={
              <RequireRole role="admin">
                <AdminDashboard />
              </RequireRole>
            }
          />
          <Route
            path="/it"
            element={
              <RequireRole role="it">
                <ItDashboard />
              </RequireRole>
            }
          />
          <Route
            path="/student"
            element={
              <RequireRole role="student">
                <StudentDashboard />
              </RequireRole>
            }
          />
          <Route
            path="/student/applications/new"
            element={
              <RequireRole role="student">
                <ApplicationFormPage />
              </RequireRole>
            }
          />
          <Route
            path="/student/fees"
            element={
              <RequireRole role="student">
                <MyFeesPage />
              </RequireRole>
            }
          />
          <Route
            path="/student/help"
            element={
              <RequireRole role="student">
                <StudentHelpPage />
              </RequireRole>
            }
          />
          <Route
            path="/student/applications/:applicationId/edit"
            element={
              <RequireRole role="student">
                <ApplicationFormPage />
              </RequireRole>
            }
          />
          <Route
            path="/registrar/applications/:applicationId"
            element={
              <RequireRole role="registrar">
                <RegistrarApplicantPage />
              </RequireRole>
            }
          />
          <Route
            path="/registrar/reports"
            element={
              <RequireRole roles={['registrar', 'admin']}>
                <RegistrarReportsPage />
              </RequireRole>
            }
          />
          <Route
            path="/registrar"
            element={
              <RequireRole role="registrar">
                <RegistrarDashboard />
              </RequireRole>
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
        <Route path="/welcome" element={<LandingPage />} />
      </Routes>
    </>
  );
}

export default function App() {
  return (
    <ServiceStatusProvider>
      <AuthProvider>
        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </ServiceStatusProvider>
  );
}
