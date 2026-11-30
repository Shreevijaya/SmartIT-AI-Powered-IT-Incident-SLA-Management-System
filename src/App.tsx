import { SmartITProvider, useSmartIT } from "./context/SmartITContext";
import { AppShell } from "./components/layout/AppShell";
import { LoginPage } from "./pages/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { IncidentsPage } from "./pages/IncidentsPage";
import { IncidentDetailsPage } from "./pages/IncidentDetailsPage";
import { SLAManagementPage } from "./pages/SLAManagementPage";
import { AIAssistantPage } from "./pages/AIAssistantPage";
import { KnowledgeBasePage } from "./pages/KnowledgeBasePage";
import { ReportsPage } from "./pages/ReportsPage";
import { UsersPage } from "./pages/UsersPage";
import { DepartmentsPage } from "./pages/DepartmentsPage";
import { NotificationsPage } from "./pages/NotificationsPage";
import { SettingsPage } from "./pages/SettingsPage";

function SmartITRouter() {
  const { currentUser, activePage } = useSmartIT();

  if (!currentUser) {
    return <LoginPage />;
  }

  return (
    <AppShell>
      {activePage === "dashboard" && <DashboardPage />}
      {activePage === "incidents" && <IncidentsPage />}
      {activePage === "incident-details" && <IncidentDetailsPage />}
      {activePage === "sla" && <SLAManagementPage />}
      {activePage === "ai-assistant" && <AIAssistantPage />}
      {activePage === "knowledge-base" && <KnowledgeBasePage />}
      {activePage === "reports" && <ReportsPage />}
      {activePage === "users" && <UsersPage />}
      {activePage === "departments" && <DepartmentsPage />}
      {activePage === "notifications" && <NotificationsPage />}
      {activePage === "settings" && <SettingsPage />}
    </AppShell>
  );
}

export default function App() {
  return (
    <SmartITProvider>
      <SmartITRouter />
    </SmartITProvider>
  );
}
