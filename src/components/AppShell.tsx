import React, { useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  ClipboardPlus,
  FileCheck2,
  History,
  Users,
  Activity,
  BarChart3,
  BrainCircuit,
  FlaskConical,
  Database,
  ScanLine,
  MessageSquareText,
  BookOpen,
  FileDown,
  Bell,
  ShieldAlert,
  GraduationCap,
  Settings,
  HelpCircle,
  Shield,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  Search,
  Sun,
  Moon,
  LogOut,
  WifiOff,
  Globe,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useApp } from '../contexts/AppContext';
import { LANGUAGES, translate } from '../lib/i18n';
import type { NavModuleId, UserRole } from '../types/app';

interface NavItem {
  id: NavModuleId;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'Core' | 'Clinical' | 'Research & ML' | 'Tools & Safety' | 'System';
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', labelKey: 'navOverview', icon: LayoutDashboard, group: 'Core', roles: ['farmer', 'doctor_pending', 'researcher_pending', 'doctor', 'researcher', 'admin'] },
  { id: 'new_assessment', labelKey: 'navNewAssessment', icon: ClipboardPlus, group: 'Core', roles: ['farmer', 'doctor_pending', 'researcher_pending', 'doctor', 'researcher', 'admin'] },
  { id: 'assessment_results', labelKey: 'navResults', icon: FileCheck2, group: 'Core', roles: ['farmer', 'doctor_pending', 'researcher_pending', 'doctor', 'researcher', 'admin'] },
  { id: 'assessment_history', labelKey: 'navHistory', icon: History, group: 'Core', roles: ['farmer', 'doctor_pending', 'researcher_pending', 'doctor', 'researcher', 'admin'] },

  { id: 'patients', labelKey: 'navPatients', icon: Users, group: 'Clinical', roles: ['farmer', 'doctor_pending', 'doctor', 'admin'] },
  { id: 'exposure_monitoring', labelKey: 'navExposure', icon: Activity, group: 'Clinical', roles: ['farmer', 'doctor_pending', 'researcher_pending', 'doctor', 'researcher', 'admin'] },
  { id: 'analytics', labelKey: 'navAnalytics', icon: BarChart3, group: 'Clinical', roles: ['doctor', 'researcher', 'admin'] },

  { id: 'ml_performance', labelKey: 'navMlPerformance', icon: BrainCircuit, group: 'Research & ML', roles: ['doctor', 'researcher', 'admin'] },
  { id: 'research_lab', labelKey: 'navResearchLab', icon: FlaskConical, group: 'Research & ML', roles: ['researcher', 'admin'] },
  { id: 'dataset_management', labelKey: 'navDatasetMgmt', icon: Database, group: 'Research & ML', roles: ['researcher', 'admin'] },
  { id: 'academic_methodology', labelKey: 'navMethodology', icon: GraduationCap, group: 'Research & ML', roles: ['farmer', 'doctor_pending', 'researcher_pending', 'doctor', 'researcher', 'admin'] },

  { id: 'pesticide_scanner', labelKey: 'navScanner', icon: ScanLine, group: 'Tools & Safety', roles: ['farmer', 'doctor_pending', 'researcher_pending', 'doctor', 'researcher', 'admin'] },
  { id: 'ai_assistant', labelKey: 'navAssistant', icon: MessageSquareText, group: 'Tools & Safety', roles: ['farmer', 'doctor_pending', 'researcher_pending', 'doctor', 'researcher', 'admin'] },
  { id: 'knowledge_library', labelKey: 'navLibrary', icon: BookOpen, group: 'Tools & Safety', roles: ['farmer', 'doctor_pending', 'researcher_pending', 'doctor', 'researcher', 'admin'] },
  { id: 'reports', labelKey: 'navReports', icon: FileDown, group: 'Tools & Safety', roles: ['farmer', 'doctor_pending', 'researcher_pending', 'doctor', 'researcher', 'admin'] },
  { id: 'emergency', labelKey: 'navEmergency', icon: ShieldAlert, group: 'Tools & Safety', roles: ['farmer', 'doctor_pending', 'researcher_pending', 'doctor', 'researcher', 'admin'] },

  { id: 'notifications', labelKey: 'navNotifications', icon: Bell, group: 'System', roles: ['farmer', 'doctor_pending', 'researcher_pending', 'doctor', 'researcher', 'admin'] },
  { id: 'settings', labelKey: 'navSettings', icon: Settings, group: 'System', roles: ['farmer', 'doctor_pending', 'researcher_pending', 'doctor', 'researcher', 'admin'] },
  { id: 'help_support', labelKey: 'navHelp', icon: HelpCircle, group: 'System', roles: ['farmer', 'doctor_pending', 'researcher_pending', 'doctor', 'researcher', 'admin'] },
  { id: 'administration', labelKey: 'navAdmin', icon: Shield, group: 'System', roles: ['admin'] },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    profile,
    firebaseUser,
    isDemoMode,
    effectiveRole,
    isAdmin,
    isResearcher,
    activeModule,
    setActiveModule,
    setViewMode,
    notifications,
    patients,
    assessments,
    setSelectedAssessment,
    darkMode,
    toggleDarkMode,
    language,
    setLanguage,
    isOnline,
    logout,
    resendVerificationEmail,
  } = useApp();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');

  const roleForNav: UserRole = isAdmin
    ? 'admin'
    : effectiveRole === 'researcher' && !isResearcher
      ? 'researcher_pending'
      : effectiveRole;

  const allowedNavItems = useMemo(() => {
    return NAV_ITEMS.filter((item) => item.roles.includes(roleForNav));
  }, [roleForNav]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  // Keyboard shortcut Ctrl/Cmd + K for Command Palette
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const currentNav = NAV_ITEMS.find((i) => i.id === activeModule);
  const currentTitle = currentNav ? translate(language, currentNav.labelKey) : 'Overview';

  const groups = ['Core', 'Clinical', 'Research & ML', 'Tools & Safety', 'System'] as const;

  const cmdMatches = useMemo(() => {
    const q = cmdQuery.trim().toLowerCase();
    const modMatches = allowedNavItems
      .filter((m) => translate(language, m.labelKey).toLowerCase().includes(q))
      .slice(0, 6);
    const asmtMatches = q
      ? assessments
          .filter(
            (a) =>
              a.assessmentRef.toLowerCase().includes(q) ||
              (a.patientName || '').toLowerCase().includes(q) ||
              a.pesticideCategory.toLowerCase().includes(q)
          )
          .slice(0, 4)
      : [];
    const patMatches = q
      ? patients
          .filter(
            (p) =>
              p.name.toLowerCase().includes(q) ||
              p.patientCode.toLowerCase().includes(q) ||
              p.district.toLowerCase().includes(q)
          )
          .slice(0, 4)
      : [];
    return { modMatches, asmtMatches, patMatches };
  }, [cmdQuery, allowedNavItems, language, assessments, patients]);

  const roleDisplayLabel: Record<string, string> = {
    farmer: 'Agricultural Worker',
    doctor_pending: 'Doctor (Verification Pending)',
    researcher_pending: 'Researcher (Verification Pending)',
    doctor: 'Verified Healthcare Professional',
    researcher: 'ML Researcher',
    admin: 'Administrator',
  };

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full bg-[#0B2E22] text-emerald-50 select-none">
      {/* Sidebar Header */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-emerald-900/70 shrink-0">
        <button
          type="button"
          onClick={() => setViewMode('landing')}
          className="flex items-center gap-2.5 text-white font-bold tracking-tight cursor-pointer overflow-hidden"
        >
          <BrandLogo size={26} inverted />
          {(!collapsed || isMobile) && (
            <span className="text-base whitespace-nowrap truncate">AgroShield AI</span>
          )}
        </button>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="p-1.5 rounded-lg text-emerald-200 hover:bg-emerald-900/60 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 rounded-lg text-emerald-300/80 hover:text-white hover:bg-emerald-900/60 cursor-pointer"
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Scrollable Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {groups.map((grp) => {
          const items = allowedNavItems.filter((i) => i.group === grp);
          if (items.length === 0) return null;
          return (
            <div key={grp} className="space-y-1">
              {(!collapsed || isMobile) && (
                <div className="px-2.5 pb-1 text-[11px] font-medium text-emerald-300/60">
                  {grp}
                </div>
              )}
              {items.map((item) => {
                const Icon = item.icon;
                const active = activeModule === item.id;
                const isEmergency = item.id === 'emergency';
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={collapsed && !isMobile ? translate(language, item.labelKey) : undefined}
                    onClick={() => {
                      setActiveModule(item.id);
                      setMobileOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-xs sm:text-[13px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-600/25 text-white border border-emerald-500/40'
                        : isEmergency
                          ? 'text-red-200 hover:bg-red-900/40 hover:text-white border border-transparent'
                          : 'text-emerald-100/80 hover:bg-emerald-900/50 hover:text-white border border-transparent'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isEmergency ? 'text-red-300' : active ? 'text-emerald-300' : 'text-emerald-300/75'
                      }`}
                    />
                    {(!collapsed || isMobile) && (
                      <span className="truncate flex-1 text-left">
                        {translate(language, item.labelKey)}
                      </span>
                    )}
                    {(!collapsed || isMobile) && item.id === 'notifications' && unreadCount > 0 && (
                      <span className="font-mono text-[11px] tabular-nums text-emerald-300">
                        {unreadCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* Account Footer */}
      <div className="p-3 border-t border-emerald-900/70 shrink-0">
        {(!collapsed || isMobile) ? (
          <div className="flex items-center justify-between gap-2 px-2 py-1.5">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate">
                {isDemoMode ? 'Educational Demo User' : profile?.displayName || firebaseUser?.email}
              </div>
              <div className="text-[11px] text-emerald-300/80 truncate">
                {roleDisplayLabel[roleForNav] || roleForNav}
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              title="Sign Out"
              className="p-2 rounded-lg text-emerald-200 hover:text-white hover:bg-emerald-900/70 cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={logout}
            title="Sign Out"
            className="w-full flex justify-center p-2 rounded-lg text-emerald-200 hover:text-white hover:bg-emerald-900/70 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8FAF9] dark:bg-[#09120E] text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 sticky top-0 h-screen transition-[width] duration-200 ${
          collapsed ? 'w-[68px]' : 'w-[256px]'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 max-w-[85vw] h-full shadow-2xl">{renderSidebarContent(true)}</div>
          <div
            className="flex-1 bg-black/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      {/* Main Content Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Workspace Header */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-[#0D1A14]/95 backdrop-blur border-b border-slate-200 dark:border-emerald-950 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-emerald-950 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-400 dark:text-slate-500">AgroShield AI</span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700">/</span>
              <h1 className="font-semibold text-slate-900 dark:text-white truncate">{currentTitle}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="hidden md:flex items-center gap-2 px-3 py-1.5 text-xs text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-[#12241C] border border-slate-200 dark:border-emerald-900 rounded-lg hover:border-emerald-600 transition-colors cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Search...</span>
              <kbd className="font-mono text-[10px] text-slate-400 ml-2">Ctrl K</kbd>
            </button>

            <label className="hidden sm:flex items-center gap-1 px-2 py-1.5 text-xs text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-emerald-900 rounded-lg">
              <Globe className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as typeof language)}
                aria-label="Language"
                className="bg-transparent focus:outline-none cursor-pointer"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code} className="text-slate-900">
                    {l.native}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label="Toggle theme"
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-emerald-950 cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setActiveModule('new_assessment')}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0D3B2A] hover:bg-[#14533C] dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              New Assessment
            </button>
          </div>
        </header>

        {/* Contextual Notices (Offline, Demo Mode, Unverified Email) */}
        {!isOnline && (
          <div className="px-6 py-2.5 bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>
              Offline Mode — Knowledge Library, Emergency Assistance, and local Assessment Drafts remain available.
            </span>
          </div>
        )}

        {isDemoMode && (
          <div className="px-6 py-2 bg-emerald-50 dark:bg-emerald-950/40 border-b border-emerald-200 dark:border-emerald-900 text-xs text-emerald-900 dark:text-emerald-200 flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Educational Demo Mode:</strong> Displaying clearly labeled demonstration records. ML predictions still run on the live supervised learning backend.
            </span>
            <button
              type="button"
              onClick={() => setViewMode('auth')}
              className="font-semibold underline underline-offset-4 hover:text-emerald-700 cursor-pointer whitespace-nowrap"
            >
              Sign in for Firestore Cloud Sync
            </button>
          </div>
        )}

        {!isDemoMode && firebaseUser && !firebaseUser.emailVerified && (
          <div className="px-6 py-2 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
            <span>
              Verify your email ({firebaseUser.email}) to activate persistent Firestore record writes.
            </span>
            <button
              type="button"
              onClick={resendVerificationEmail}
              className="font-semibold underline underline-offset-4 cursor-pointer"
            >
              Resend Verification Email
            </button>
          </div>
        )}

        {/* Active Module Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Global Command Palette (Ctrl+K) */}
      {cmdOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-start justify-center pt-20 p-4"
          onClick={() => setCmdOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-900 rounded-2xl shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200 dark:border-emerald-900">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Jump to module, assessment ref, or worker..."
                className="w-full text-sm bg-transparent focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setCmdOpen(false)}
                className="text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                ESC
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto p-2 space-y-3">
              <div>
                <div className="px-2.5 py-1 text-[11px] font-medium text-slate-400">Navigation</div>
                {cmdMatches.modMatches.map((m) => {
                  const Icon = m.icon;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setActiveModule(m.id);
                        setCmdOpen(false);
                        setCmdQuery('');
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg hover:bg-slate-100 dark:hover:bg-emerald-950/60 text-left cursor-pointer"
                    >
                      <Icon className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                      <span>{translate(language, m.labelKey)}</span>
                    </button>
                  );
                })}
              </div>

              {cmdMatches.asmtMatches.length > 0 && (
                <div>
                  <div className="px-2.5 py-1 text-[11px] font-medium text-slate-400">Assessments</div>
                  {cmdMatches.asmtMatches.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => {
                        setSelectedAssessment(a);
                        setActiveModule('assessment_results');
                        setCmdOpen(false);
                        setCmdQuery('');
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 text-xs rounded-lg hover:bg-slate-100 dark:hover:bg-emerald-950/60 cursor-pointer"
                    >
                      <span className="font-mono">{a.assessmentRef} · {a.patientName || a.pesticideCategory}</span>
                      <span className="font-semibold">{a.predictedRisk} Risk</span>
                    </button>
                  ))}
                </div>
              )}

              {cmdMatches.patMatches.length > 0 && (
                <div>
                  <div className="px-2.5 py-1 text-[11px] font-medium text-slate-400">Workers & Patients</div>
                  {cmdMatches.patMatches.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setActiveModule('patients');
                        setCmdOpen(false);
                        setCmdQuery('');
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 text-xs rounded-lg hover:bg-slate-100 dark:hover:bg-emerald-950/60 cursor-pointer"
                    >
                      <span>{p.name} ({p.patientCode})</span>
                      <span className="text-slate-500">{p.district}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
