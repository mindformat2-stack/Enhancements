import { useState } from 'react';
import { Globe, LogIn, LogOut, Menu, X } from 'lucide-react';
import { useLanguage } from '../i18n/translations';
import { useAuth } from '../contexts/AuthContext';
import { LOGO_HORIZONTAL, LOGO_MARK } from '../lib/brandAssets';
import type { PortalView } from '../types/portal';

interface TopBarProps {
  activeView: PortalView;
  onNavigate: (view: PortalView) => void;
  launchDate?: string;
  deadlineDate?: string;
}

export function TopBar({
  activeView,
  onNavigate,
  launchDate = '12 Jan 2027',
  deadlineDate = '8 Apr 2027 · 23:59 GMT+3',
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

  return (
    <div className="no-print w-full relative z-30">
      {/* Slim Non-Sticky Institutional Operational Ribbon */}
      <div className="bg-[#0F1D3A] text-slate-200 border-b border-[#C99A2E]/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
            <span className="text-[#EAD7A4] font-medium">
              {t(
                'The 5th Annual Computing Competition · Hosted by Newton International School West Bay',
                'المسابقة السنوية الخامسة للحوسبة · باستضافة مدرسة نيوتن الدولية — الخليج الغربي',
              )}
            </span>
            <span aria-hidden="true" className="text-slate-500 hidden sm:inline">
              ·
            </span>
            <span className="hidden md:inline text-slate-300">
              {t('Launch:', 'الإطلاق:')} {launchDate}
            </span>
            <span aria-hidden="true" className="text-slate-500 hidden md:inline">
              ·
            </span>
            <span className="text-slate-200">
              {t('Freeze:', 'إغلاق التسليم:')} {deadlineDate}
            </span>
          </div>

          <button
            type="button"
            onClick={toggleLang}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#EAD7A4] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{lang === 'en' ? 'العربية' : 'English'}</span>
          </button>
        </div>
      </div>

      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/94 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-[74px] flex items-center justify-between gap-6">
          {/* Zone 1: Official Competition Logo Lockup */}
          <button
            type="button"
            onClick={() => handleNav('hub')}
            aria-label={t('The Witnesses — Return Home', 'الشهود — العودة للرئيسية')}
            className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer text-start focus-visible:outline-offset-4"
          >
            <img
              src={LOGO_HORIZONTAL}
              alt="The Witnesses — A Digital Journey Through Heritage"
              referrerPolicy="no-referrer"
              className="hidden sm:block h-13 lg:h-14 w-auto object-contain"
            />
            <span className="inline-flex sm:hidden items-center gap-2">
              <img
                src={LOGO_MARK}
                alt="The Witnesses"
                referrerPolicy="no-referrer"
                className="h-10 w-auto object-contain"
              />
              <span className="font-serif text-xl font-bold tracking-tight text-[#0F1D3A]">
                {t('The Witnesses', 'الشهود')}
              </span>
            </span>
          </button>

          {/* Zone 2: Single-Line Navigation Links */}
          <nav
            aria-label={t('Primary navigation', 'التنقل الرئيسي')}
            className="hidden lg:flex items-center gap-6"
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

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => void logout()}
                title={studentProfile ? `@${studentProfile.username}` : (user.email ?? undefined)}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="max-w-[110px] truncate">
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
                <LogOut className="w-3.5 h-3.5 text-slate-500 rtl:rotate-180" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleNav('student')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 text-[#EAD7A4]" />
                <span>{t('Log In / Register', 'دخول / تسجيل')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={t('Toggle menu', 'فتح القائمة')}
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 text-[#0F1D3A] hover:bg-slate-50"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-3 flex flex-col gap-1">
            {navItems.map((item) => {
              const isActive = isNavItemActive(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`w-full text-start px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#F4F7FB] text-[#0F1D3A] font-semibold'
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
