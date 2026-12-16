import React, { lazy, Suspense, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  Mail,
  School,
  Shield,
} from 'lucide-react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import type { PhaseItem } from '../data/competitionData';
import { useLanguage } from '../i18n/translations';
import {
  FIREBASE_DEFAULT_SENDER,
  OFFICIAL_MICROSOFT_EMAIL,
  useAuth,
} from '../contexts/AuthContext';
import { db } from '../lib/firebase';
import { useToast } from './Toast';
import { GoogleSignInButton } from './ConfirmDialog';
import { LOGO_HORIZONTAL } from '../lib/brandAssets';
import type { PortalView } from '../types/portal';

// Route-level code splitting for heavy staff dashboards
const AdminPortal = lazy(() =>
  import('./AdminPortal').then((m) => ({ default: m.AdminPortal })),
);
const TeacherPanel = lazy(() =>
  import('./TeacherPanel').then((m) => ({ default: m.TeacherPanel })),
);
const JudgesPanel = lazy(() =>
  import('./JudgesPanel').then((m) => ({ default: m.JudgesPanel })),
);

interface StaffPortalHubProps {
  phases: PhaseItem[];
  onPhasesUpdated: (phases: PhaseItem[]) => void;
  initialPanel?: 'admin' | 'teacher' | 'judge';
  onActivePanelChange?: (panel: 'admin' | 'teacher' | 'judge') => void;
  onNavigate?: (view: PortalView) => void;
}

function StaffPanelLoader() {
  const { t } = useLanguage();
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 flex flex-col items-center justify-center gap-3 text-slate-500">
      <Loader2 className="w-6 h-6 text-[#B8860B] animate-spin" />
      <p className="text-xs font-medium">
        {t('Loading staff workspace...', 'جارٍ تحميل لوحة العمل...')}
      </p>
    </div>
  );
}

export function StaffPortalHub({
  phases,
  onPhasesUpdated,
  initialPanel,
  onActivePanelChange,
  onNavigate,
}: StaffPortalHubProps) {
  const { t } = useLanguage();
  const {
    user,
    authReady,
    isFaculty,
    isFacultyAdmin,
    isTeacher,
    isJudge,
    facultyProfile,
    studentProfile,
    signingIn,
    signInWithGoogle,
    signInStaffAccount,
    sendAccountPasswordReset,
    completeVaultPasswordReset,
    logout,
  } = useAuth();
  const { showToast } = useToast();

  const [selectedRole, setSelectedRole] = useState<'admin' | 'teacher' | 'judge'>(
    initialPanel ?? 'admin',
  );
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [showStaffPassword, setShowStaffPassword] = useState(false);
  const [staffLoginError, setStaffLoginError] = useState('');
  const [resetMode, setResetMode] = useState(false);
  const [resetTab, setResetTab] = useState<'email' | 'code'>('email');
  const [sendingReset, setSendingReset] = useState(false);
  const [resetEmailSentTo, setResetEmailSentTo] = useState('');
  const [staffRecoveryCode, setStaffRecoveryCode] = useState('');
  const [staffNewPass, setStaffNewPass] = useState('');
  const [staffConfirmPass, setStaffConfirmPass] = useState('');
  const [staffResetErr, setStaffResetErr] = useState('');

  useEffect(() => {
    if (initialPanel) {
      setSelectedRole(initialPanel);
    }
  }, [initialPanel]);

  useEffect(() => {
    if (!onActivePanelChange) return;
    if (user && isFaculty) {
      if (isFacultyAdmin) {
        onActivePanelChange(selectedRole);
      } else if (facultyProfile?.role === 'teacher' && isTeacher) {
        onActivePanelChange('teacher');
      } else if (facultyProfile?.role === 'judge' && isJudge) {
        onActivePanelChange('judge');
      }
    }
  }, [user, isFaculty, isFacultyAdmin, isTeacher, isJudge, facultyProfile?.role, selectedRole, onActivePanelChange]);

  const handleSelectRole = (role: 'admin' | 'teacher' | 'judge') => {
    setSelectedRole(role);
    onActivePanelChange?.(role);
    onNavigate?.(role);
  };

  const handleStaffLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setStaffLoginError('');
    if (!staffEmail.trim() || !staffPassword) {
      setStaffLoginError(
        t('Please enter your work email and password.', 'يرجى إدخال بريدك الوظيفي وكلمة المرور.'),
      );
      return;
    }
    try {
      const res = await signInStaffAccount(staffEmail, staffPassword);
      setStaffPassword('');
      setStaffLoginError('');
      if (res.targetView === 'student') {
        showToast(
          t('Signed in as a student — opening your Student Hub.', 'تم تسجيل الدخول كطالب — جارٍ فتح بوابة الطالب.'),
          'success',
        );
        onNavigate?.('student');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      setSelectedRole(res.targetView);
      onNavigate?.(res.targetView);
      showToast(t('Signed in successfully.', 'تم تسجيل الدخول بنجاح.'), 'success');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('invalid-credential') || msg.includes('wrong-password')) {
        setStaffLoginError(
          t(
            'Email or password did not match. You can send yourself a password reset link right away below.',
            'البريد الإلكتروني أو كلمة المرور غير متطابقة. يمكنك إرسال رابط إعادة تعيين كلمة المرور فوراً أدناه.',
          ),
        );
      } else {
        setStaffLoginError(
          t(
            `Sign-in failed: ${msg || 'Please try again.'}`,
            `فشل تسجيل الدخول: ${msg || 'يرجى المحاولة مرة أخرى.'}`,
          ),
        );
      }
    }
  };

  const handlePasswordResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = staffEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      showToast(
        t('Please enter your registered work email address first.', 'يرجى إدخال بريدك الوظيفي المسجل أولاً.'),
        'error',
      );
      return;
    }
    setSendingReset(true);
    try {
      await sendAccountPasswordReset(cleanEmail, 'staff');
      try {
        await addDoc(collection(db, 'password_reset_requests'), {
          accountType: selectedRole === 'judge' ? 'judge' : 'teacher',
          identifier: cleanEmail.slice(0, 160),
          fullName: cleanEmail.split('@')[0].slice(0, 100) || 'Staff Member',
          campusCode: 'NISWB',
          contactEmail: cleanEmail.slice(0, 160),
          note: 'Requested via Staff Portal Forgot Password — ready for The Witnesses (mind.format2@gmail.com) Gmail dispatch.',
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking backup log
      }
      setResetEmailSentTo(cleanEmail);
      showToast(
        t(
          'Reset request sent! Check your Inbox/Junk or use your Instant Recovery Code.',
          'تم إرسال طلب إعادة التعيين! تحقق من صندوق الوارد أو البريد العشوائي أو استخدم رمز الاستعادة الفوري.',
        ),
        'success',
      );
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/user-not-found') {
        setResetEmailSentTo(cleanEmail);
      } else if (code === 'auth/too-many-requests') {
        showToast(
          t(
            'Too many reset emails were sent to this address. Please wait 15–30 minutes and try again.',
            'تم إرسال عدد كبير من رسائل إعادة التعيين لهذا البريد. يرجى الانتظار 15–30 دقيقة ثم المحاولة مجدداً.',
          ),
          'error',
        );
      } else if (code === 'auth/operation-not-allowed') {
        showToast(
          t(
            'Email/Password sign-in is currently disabled in Firebase Authentication settings.',
            'تسجيل الدخول بالبريد وكلمة المرور معطل حالياً في إعدادات Firebase.',
          ),
          'error',
        );
      } else {
        showToast(
          t(
            `Could not send reset email (${code || 'network error'}). Please try again shortly.`,
            `تعذر إرسال رابط إعادة التعيين (${code || 'خطأ في الشبكة'}). يرجى المحاولة لاحقاً.`,
          ),
          'error',
        );
      }
    } finally {
      setSendingReset(false);
    }
  };

  const handleStaffVaultReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setStaffResetErr('');
    const cleanEmail = staffEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setStaffResetErr(t('Please enter your registered work email address.', 'يرجى إدخال بريدك الوظيفي المسجل.'));
      return;
    }
    if (staffRecoveryCode.trim().length < 10) {
      setStaffResetErr(
        t(
          'Please enter your Recovery Code (format: NWT-XXXX-XXXX-XXXX).',
          'يرجى إدخال رمز الاستعادة بالصيغة: NWT-XXXX-XXXX-XXXX.',
        ),
      );
      return;
    }
    if (staffNewPass.length < 6) {
      setStaffResetErr(
        t('Your new password must be at least 6 characters long.', 'يجب أن تتكون كلمة المرور الجديدة من 6 أحرف على الأقل.'),
      );
      return;
    }
    if (staffNewPass !== staffConfirmPass) {
      setStaffResetErr(t('Both password fields must match.', 'يجب تطابق كلمتي المرور.'));
      return;
    }
    setSendingReset(true);
    try {
      const res = await completeVaultPasswordReset(cleanEmail, staffRecoveryCode, staffNewPass);
      setStaffNewPass('');
      setStaffConfirmPass('');
      setStaffRecoveryCode('');
      setResetMode(false);
      showToast(
        t(
          `Password updated! Save your new backup code: ${res.newRecoveryCode}`,
          `تم تحديث كلمة المرور بنجاح! احفظ رمز الاستعادة الجديد: ${res.newRecoveryCode}`,
        ),
        'success',
      );
      if (res.targetView === 'student') {
        onNavigate?.('student');
      } else {
        setSelectedRole(res.targetView);
        onNavigate?.(res.targetView);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'vault/expired') {
        setStaffResetErr(
          t(
            'That 24-hour reset code has expired. Use the Email Reset Link tab or ask the Admin for a fresh link.',
            'انتهت صلاحية رمز الـ24 ساعة. استخدم تبويب رابط البريد أو اطلب رابطاً جديداً من الإدارة.',
          ),
        );
      } else if (code === 'vault/not-found') {
        setStaffResetErr(
          t(
            'No recovery code is set up for this email yet. Use the Email Reset Link tab instead.',
            'لا يوجد رمز استعادة مسجل لهذا البريد بعد. استخدم تبويب رابط البريد بدلاً من ذلك.',
          ),
        );
      } else if (code === 'vault/invalid-code') {
        setStaffResetErr(
          t(
            'That recovery code did not match. Please double-check every character.',
            'رمز الاستعادة غير مطابق. يرجى التأكد من جميع الأحرف.',
          ),
        );
      } else {
        setStaffResetErr(
          err instanceof Error
            ? err.message
            : t('Could not reset password right now.', 'تعذر إعادة تعيين كلمة المرور حالياً.'),
        );
      }
    } finally {
      setSendingReset(false);
    }
  };

  if (!authReady) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center text-sm text-slate-500">
        {t('Checking staff session...', 'جارٍ التحقق من جلسة الدخول...')}
      </div>
    );
  }

  // Authorised Staff View
  if (user && isFaculty) {
    if (isFacultyAdmin) {
      return (
        <div className="w-full">
          <div className="no-print bg-[#F4F7FB] border-b border-slate-200">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-semibold text-slate-600">
                {t('Competition Director Workspace Switcher', 'مبدّل بوابات مدير المسابقة')}
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    {
                      id: 'admin',
                      label: t('Admin Portal', 'بوابة الإدارة'),
                      icon: <Shield className="w-3.5 h-3.5" />,
                    },
                    {
                      id: 'teacher',
                      label: t('School Teachers Panel', 'لوحة معلمي الفروع'),
                      icon: <School className="w-3.5 h-3.5" />,
                    },
                    {
                      id: 'judge',
                      label: t('Judges Panel', 'لوحة لجنة التحكيم'),
                      icon: <Award className="w-3.5 h-3.5" />,
                    },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectRole(item.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                      selectedRole === item.id
                        ? 'bg-[#0F1D3A] text-white'
                        : 'bg-white text-[#0F1D3A] border border-slate-200 hover:border-[#0F1D3A]'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <Suspense fallback={<StaffPanelLoader />}>
            {selectedRole === 'admin' && (
              <AdminPortal
                phases={phases}
                onPhasesUpdated={onPhasesUpdated}
                onOpenRoleView={(target) => handleSelectRole(target)}
              />
            )}
            {selectedRole === 'teacher' && <TeacherPanel />}
            {selectedRole === 'judge' && <JudgesPanel />}
          </Suspense>
        </div>
      );
    }

    if (facultyProfile?.role === 'teacher' && isTeacher) {
      return (
        <Suspense fallback={<StaffPanelLoader />}>
          <TeacherPanel />
        </Suspense>
      );
    }

    if (facultyProfile?.role === 'judge' && isJudge) {
      return (
        <Suspense fallback={<StaffPanelLoader />}>
          <JudgesPanel />
        </Suspense>
      );
    }
  }

  const isTeacherOrJudgeSelected = selectedRole === 'teacher' || selectedRole === 'judge';
  const isAdminSelected = selectedRole === 'admin';

  const roleCards: Array<{
    id: 'admin' | 'teacher' | 'judge';
    icon: React.ReactNode;
    title: string;
    authTag: string;
    desc: string;
  }> = [
    {
      id: 'admin',
      icon: <Shield className="w-5 h-5 text-[#A87B0A]" />,
      title: t('Admin Portal', 'بوابة الإدارة العليا'),
      authTag: t('Google Sign-In', 'الدخول بحساب جوجل'),
      desc: t(
        `Full competition control: add teachers and judges, upload files to Google Drive, reset passwords, contact parents via ${OFFICIAL_MICROSOFT_EMAIL}, view live statistics, and print executive reports.`,
        `التحكم الكامل في المسابقة: إضافة المعلمين والمحكمين، رفع الملفات إلى جوجل درايف، إعادة تعيين كلمات المرور، مراسلة أولياء الأمور عبر ${OFFICIAL_MICROSOFT_EMAIL}، واستعراض الإحصاءات والتقارير التنفيذية.`,
      ),
    },
    {
      id: 'teacher',
      icon: <School className="w-5 h-5 text-[#A87B0A]" />,
      title: t('School Teachers Panel', 'لوحة معلمي الفروع'),
      authTag: t('Staff Email & Password', 'البريد الوظيفي وكلمة المرور'),
      desc: t(
        'Linked directly to your Newton school. View your registered pupils, check Witness IDs and ceremony consents, edit competition schedules, access teacher files, and reply to student messages.',
        'مرتبطة مباشرة بفرع مدرسة نيوتن الخاص بك: متابعة الطلاب المسجلين، اعتماد بطاقات الشاهد وموافقات الحفل، الوصول إلى ملفات المعلمين، والرد على رسائل الطلاب.',
      ),
    },
    {
      id: 'judge',
      icon: <Award className="w-5 h-5 text-[#A87B0A]" />,
      title: t('Judges Panel', 'لوحة لجنة التحكيم'),
      authTag: t('Staff Email & Password', 'البريد الوظيفي وكلمة المرور'),
      desc: t(
        'Dedicated two-round marking desk. Open project links, score against the 100-mark rubric, filter each category to the Top 5 finalists, and confirm the Final Round Top 3 winners.',
        'منصة تحكيم مخصصة من جولتين: فتح روابط المشاريع، التقييم وفق معيار الـ100 درجة، تصفية أفضل 5 متأهلين في كل فئة، واعتماد الفائزين الثلاثة الأوائل.',
      ),
    },
  ];

  // Staff Sign-In Gateway (for Admin, School Teachers, and Judges)
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="text-center max-w-2xl mx-auto space-y-3">
        <div className="flex justify-center">
          <img
            src={LOGO_HORIZONTAL}
            alt={t(
              'The Witnesses — A Digital Journey Through Heritage',
              'الشهود — رحلة رقمية في رحاب التراث',
            )}
            referrerPolicy="no-referrer"
            className="h-14 sm:h-16 w-auto object-contain"
          />
        </div>
        <p className="text-xs font-semibold tracking-wider uppercase text-[#A87B0A]">
          {t('Newton Group Competition Staff Access', 'بوابة الإدارة والمعلمين ولجنة التحكيم')}
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#0F1D3A]">
          {t('Admin, School Teachers & Judges Portals', 'بوابات الإدارة والمعلمين ولجنة التحكيم')}
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          {t(
            'Select your role below and sign in once — the portal will route you straight to your assigned Competition Admin Portal, School Teachers Panel, or Judges Panel.',
            'اختر دورك أدناه وسجّل دخولك مرة واحدة لينقلك النظام مباشرة إلى بوابة الإدارة، أو لوحة معلمي فرعك، أو لوحة لجنة التحكيم.',
          )}
        </p>
      </div>

      {/* Interactive 3-Role Selector Cards Synced with ?view=admin|teacher|judge */}
      <div
        role="tablist"
        aria-label={t('Select staff portal role', 'اختر بوابة الموظفين')}
        className="grid grid-cols-1 md:grid-cols-3 gap-5"
      >
        {roleCards.map((card) => {
          const isSelected = selectedRole === card.id;
          return (
            <button
              key={card.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => handleSelectRole(card.id)}
              className={`text-start rounded-xl p-5 space-y-2.5 transition-all cursor-pointer border ${
                isSelected
                  ? 'bg-[#FAF6EC]/85 border-[#B8860B] ring-2 ring-[#C99A2E]/35 shadow-sm'
                  : 'bg-white border-slate-200 hover:border-[#0F1D3A]/40 hover:bg-[#F8FAFC]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                {card.icon}
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                    isSelected
                      ? 'bg-[#0F1D3A] text-[#EAD7A4]'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {isSelected ? t('Selected', 'البوابة المختارة') : card.authTag}
                </span>
              </div>
              <h2 className="font-serif text-lg font-bold text-[#0F1D3A]">{card.title}</h2>
              <p className="text-xs text-slate-600 leading-relaxed">{card.desc}</p>
            </button>
          );
        })}
      </div>

      {/* Signed-in non-staff notice */}
      {user && !isFaculty && (
        <div className="bg-[#FAF6EC] border border-[#C99A2E]/50 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 text-xs text-slate-700">
            <p className="font-bold text-[#0F1D3A]">
              {studentProfile
                ? t(
                    `Currently signed in as student ${studentProfile.pupilName} (${user.email || `@${studentProfile.username}`})`,
                    `أنت مسجل الدخول حالياً كطالب: ${studentProfile.pupilName} (${user.email || `@${studentProfile.username}`})`,
                  )
                : t(
                    `Currently signed in as ${user.email || user.displayName} (Not in Staff List)`,
                    `أنت مسجل الدخول حالياً بالحساب ${user.email || user.displayName} (غير مدرج في قائمة الموظفين)`,
                  )}
            </p>
            <p>
              {studentProfile ? (
                t(
                  'Jump straight back to your personal Student Hub below, or sign out to log in with a staff account.',
                  'ارجع مباشرة إلى بوابة الطالب الخاصة بك أدناه، أو سجّل الخروج للدخول بحساب موظف.',
                )
              ) : (
                <>
                  {t('If you are a Newton teacher or judge, share your User ID ', 'إذا كنت معلماً أو محكماً في مدارس نيوتن، شارك معرف المستخدم ')}
                  <span className="font-mono font-semibold text-[#0F1D3A]">{user.uid}</span>
                  {t(
                    ' with the Competition Admin, or sign out to log in with your staff email and password.',
                    ' مع مدير المسابقة، أو سجّل الخروج للدخول بالبريد الوظيفي وكلمة المرور.',
                  )}
                </>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {studentProfile && onNavigate && (
              <button
                type="button"
                onClick={() => {
                  onNavigate('student');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
              >
                {t('Open My Student Hub', 'فتح بوابة الطالب')}
              </button>
            )}
            <button
              type="button"
              onClick={() => void logout()}
              className="px-4 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 bg-white rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              {t('Sign Out & Switch Account', 'تسجيل الخروج وتبديل الحساب')}
            </button>
          </div>
        </div>
      )}

      {/* Dual Sign-In Box (Highlights Active Role Path) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Teachers & Judges Email/Password Sign-In */}
        <div
          className={`rounded-xl p-6 space-y-4 transition-all border ${
            isTeacherOrJudgeSelected
              ? 'bg-white border-[#B8860B] ring-2 ring-[#C99A2E]/30 shadow-md'
              : 'bg-white/85 border-slate-200 opacity-90'
          }`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#A87B0A] shrink-0" />
              <h2 className="font-serif text-lg font-bold text-[#0F1D3A]">
                {resetMode
                  ? t('Reset Teacher / Judge Password', 'إعادة تعيين كلمة مرور المعلم / المحكم')
                  : selectedRole === 'judge'
                    ? t('Judges Panel Log In', 'دخول لجنة التحكيم')
                    : selectedRole === 'teacher'
                      ? t('School Teachers Panel Log In', 'دخول معلمي الفروع')
                      : t('Teacher & Judge Log In', 'دخول المعلمين والمحكمين')}
              </h2>
            </div>
            {isTeacherOrJudgeSelected && (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#0F1D3A] text-[#EAD7A4] shrink-0">
                {selectedRole === 'judge'
                  ? t('Judge Sign-In', 'دخول المحكم')
                  : t('Teacher Sign-In', 'دخول المعلم')}
              </span>
            )}
          </div>

          {!resetMode ? (
            <form onSubmit={(e) => void handleStaffLogin(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                  {t('Staff Email Address', 'البريد الوظيفي الرسمي')}
                </label>
                <input
                  type="email"
                  dir="ltr"
                  required
                  value={staffEmail}
                  onChange={(e) => setStaffEmail(e.target.value)}
                  placeholder="name@newtonschools.sch.qa"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-semibold text-[#0F1D3A]">
                    {t('Password (Provided by Competition Admin)', 'كلمة المرور (المعتمدة من إدارة المسابقة)')}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setResetMode(true);
                      setResetEmailSentTo('');
                    }}
                    className="text-xs font-semibold text-[#A87B0A] hover:text-[#0F1D3A] underline underline-offset-2 cursor-pointer"
                  >
                    {t('Forgot password?', 'نسيت كلمة المرور؟')}
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showStaffPassword ? 'text' : 'password'}
                    required
                    value={staffPassword}
                    onChange={(e) => setStaffPassword(e.target.value)}
                    placeholder={t('Enter your password', 'أدخل كلمة المرور')}
                    className="w-full ps-3 pe-10 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => setShowStaffPassword((v) => !v)}
                    className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0F1D3A] cursor-pointer"
                    aria-label={
                      showStaffPassword
                        ? t('Hide password', 'إخفاء كلمة المرور')
                        : t('Show password', 'إظهار كلمة المرور')
                    }
                  >
                    {showStaffPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {staffLoginError && (
                <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3 space-y-1.5">
                  <p>{staffLoginError}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setResetMode(true);
                      setResetEmailSentTo('');
                    }}
                    className="inline-flex items-center gap-1.5 font-semibold text-[#0F1D3A] hover:text-[#A87B0A] underline underline-offset-2 cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>{t('Reset Teacher / Judge Password', 'إعادة تعيين كلمة مرور المعلم / المحكم')}</span>
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setResetMode(true);
                    setResetEmailSentTo('');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-[#0F1D3A] cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5 text-[#A87B0A]" />
                  <span>{t('Reset password by email', 'إعادة التعيين عبر البريد')}</span>
                </button>
                <button
                  type="submit"
                  disabled={signingIn}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-50 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5 text-[#EAD7A4]" />
                  <span>
                    {signingIn
                      ? t('Logging in...', 'جارٍ تسجيل الدخول...')
                      : selectedRole === 'judge'
                        ? t('Log In to Judges Panel', 'الدخول إلى لوحة التحكيم')
                        : selectedRole === 'teacher'
                          ? t('Log In to Teachers Panel', 'الدخول إلى لوحة المعلمين')
                          : t('Log In as Teacher / Judge', 'تسجيل الدخول كمعلم / محكم')}
                  </span>
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => {
                  setResetMode(false);
                  setResetEmailSentTo('');
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-[#0F1D3A] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
                <span>{t('Back to Sign-In', 'العودة لتسجيل الدخول')}</span>
              </button>

              {resetEmailSentTo ? (
                <div className="space-y-3">
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-xs text-slate-700 space-y-1.5">
                    <p className="font-bold text-sm text-[#0F1D3A] inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                      <span>{t('Automated Reset Link Emailed', 'تم إرسال رابط إعادة التعيين آلياً')}</span>
                    </p>
                    <p className="leading-relaxed">
                      {t(
                        `If ${resetEmailSentTo} is registered as a Newton Teacher or Judge, an automated password reset link has been emailed straight away — no admin approval is required.`,
                        `إذا كان البريد ${resetEmailSentTo} مسجلاً كمعلم أو محكم في مدارس نيوتن، فقد أُرسل رابط إعادة تعيين كلمة المرور مباشرة دون الحاجة لموافقة الإدارة.`,
                      )}
                    </p>
                    <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-900 pt-1">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {t('Check your Inbox and Junk / Spam folder for an email from ', 'تحقق من صندوق الوارد والبريد العشوائي بحثاً عن رسالة من ')}
                        <span className="font-mono" dir="ltr">{FIREBASE_DEFAULT_SENDER}</span>.
                      </span>
                    </p>
                  </div>
                  <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-3 text-[11px] text-slate-600 space-y-1 leading-relaxed">
                    <p className="font-semibold text-[#0F1D3A]">
                      {t("Didn't arrive after 2 minutes?", 'لم تصلك الرسالة بعد دقيقتين؟')}
                    </p>
                    <ul className="list-disc ps-4 space-y-0.5">
                      <li>
                        {t('Check Microsoft 365 Junk / Quarantine for ', 'راجع مجلد البريد العشوائي في Microsoft 365 بحثاً عن ')}
                        <span className="font-mono" dir="ltr">{FIREBASE_DEFAULT_SENDER}</span>.
                      </li>
                      <li>
                        {t(
                          'Only accounts created with an Email & Password receive reset emails (Google Sign-In accounts use Google directly).',
                          'تصل رسائل إعادة التعيين فقط للحسابات المنشأة بالبريد وكلمة المرور (حسابات جوجل تستخدم جوجل مباشرة).',
                        )}
                      </li>
                      <li>
                        {t(
                          'Or switch to the Instant Recovery Code tab below if you saved your backup code.',
                          'أو استخدم تبويب رمز الاستعادة الفوري أدناه إذا احتفظت برمزك الاحتياطي.',
                        )}
                      </li>
                    </ul>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setResetEmailSentTo('');
                        setResetTab('code');
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F1D3A] border border-[#C99A2E] bg-[#FAF6EC] rounded-lg hover:bg-[#F3E9CE] cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-[#8C6508]" />
                      <span>{t('Use Recovery Code', 'استخدام رمز الاستعادة')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setResetMode(false);
                        setResetEmailSentTo('');
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
                      <span>{t('Back to Sign-In', 'العودة للدخول')}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-2 gap-1 p-1 bg-[#F4F7FB] border border-slate-200 rounded-lg text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => {
                        setResetTab('email');
                        setStaffResetErr('');
                      }}
                      className={`py-1.5 px-2 rounded-md transition-colors cursor-pointer ${
                        resetTab === 'email' ? 'bg-[#0F1D3A] text-white' : 'text-slate-600 hover:text-[#0F1D3A]'
                      }`}
                    >
                      {t('1. Email Reset Link', '1. رابط عبر البريد')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setResetTab('code');
                        setStaffResetErr('');
                      }}
                      className={`py-1.5 px-2 rounded-md transition-colors cursor-pointer ${
                        resetTab === 'code' ? 'bg-[#0F1D3A] text-white' : 'text-slate-600 hover:text-[#0F1D3A]'
                      }`}
                    >
                      {t('2. Instant Recovery Code', '2. رمز الاستعادة الفوري')}
                    </button>
                  </div>

                  {resetTab === 'email' ? (
                    <form onSubmit={(e) => void handlePasswordResetRequest(e)} className="space-y-3.5">
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {t(
                          'Enter your registered staff email address and we will automatically email you a secure password reset link — no need to contact the Competition Admin.',
                          'أدخل بريدك الوظيفي المسجل وسنرسل لك تلقائياً رابطاً آمناً لإعادة تعيين كلمة المرور دون الحاجة لمراجعة الإدارة.',
                        )}
                      </p>
                      <input
                        type="email"
                        dir="ltr"
                        required
                        value={staffEmail}
                        onChange={(e) => setStaffEmail(e.target.value)}
                        placeholder="name@newtonschools.sch.qa"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                      <button
                        type="submit"
                        disabled={sendingReset}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-50 cursor-pointer"
                      >
                        <Mail className="w-3.5 h-3.5 text-[#EAD7A4]" />
                        <span>
                          {sendingReset
                            ? t('Sending reset link...', 'جارٍ إرسال الرابط...')
                            : t('Email Automated Password Reset Link', 'إرسال رابط إعادة تعيين كلمة المرور')}
                        </span>
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={(e) => void handleStaffVaultReset(e)} className="space-y-3">
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {t(
                          'Have a Backup Recovery Code from your welcome email or Change Password panel? Reset your password instantaneously right here with zero email delay.',
                          'هل لديك رمز استعادة احتياطي من رسالة الترحيب؟ أعد تعيين كلمة مرورك فوراً هنا دون انتظار البريد.',
                        )}
                      </p>
                      <input
                        type="email"
                        dir="ltr"
                        required
                        value={staffEmail}
                        onChange={(e) => setStaffEmail(e.target.value)}
                        placeholder="name@newtonschools.sch.qa"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                      <input
                        type="text"
                        dir="ltr"
                        required
                        value={staffRecoveryCode}
                        onChange={(e) => setStaffRecoveryCode(e.target.value.toUpperCase())}
                        placeholder="NWT-XXXX-XXXX-XXXX"
                        className="w-full px-3 py-2 text-sm font-mono uppercase border border-slate-300 rounded-lg"
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={staffNewPass}
                          onChange={(e) => setStaffNewPass(e.target.value)}
                          placeholder={t('New password', 'كلمة المرور الجديدة')}
                          className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                        />
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={staffConfirmPass}
                          onChange={(e) => setStaffConfirmPass(e.target.value)}
                          placeholder={t('Confirm password', 'تأكيد كلمة المرور')}
                          className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                        />
                      </div>
                      {staffResetErr && (
                        <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5">
                          {staffResetErr}
                        </p>
                      )}
                      <button
                        type="submit"
                        disabled={sendingReset}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-50 cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5 text-[#EAD7A4]" />
                        <span>
                          {sendingReset
                            ? t('Updating password...', 'جارٍ تحديث كلمة المرور...')
                            : t('Reset Staff Password Instantly', 'تعيين كلمة المرور فوراً')}
                        </span>
                      </button>
                    </form>
                  )}

                  <p className="text-[11px] text-slate-500 flex items-start gap-1.5 leading-relaxed">
                    <Clock className="w-3.5 h-3.5 text-[#A87B0A] shrink-0 mt-0.5" />
                    <span>
                      {t(
                        'Single-use reset codes and 24-hour links expire automatically once used.',
                        'تنتهي صلاحية رموز الاستعادة ذات الاستخدام الواحد وروابط الـ24 ساعة تلقائياً بعد الاستخدام.',
                      )}
                    </span>
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Admin & Google Drive Sign-In */}
        <div
          className={`rounded-xl p-6 flex flex-col justify-between gap-5 transition-all border ${
            isAdminSelected
              ? 'bg-[#FAF6EC]/75 border-[#B8860B] ring-2 ring-[#C99A2E]/30 shadow-md'
              : 'bg-[#F8FAFC] border-slate-200 opacity-90'
          }`}
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#A87B0A]">
                {t('Competition Director & Google Drive', 'إدارة المسابقة وجوجل درايف')}
              </p>
              {isAdminSelected && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#0F1D3A] text-[#EAD7A4] shrink-0">
                  {t('Admin Sign-In', 'دخول الإدارة')}
                </span>
              )}
            </div>
            <h2 className="font-serif text-lg font-bold text-[#0F1D3A]">
              {t('Competition Admin Sign In (Google)', 'دخول مدير المسابقة عبر جوجل')}
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              {t(
                'Competition Administrators only: sign in with your Google account to unlock the Admin Portal, manage staff, and connect Google Drive & Gmail. Teachers and Judges should use the email & password box alongside.',
                'لمديري المسابقة فقط: سجّل الدخول بحساب جوجل لفتح بوابة الإدارة وإدارة حسابات المعلمين والمحكمين وربط جوجل درايف وجيميل. يُرجى من المعلمين والمحكمين استخدام صندوق البريد وكلمة المرور المجاور.',
              )}
            </p>
          </div>

          <div className="space-y-3">
            <GoogleSignInButton
              label={
                signingIn
                  ? t('Connecting...', 'جارٍ الاتصال...')
                  : t('Admin Sign In with Google', 'دخول الإدارة عبر جوجل')
              }
              disabled={signingIn}
              onClick={() => void signInWithGoogle()}
              className="w-full"
            />
            <p className="text-[11px] text-slate-500 text-center">
              {t('Official E-mail: ', 'البريد الرسمي: ')}
              <span dir="ltr" className="font-mono">{OFFICIAL_MICROSOFT_EMAIL}</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
