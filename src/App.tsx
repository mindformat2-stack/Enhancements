import { lazy, Suspense, useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import {
  DEFAULT_PHASES,
  type CategoryName,
  type KeyStage,
  type PhaseItem,
  type WitnessCode,
} from './data/competitionData';
import { LanguageProvider, useLanguage } from './i18n/translations';
import { AuthProvider, OFFICIAL_MICROSOFT_EMAIL } from './contexts/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastProvider } from './components/Toast';
import { TopBar } from './components/TopBar';
import { HomeHub } from './components/HomeHub';
import { CheckCircle2, Loader2, X } from 'lucide-react';
import { ComputingWavesBackground, type WavePageVariant } from './components/ComputingWavesBackground';
import { LOGO_HORIZONTAL, SCHOOL_LOGO_NIS } from './lib/brandAssets';
import { parsePortalUrl, syncPortalUrl } from './lib/shareLinks';
import { db } from './lib/firebase';
import type { GalaHubTab, PortalView } from './types/portal';

// Route-level code splitting for secondary portal routes
const StudentHub = lazy(() =>
  import('./components/StudentHub').then((m) => ({ default: m.StudentHub })),
);
const QuestExplorer = lazy(() =>
  import('./components/QuestExplorer').then((m) => ({ default: m.QuestExplorer })),
);
const VisitGalaHub = lazy(() =>
  import('./components/VisitGalaHub').then((m) => ({ default: m.VisitGalaHub })),
);
const ParentWitnessStudio = lazy(() =>
  import('./components/ParentWitnessStudio').then((m) => ({ default: m.ParentWitnessStudio })),
);
const ResourceVault = lazy(() =>
  import('./components/ResourceVault').then((m) => ({ default: m.ResourceVault })),
);
const StaffPortalHub = lazy(() =>
  import('./components/StaffPortalHub').then((m) => ({ default: m.StaffPortalHub })),
);
const ResetPasswordView = lazy(() =>
  import('./components/ResetPasswordView').then((m) => ({ default: m.ResetPasswordView })),
);

function RouteLoadingFallback() {
  const { t } = useLanguage();
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 flex flex-col items-center justify-center gap-3 text-slate-500">
      <Loader2 className="w-6 h-6 text-[#B8860B] animate-spin" />
      <p className="text-xs font-medium">
        {t('Loading portal workspace...', 'جارٍ تحميل القسم...')}
      </p>
    </div>
  );
}

function PortalShell() {
  const { t } = useLanguage();
  const initialRoute = parsePortalUrl();
  const [activeView, setActiveView] = useState<PortalView>(initialRoute.view);
  const [galaTab, setGalaTab] = useState<GalaHubTab>(initialRoute.galaTab);
  const [activeStaffPanel, setActiveStaffPanel] = useState<'admin' | 'teacher' | 'judge'>(
    initialRoute.view === 'teacher' ? 'teacher' : initialRoute.view === 'judge' ? 'judge' : 'admin',
  );
  const [selectedLandmark, setSelectedLandmark] = useState<WitnessCode | 'ALL'>(initialRoute.landmark);
  const [selectedKeyStage, setSelectedKeyStage] = useState<KeyStage | 'ALL'>(initialRoute.ks);
  const [selectedSkill, setSelectedSkill] = useState<CategoryName | 'ALL'>(initialRoute.skill);
  const [selectedQuestId, setSelectedQuestId] = useState<string | null>(initialRoute.questId);
  const [phases, setPhases] = useState<PhaseItem[]>(DEFAULT_PHASES);
  const [resetLinkState, setResetLinkState] = useState<{
    oobCode?: string;
    vaultEmail?: string;
    vaultCode?: string;
    issuedAtMs: number | null;
    expiresAtMs: number | null;
  } | null>(null);
  const [resetSuccessBanner, setResetSuccessBanner] = useState(false);
  const [studentDefaultMode, setStudentDefaultMode] = useState<'signin' | 'signup'>(
    initialRoute.studentAuthMode,
  );

  // Detect automated password reset links (?mode=resetPassword&oobCode=... or ?mode=vaultReset&email=...&code=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    const oobCode = params.get('oobCode');
    const vaultEmail = params.get('email');
    const vaultCode = params.get('code');
    const resetReturn = params.get('resetReturn');
    const rawIssued = Number(params.get('issuedAt'));
    const rawExpires = Number(params.get('expiresAt'));
    const issuedAtMs = Number.isFinite(rawIssued) && rawIssued > 0 ? rawIssued : null;
    const expiresAtMs = Number.isFinite(rawExpires) && rawExpires > 0 ? rawExpires : null;

    if (mode === 'vaultReset' && vaultEmail && vaultCode && vaultCode.trim().length >= 10) {
      setResetLinkState({
        vaultEmail: vaultEmail.trim().toLowerCase(),
        vaultCode: vaultCode.trim().toUpperCase(),
        issuedAtMs,
        expiresAtMs,
      });
      return;
    }

    if (mode === 'resetPassword' && oobCode && oobCode.trim().length >= 8) {
      setResetLinkState({
        oobCode: oobCode.trim(),
        issuedAtMs,
        expiresAtMs,
      });
      return;
    }

    if (resetReturn === 'student' || resetReturn === 'staff') {
      if (resetReturn === 'student') setStudentDefaultMode('signin');
      setActiveView(resetReturn === 'student' ? 'student' : 'teacher');
      setResetSuccessBanner(true);
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  // Load live faculty-edited schedule if present
  useEffect(() => {
    const loadSchedule = async () => {
      try {
        const snap = await getDoc(doc(db, 'config', 'schedule'));
        if (snap.exists()) {
          const data = snap.data();
          if (Array.isArray(data.phases) && data.phases.length > 0) {
            setPhases(data.phases as PhaseItem[]);
          }
        }
      } catch {
        // Falls back cleanly to DEFAULT_PHASES
      }
    };
    void loadSchedule();
  }, []);

  // Keep shareable URL cleanly synchronised with active portal view and filters
  useEffect(() => {
    if (resetLinkState) return;
    syncPortalUrl({
      view: activeView,
      tab: activeView === 'gala' ? galaTab : undefined,
      ks: activeView === 'quests' ? selectedKeyStage : undefined,
      skill: activeView === 'quests' ? selectedSkill : undefined,
      landmark: activeView === 'quests' ? selectedLandmark : undefined,
      quest: activeView === 'quests' ? (selectedQuestId ?? undefined) : undefined,
    });
  }, [
    resetLinkState,
    activeView,
    galaTab,
    selectedKeyStage,
    selectedSkill,
    selectedLandmark,
    selectedQuestId,
  ]);

  const launchPhase = phases.find((p) => p.num === 2);
  const deadlinePhase = phases.find((p) => p.num === 6);
  const defaultLaunchPhase = DEFAULT_PHASES.find((p) => p.num === 2);
  const defaultDeadlinePhase = DEFAULT_PHASES.find((p) => p.num === 6);

  const handleExploreLandmark = (code: WitnessCode) => {
    setSelectedLandmark(code);
    setSelectedKeyStage('ALL');
    setSelectedSkill('ALL');
    setSelectedQuestId(null);
    setActiveView('quests');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleExploreTrack = (ks: KeyStage | 'ALL', skill: CategoryName | 'ALL') => {
    setSelectedLandmark('ALL');
    setSelectedKeyStage(ks);
    setSelectedSkill(skill);
    setSelectedQuestId(null);
    setActiveView('quests');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenGalaTab = (tab: GalaHubTab) => {
    setGalaTab(tab);
    setActiveView('gala');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigateView = (view: PortalView) => {
    if (view !== 'quests') {
      setSelectedLandmark('ALL');
      setSelectedKeyStage('ALL');
      setSelectedSkill('ALL');
      setSelectedQuestId(null);
    }
    if (view === 'admin' || view === 'teacher' || view === 'judge') {
      setActiveStaffPanel(view);
    }
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isStaffView =
    activeView === 'faculty' ||
    activeView === 'admin' ||
    activeView === 'teacher' ||
    activeView === 'judge';

  const staffInitialPanel: 'admin' | 'teacher' | 'judge' =
    activeView === 'teacher' ? 'teacher' : activeView === 'judge' ? 'judge' : 'admin';

  // Choose a distinct computing wave style for every single page & staff panel
  const waveVariant: WavePageVariant = resetLinkState
    ? 'reset'
    : activeView === 'faculty'
      ? activeStaffPanel
      : activeView;

  return (
    <div className="relative min-h-screen flex flex-col bg-transparent text-[#0F172A] overflow-x-clip">
      {/* Subtle Per-Page Computing Wave Background Canvas */}
      <ComputingWavesBackground variant={waveVariant} />

      <TopBar
        activeView={activeView}
        onNavigate={handleNavigateView}
        launchDate={launchPhase?.date ?? '12 Jan 2027'}
        launchDateAr={launchPhase?.dateAr ?? defaultLaunchPhase?.dateAr ?? 'الثلاثاء، 12 يناير 2027'}
        deadlineDate={deadlinePhase?.date ?? '8 Apr 2027 · 23:59 GMT+3'}
        deadlineDateAr={
          deadlinePhase?.dateAr ??
          defaultDeadlinePhase?.dateAr ??
          'الخميس، 8 أبريل 2027 (23:59 بتوقيت الدوحة)'
        }
      />

      <main id="main-content" tabIndex={-1} className="relative flex-1 w-full focus:outline-none">
        {resetSuccessBanner && (
          <div className="no-print bg-emerald-50 border-b border-emerald-200">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-3 text-xs text-emerald-900">
              <div className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  {t(
                    'Password reset completed! You can now sign in with your new password below.',
                    'تمت إعادة تعيين كلمة المرور بنجاح! يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة أدناه.',
                  )}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setResetSuccessBanner(false)}
                className="p-1 rounded hover:bg-emerald-100 text-emerald-800 cursor-pointer"
                aria-label="Dismiss banner"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <Suspense fallback={<RouteLoadingFallback />}>
          {resetLinkState ? (
            <ResetPasswordView
              oobCode={resetLinkState.oobCode}
              vaultEmail={resetLinkState.vaultEmail}
              vaultCode={resetLinkState.vaultCode}
              issuedAtMs={resetLinkState.issuedAtMs}
              expiresAtMs={resetLinkState.expiresAtMs}
              onGoToLogin={(target) => {
                setResetLinkState(null);
                if (target === 'student') setStudentDefaultMode('signin');
                setActiveView(target);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          ) : (
            <>
              {activeView === 'hub' && (
                <HomeHub
                  phases={phases}
                  onNavigate={handleNavigateView}
                  onExploreLandmark={handleExploreLandmark}
                  onExploreTrack={handleExploreTrack}
                  onOpenGalaTab={handleOpenGalaTab}
                />
              )}
              {activeView === 'student' && (
                <StudentHub
                  phases={phases}
                  onNavigate={handleNavigateView}
                  initialAuthMode={studentDefaultMode}
                />
              )}
              {activeView === 'quests' && (
                <QuestExplorer
                  initialLandmark={selectedLandmark}
                  initialKeyStage={selectedKeyStage}
                  initialSkill={selectedSkill}
                  initialQuestId={selectedQuestId}
                  onFilterStateChange={({ ks, skill, landmark, questId }) => {
                    setSelectedKeyStage(ks);
                    setSelectedSkill(skill);
                    setSelectedLandmark(landmark);
                    setSelectedQuestId(questId);
                  }}
                  onNavigate={handleNavigateView}
                />
              )}
              {activeView === 'gala' && (
                <VisitGalaHub
                  initialTab={galaTab}
                  onTabChange={setGalaTab}
                  onNavigate={handleNavigateView}
                  onExploreLandmark={handleExploreLandmark}
                />
              )}
              {activeView === 'parents' && (
                <ParentWitnessStudio onNavigate={handleNavigateView} />
              )}
              {activeView === 'resources' && <ResourceVault />}
              {isStaffView && (
                <StaffPortalHub
                  phases={phases}
                  onPhasesUpdated={setPhases}
                  initialPanel={staffInitialPanel}
                  onActivePanelChange={(panel) => {
                    setActiveStaffPanel(panel);
                    if (activeView !== panel) {
                      setActiveView(panel);
                    }
                  }}
                  onNavigate={handleNavigateView}
                />
              )}
            </>
          )}
        </Suspense>
      </main>

      <footer className="relative no-print border-t border-slate-200 bg-[#F8FAFC]/92 backdrop-blur-xs mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3 text-[11px] text-slate-600">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <img
              src={LOGO_HORIZONTAL}
              alt="The Witnesses — A Digital Journey Through Heritage"
              referrerPolicy="no-referrer"
              className="h-7 w-auto object-contain"
            />
            <span aria-hidden="true" className="h-5 w-px bg-slate-300 hidden sm:inline-block" />
            <div className="inline-flex items-center gap-2">
              <div className="w-7 h-7 rounded-md bg-white border border-slate-200 p-0.5 flex items-center justify-center shrink-0">
                <img
                  src={SCHOOL_LOGO_NIS}
                  alt="Newton International School West Bay"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>
              <span className="font-semibold text-[#0F1D3A]">
                {t(
                  'The 5th Annual Computing Competition · Hosted by Newton International School West Bay',
                  'المسابقة السنوية الخامسة للحوسبة · باستضافة مدرسة نيوتن الدولية — الخليج الغربي',
                )}
              </span>
            </div>
            <span aria-hidden="true" className="text-slate-300 hidden md:inline">·</span>
            <span className="text-slate-500">
              {t('Official E-mail: ', 'البريد الرسمي: ')}
              <a
                href={`mailto:${OFFICIAL_MICROSOFT_EMAIL}`}
                className="font-mono text-[#0F1D3A] hover:text-[#A87B0A] underline underline-offset-2"
              >
                {OFFICIAL_MICROSOFT_EMAIL}
              </a>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 shrink-0">
            <button
              type="button"
              onClick={() => handleNavigateView('student')}
              className="hover:text-[#0F1D3A] cursor-pointer"
            >
              {t('Student Hub', 'بوابة الطالب')}
            </button>
            <button
              type="button"
              onClick={() => handleNavigateView('quests')}
              className="hover:text-[#0F1D3A] cursor-pointer"
            >
              {t('54 Quests', '54 مهمة')}
            </button>
            <button
              type="button"
              onClick={() => handleOpenGalaTab('visit')}
              className="hover:text-[#0F1D3A] cursor-pointer"
            >
              {t('Visit & Gala', 'الزيارات والحفل')}
            </button>
            <button
              type="button"
              onClick={() => handleNavigateView('resources')}
              className="hover:text-[#0F1D3A] cursor-pointer"
            >
              {t('Official Packs', 'الأدلة الرسمية')}
            </button>
            <button
              type="button"
              onClick={() => handleNavigateView('admin')}
              className="font-medium text-[#0F1D3A] hover:text-[#A87B0A] cursor-pointer"
            >
              {t('Admin', 'الإدارة')}
            </button>
            <button
              type="button"
              onClick={() => handleNavigateView('teacher')}
              className="font-medium text-[#0F1D3A] hover:text-[#A87B0A] cursor-pointer"
            >
              {t('Teachers', 'المعلمون')}
            </button>
            <button
              type="button"
              onClick={() => handleNavigateView('judge')}
              className="font-medium text-[#0F1D3A] hover:text-[#A87B0A] cursor-pointer"
            >
              {t('Judges', 'التحكيم')}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <AuthProvider>
          <ToastProvider>
            <PortalShell />
          </ToastProvider>
        </AuthProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}
