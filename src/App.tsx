import React from 'react';
import { Toaster } from 'sonner';
import { AppProvider, useApp } from './contexts/AppContext';
import { ErrorBoundary } from './components/BrandLogo';
import { LandingPage } from './components/LandingPage';
import { AuthView } from './components/AuthView';
import { AppShell } from './components/AppShell';
import { OverviewDashboard } from './pages/OverviewDashboard';
import { AssessmentWizard } from './pages/AssessmentWizard';
import { AssessmentResultsPage } from './pages/AssessmentResultsPage';
import { AssessmentHistoryPage } from './pages/AssessmentHistoryPage';
import { PatientManagementPage } from './pages/PatientManagementPage';
import { MLPerformancePage } from './pages/MLPerformancePage';
import { ResearchLabPage } from './pages/ResearchLabPage';
import { AnalyticsExposurePage } from './pages/AnalyticsExposurePage';
import { PesticideScannerPage } from './pages/PesticideScannerPage';
import { AISafetyAssistantPage } from './pages/AISafetyAssistantPage';
import KnowledgeLibraryPage from './pages/KnowledgeLibraryPage';
import EmergencyPage from './pages/EmergencyPage';
import ReportsNotificationsPage from './pages/ReportsNotificationsPage';
import AcademicMethodologyPage from './pages/AcademicMethodologyPage';
import SettingsSupportPage from './pages/SettingsSupportPage';
import AdminDashboardPage from './pages/AdminDashboardPage';

function ModuleContent() {
  const { activeModule } = useApp();

  switch (activeModule) {
    case 'overview':
      return <OverviewDashboard />;
    case 'new_assessment':
      return <AssessmentWizard />;
    case 'assessment_results':
      return <AssessmentResultsPage />;
    case 'assessment_history':
      return <AssessmentHistoryPage />;
    case 'patients':
      return <PatientManagementPage />;
    case 'exposure_monitoring':
      return <AnalyticsExposurePage mode="exposure" />;
    case 'analytics':
      return <AnalyticsExposurePage mode="analytics" />;
    case 'ml_performance':
      return <MLPerformancePage />;
    case 'research_lab':
      return <ResearchLabPage initialTab="lab" />;
    case 'dataset_management':
      return <ResearchLabPage initialTab="dataset" />;
    case 'pesticide_scanner':
      return <PesticideScannerPage />;
    case 'ai_assistant':
      return <AISafetyAssistantPage />;
    case 'knowledge_library':
      return <KnowledgeLibraryPage />;
    case 'reports':
      return <ReportsNotificationsPage mode="reports" />;
    case 'notifications':
      return <ReportsNotificationsPage mode="notifications" />;
    case 'emergency':
      return <EmergencyPage />;
    case 'academic_methodology':
      return <AcademicMethodologyPage />;
    case 'settings':
      return <SettingsSupportPage mode="settings" />;
    case 'help_support':
      return <SettingsSupportPage mode="help_support" />;
    case 'administration':
      return <AdminDashboardPage />;
    default:
      return <OverviewDashboard />;
  }
}

function AgroShieldRouter() {
  const { viewMode, activeModule, firebaseUser, isDemoMode, authReady } = useApp();

  if (!authReady && viewMode === 'app' && activeModule !== 'emergency') {
    return (
      <div className="min-h-screen bg-[#f5f8f6] dark:bg-[#08100d] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-9 h-9 border-2 border-emerald-700 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            Initializing AgroShield AI workspace...
          </p>
        </div>
      </div>
    );
  }

  if (viewMode === 'landing') {
    return <LandingPage />;
  }

  if (viewMode === 'auth') {
    return <AuthView />;
  }

  // Emergency Assistance is always accessible publicly without signing in
  if (!firebaseUser && !isDemoMode) {
    if (activeModule === 'emergency') {
      return (
        <div className="min-h-screen bg-[#f5f8f6] dark:bg-[#08100d] text-slate-900 dark:text-slate-100 p-4 sm:p-8">
          <EmergencyPage />
        </div>
      );
    }
    return <AuthView />;
  }

  return (
    <AppShell>
      <ModuleContent />
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AgroShieldRouter />
        <Toaster position="top-right" richColors closeButton />
      </AppProvider>
    </ErrorBoundary>
  );
}
