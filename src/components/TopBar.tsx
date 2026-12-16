import { useEffect, useState } from 'react';
import { Globe, LogIn, LogOut, Menu, X } from 'lucide-react';
import { useLanguage } from '../i18n/translations';
import { useAuth } from '../contexts/AuthContext';
import { LOGO_MARK } from '../lib/brandAssets';
import type { PortalView } from '../types/portal';

interface TopBarProps {
  activeView: PortalView;
  onNavigate: (view: PortalView) => void;
  launchDate?: string;
  launchDateAr?: string;
  deadlineDate?: string;
  deadlineDateAr?: string;
}

export function TopBar({
  activeView,
  onNavigate,
  launchDate = '12 Jan 2027',
  launchDateAr = '12 يناير 2027',
  deadlineDate = '8 Apr 2027 · 23:59 GMT+3',
  deadlineDateAr = '8 أبريل 2027 · 23:59 بتوقيت الدوحة',
}: TopBarProps) {
  const { lang, toggleLang, t } = useLanguage();
  const { user, isFaculty, isFacultyAdmin, isJudge, studentProfile, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: { id: PortalView; label: string }[] = [
    { id: 'hub', label: t('Home', 'الرئيسية') },
    { id: 'student', label: t('Student Hub', 'بوابة الطالب') },
    { id: 'quests', label: t('Quests', 'المهمات') },
    { id: 'gala', label: t('Visit & Gala', 'الزيارات والحفل') },
    { id: 'resources', label: t('Official Packs', 'الأدلة الرسمية') },
    { id: 'faculty', label: t('Staff Portals', 'بوابات الإدارة') },
  ];

  // Dismiss mobile drawer with Escape key
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen]);

  const isNavItemActive = (id: PortalView) => {
    if (id === 'faculty') {
      return (
        activeView === 'faculty' ||
        activeView === 'admin' ||
        activeView === 'teacher' ||
        activeView === 'judge'
      );
    }
    return activeView === id;
  };

  const handleNav = (id: PortalView) => {
    onNavigate(id);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const displayLaunchDate = lang === 'ar' ? launchDateAr : launchDate;
  const displayDeadlineDate = lang === 'ar' ? deadlineDateAr : deadlineDate;

  return (
    <div className="no-print w-full relative z-30">
      {/* Keyboard-Accessible Skip Navigation Link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:start-2 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#0F1D3A] focus:text-[#EAD7A4] focus:text-xs focus:font-semibold focus:shadow-lg focus:outline-2 focus:outline-[#C99A2E]"
      >
        {t('Skip to main content', 'تخطي إلى المحتوى الرئيسي')}
      </a>

      {/* Slim Non-Sticky Institutional Operational Ribbon */}
      <div className="bg-[#0F1D3A] text-slate-200 border-b border-[#C99A2E]/30">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2 flex items-center justify-between gap-2 sm:gap-3 text-[11px] sm:text-xs">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 tabular-nums min-w-0">
            <span className="text-[#EAD7A4] font-medium leading-snug">
              <span className="sm:hidden">
                {t('5th Annual Computing Competition · NIS West Bay', 'المسابقة الخامسة للحوسبة · نيوتن الخليج الغربي')}
              </span>
              <span className="hidden sm:inline">
                {t(
                  'The 5th Annual Computing Competition · Hosted by Newton International School West Bay',
                  'المسابقة السنوية الخامسة للحوسبة · باستضافة مدرسة نيوتن الدولية — الخليج الغربي',
                )}
              </span>
            </span>
            <span aria-hidden="true" className="text-slate-500 hidden md:inline">
              ·
            </span>
            <span className="hidden md:inline text-slate-300">
              {t('Launch:', 'الإطلاق:')} {displayLaunchDate}
            </span>
            <span aria-hidden="true" className="text-slate-500 hidden sm:inline">
              ·
            </span>
            <span className="text-slate-200 leading-snug">
              {t('Freeze:', 'إغلاق التسليم:')} {displayDeadlineDate}
            </span>
          </div>

          <button
            type="button"
            onClick={toggleLang}
            className="inline-flex items-center gap-1 sm:gap-1.5 text-[11px] sm:text-xs font-semibold text-[#EAD7A4] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ps-1"
          >
            <Globe className="w-3.5 h-3.5 shrink-0" />
            <span>{lang === 'en' ? 'العربية' : 'English'}</span>
          </button>
        </div>
      </div>

      {/* Strict 3-Zone Sticky Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-[64px] sm:h-[74px] flex items-center justify-between gap-2 sm:gap-4 lg:gap-6">
          {/* Zone 1: Crisp Bilingual Brand Lockup (LOGO_MARK + Serif Title + xl+ Subtitle) */}
          <button
            type="button"
            onClick={() => handleNav('hub')}
            aria-label={t('The Witnesses — Return Home', 'الشهود — العودة للرئيسية')}
            className="inline-flex items-center gap-2 sm:gap-2.5 min-w-0 shrink cursor-pointer text-start focus-visible:outline-offset-4"
          >
            <img
              src={LOGO_MARK}
              alt={t('The Witnesses Emblem', 'شعار مسابقة الشهود')}
              referrerPolicy="no-referrer"
              className="h-9 sm:h-11 w-auto object-contain shrink-0"
            />
            <span className="flex flex-col leading-tight min-w-0">
              <span className="font-serif text-lg sm:text-xl lg:text-[22px] font-bold tracking-tight text-[#0F1D3A] whitespace-nowrap">
                {t('The Witnesses', 'الشهود')}
              </span>
              <span className="hidden xl:block text-[11px] font-medium text-[#8C6508] tracking-wide whitespace-nowrap mt-0.5">
                {t('5th Annual Computing Competition', 'المسابقة السنوية الخامسة للحوسبة')}
              </span>
            </span>
          </button>

          {/* Zone 2: Single-Line Navigation Links */}
          <nav
            aria-label={t('Primary navigation', 'التنقل الرئيسي')}
            className="hidden lg:flex items-center gap-5 xl:gap-6 shrink-0"
          >
            {navItems.map((item) => {
              const isActive = isNavItemActive(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`relative py-5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isActive
                      ? 'text-[#0F1D3A] font-semibold'
                      : 'text-slate-600 hover:text-[#0F1D3A]'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-0.5 bg-[#B8860B]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action + Mobile Drawer Toggle */}
          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => void logout()}
                title={studentProfile ? `@${studentProfile.username}` : (user.email ?? undefined)}
                className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-[11px] sm:text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="max-w-[74px] sm:max-w-[110px] truncate">
                  {isFaculty
                    ? isFacultyAdmin
                      ? t('Admin', 'مدير')
                      : isJudge
                        ? t('Judge', 'محكم')
                        : t('Teacher', 'معلم')
                    : studentProfile
                      ? studentProfile.pupilName.split(' ')[0]
                      : (user.displayName?.split(' ')[0] ?? t('Account', 'حسابي'))}
                </span>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span className="text-slate-600">{t('Sign Out', 'خروج')}</span>
                <LogOut className="w-3.5 h-3.5 text-slate-500 rtl:rotate-180 shrink-0" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleNav('student')}
                className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-1.5 sm:py-2 text-[11px] sm:text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 text-[#EAD7A4] shrink-0" />
                <span className="sm:hidden">{t('Log In', 'دخول')}</span>
                <span className="hidden sm:inline">{t('Log In / Register', 'دخول / تسجيل')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={t('Toggle menu', 'فتح القائمة')}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-lg border border-slate-200 text-[#0F1D3A] hover:bg-slate-50 shrink-0 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div
            id="mobile-nav-drawer"
            role="navigation"
            aria-label={t('Mobile navigation', 'قائمة التنقل للهاتف')}
            className="lg:hidden border-t border-slate-200 bg-white px-3 sm:px-4 py-3 flex flex-col gap-1 shadow-lg max-h-[calc(100vh-110px)] overflow-y-auto"
          >
            {navItems.map((item) => {
              const isActive = isNavItemActive(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`w-full text-start px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#F4F7FB] text-[#0F1D3A] font-semibold border-s-2 border-[#B8860B]'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        )}
      </header>
    </div>
  );
}
