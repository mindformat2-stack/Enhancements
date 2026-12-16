import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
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
import { AdminPortal } from './AdminPortal';
import { TeacherPanel } from './TeacherPanel';
import { JudgesPanel } from './JudgesPanel';
import { LOGO_HORIZONTAL } from '../lib/brandAssets';

import type { PortalView } from '../types/portal';

interface StaffPortalHubProps {
  phases: PhaseItem[];
  onPhasesUpdated: (phases: PhaseItem[]) => void;
  initialPanel?: 'admin' | 'teacher' | 'judge';
  onActivePanelChange?: (panel: 'admin' | 'teacher' | 'judge') => void;
  onNavigate?: (view: PortalView) => void;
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

  const [adminView, setAdminView] = useState<'admin' | 'teacher' | 'judge'>(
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
      setAdminView(initialPanel);
    }
  }, [initialPanel]);

  useEffect(() => {
    if (!onActivePanelChange) return;
    if (user && isFaculty) {
      if (isFacultyAdmin) {
        onActivePanelChange(adminView);
      } else if (facultyProfile?.role === 'teacher' && isTeacher) {
        onActivePanelChange('teacher');
      } else if (facultyProfile?.role === 'judge' && isJudge) {
        onActivePanelChange('judge');
      }
    }
  }, [user, isFaculty, isFacultyAdmin, isTeacher, isJudge, facultyProfile?.role, adminView, onActivePanelChange]);

  const handleStaffLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setStaffLoginError('');
    if (!staffEmail.trim() || !staffPassword) {
      setStaffLoginError('Please enter your work email and password.');
      return;
    }
    try {
      const res = await signInStaffAccount(staffEmail, staffPassword);
      setStaffPassword('');
      setStaffLoginError('');
      if (res.targetView === 'student') {
        showToast('Signed in as a student — opening your Student Hub.', 'success');
        onNavigate?.('student');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      setAdminView(res.targetView);
      onNavigate?.(res.targetView);
      showToast('Signed in successfully.', 'success');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('invalid-credential') || msg.includes('wrong-password')) {
        setStaffLoginError(
          'Email or password did not match. You can send yourself a password reset link right away below.',
        );
      } else {
        setStaffLoginError(`Sign-in failed: ${msg || 'Please try again.'}`);
      }
    }
  };

  const handlePasswordResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = staffEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      showToast('Please enter your registered work email address first.', 'error');
      return;
    }
    setSendingReset(true);
    try {
      await sendAccountPasswordReset(cleanEmail, 'staff');
      try {
        await addDoc(collection(db, 'password_reset_requests'), {
          accountType: 'teacher',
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
        'Reset request sent! Check your Inbox/Junk or use your Instant Recovery Code.',
        'success',
      );
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/user-not-found') {
        // Uniform neutral confirmation prevents exposing which addresses exist
        setResetEmailSentTo(cleanEmail);
      } else if (code === 'auth/too-many-requests') {
        showToast(
          'Too many reset emails were sent to this address. Please wait 15–30 minutes and try again.',
          'error',
        );
      } else if (code === 'auth/operation-not-allowed') {
        showToast(
          'Email/Password sign-in is currently disabled in Firebase Authentication settings.',
          'error',
        );
      } else {
        showToast(
          `Could not send reset email (${code || 'network error'}). Please try again shortly.`,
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
      setStaffResetErr('Please enter your registered work email address.');
      return;
    }
    if (staffRecoveryCode.trim().length < 10) {
      setStaffResetErr('Please enter your Recovery Code (format: NWT-XXXX-XXXX-XXXX).');
      return;
    }
    if (staffNewPass.length < 6) {
      setStaffResetErr('Your new password must be at least 6 characters long.');
      return;
    }
    if (staffNewPass !== staffConfirmPass) {
      setStaffResetErr('Both password fields must match.');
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
        `Password updated! Save your new backup code: ${res.newRecoveryCode}`,
        'success',
      );
      if (res.targetView === 'student') {
        onNavigate?.('student');
      } else {
        setAdminView(res.targetView);
        onNavigate?.(res.targetView);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'vault/expired') {
        setStaffResetErr('That 24-hour reset code has expired. Use the Email Reset Link tab or ask the Admin for a fresh link.');
      } else if (code === 'vault/not-found') {
        setStaffResetErr('No recovery code is set up for this email yet. Use the Email Reset Link tab instead.');
      } else if (code === 'vault/invalid-code') {
        setStaffResetErr('That recovery code did not match. Please double-check every character.');
      } else {
        setStaffResetErr(err instanceof Error ? err.message : 'Could not reset password right now.');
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
    // Competition Admin gets clean top role switcher across all 3 portals
    if (isFacultyAdmin) {
      return (
        <div className="w-full">
          <div className="no-print bg-[#F4F7FB] border-b border-slate-200">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-semibold text-slate-600">
                Competition Director Workspace Switcher
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'admin', label: 'Admin Portal', icon: <Shield className="w-3.5 h-3.5" /> },
                    { id: 'teacher', label: 'School Teachers Panel', icon: <School className="w-3.5 h-3.5" /> },
                    { id: 'judge', label: 'Judges Panel', icon: <Award className="w-3.5 h-3.5" /> },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setAdminView(item.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                      adminView === item.id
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

          {adminView === 'admin' && (
            <AdminPortal
              phases={phases}
              onPhasesUpdated={onPhasesUpdated}
              onOpenRoleView={(target) => setAdminView(target)}
            />
          )}
          {adminView === 'teacher' && <TeacherPanel />}
          {adminView === 'judge' && <JudgesPanel />}
        </div>
      );
    }

    // Dedicated School Teacher Panel
    if (facultyProfile?.role === 'teacher' && isTeacher) {
      return <TeacherPanel />;
    }

    // Dedicated Judges Panel
    if (facultyProfile?.role === 'judge' && isJudge) {
      return <JudgesPanel />;
    }
  }

  // Staff Sign-In Gateway (for Admin, School Teachers, and Judges)
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="text-center max-w-2xl mx-auto space-y-3">
        <div className="flex justify-center">
          <img
            src={LOGO_HORIZONTAL}
            alt="The Witnesses — A Digital Journey Through Heritage"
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
          Sign in once and the portal will take you straight to your assigned workspace — the Competition Admin Portal, your school&apos;s Teachers Panel, or the Judges Panel.
        </p>
      </div>

      {/* Three Clear Portal Outlines */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <Shield className="w-5 h-5 text-[#A87B0A]" />
          <h2 className="font-serif text-lg font-bold text-[#0F1D3A]">Admin Portal</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Full competition control: add teachers and judges, upload files to Google Drive, reset passwords, contact parents via {OFFICIAL_MICROSOFT_EMAIL}, view live statistics, and print executive reports.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <School className="w-5 h-5 text-[#A87B0A]" />
          <h2 className="font-serif text-lg font-bold text-[#0F1D3A]">School Teachers Panel</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Linked directly to your Newton school. View your registered pupils, check Witness IDs and ceremony consents, access teacher and public files, and reply to student messages.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <Award className="w-5 h-5 text-[#A87B0A]" />
          <h2 className="font-serif text-lg font-bold text-[#0F1D3A]">Judges Panel</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Dedicated two-round marking desk. Open project links, score against the 100-mark rubric, filter each category to the Top 5 finalists, and confirm the Final Round Top 3 winners.
          </p>
        </div>
      </div>

      {/* Signed-in non-staff notice */}
      {user && !isFaculty && (
        <div className="bg-[#FAF6EC] border border-[#C99A2E]/50 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 text-xs text-slate-700">
            <p className="font-bold text-[#0F1D3A]">
              {studentProfile
                ? `Currently signed in as student ${studentProfile.pupilName} (${user.email || `@${studentProfile.username}`})`
                : `Currently signed in as ${user.email || user.displayName} (Not in Staff List)`}
            </p>
            <p>
              {studentProfile
                ? 'Jump straight back to your personal Student Hub below, or sign out to log in with a staff account.'
                : (
                  <>
                    If you are a Newton teacher or judge, share your User ID{' '}
                    <span className="font-mono font-semibold text-[#0F1D3A]">{user.uid}</span> with the Competition Admin, or sign out to log in with your staff email and password.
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
                Open My Student Hub
              </button>
            )}
            <button
              type="button"
              onClick={() => void logout()}
              className="px-4 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 bg-white rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Sign Out &amp; Switch Account
            </button>
          </div>
        </div>
      )}

      {/* Dual Sign-In Box */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Teachers & Judges Email/Password Sign-In */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Lock className="w-4 h-4 text-[#A87B0A]" />
            <h2 className="font-serif text-lg font-bold text-[#0F1D3A]">
              {resetMode ? 'Reset Teacher / Judge Password' : 'Teacher & Judge Log In'}
            </h2>
          </div>

          {!resetMode ? (
            <form onSubmit={(e) => void handleStaffLogin(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                  Staff Email Address
                </label>
                <input
                  type="email"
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
                    Password (Provided by Competition Admin)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setResetMode(true);
                      setResetEmailSentTo('');
                    }}
                    className="text-xs font-semibold text-[#A87B0A] hover:text-[#0F1D3A] underline underline-offset-2 cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showStaffPassword ? 'text' : 'password'}
                    required
                    value={staffPassword}
                    onChange={(e) => setStaffPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full ps-3 pe-10 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => setShowStaffPassword((v) => !v)}
                    className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0F1D3A] cursor-pointer"
                    aria-label={showStaffPassword ? 'Hide password' : 'Show password'}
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
                    <span>Reset Teacher / Judge Password</span>
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setResetMode(true);
                    setResetEmailSentTo('');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-[#0F1D3A] cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5 text-[#A87B0A]" />
                  <span>Reset password by email</span>
                </button>
                <button
                  type="submit"
                  disabled={signingIn}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-50 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5 text-[#EAD7A4]" />
                  <span>{signingIn ? 'Logging in...' : 'Log In as Teacher / Judge'}</span>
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
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Sign-In</span>
              </button>

              {resetEmailSentTo ? (
                <div className="space-y-3">
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-xs text-slate-700 space-y-1.5">
                    <p className="font-bold text-sm text-[#0F1D3A] inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                      <span>Automated Reset Link Emailed</span>
                    </p>
                    <p className="leading-relaxed">
                      If <span className="font-mono font-semibold">{resetEmailSentTo}</span> is registered as a Newton Teacher or Judge, an automated password reset link has been emailed straight away — no admin approval is required.
                    </p>
                    <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-900 pt-1">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Check your Inbox and Junk / Spam folder for an email from{' '}
                        <span className="font-mono">{FIREBASE_DEFAULT_SENDER}</span>.
                      </span>
                    </p>
                  </div>
                  <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-3 text-[11px] text-slate-600 space-y-1 leading-relaxed">
                    <p className="font-semibold text-[#0F1D3A]">Didn&apos;t arrive after 2 minutes?</p>
                    <ul className="list-disc ps-4 space-y-0.5">
                      <li>Check Microsoft 365 Junk / Quarantine for <span className="font-mono">{FIREBASE_DEFAULT_SENDER}</span>.</li>
                      <li>Only accounts created with an Email &amp; Password receive reset emails (Google Sign-In accounts use Google directly).</li>
                      <li>For school <span className="font-mono">@newtonschools.sch.qa</span> inboxes, the Admin can connect Microsoft 365 SMTP in Firebase Console → Authentication → Templates so school filters never block reset emails.</li>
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
                      <span>Use Recovery Code</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setResetMode(false);
                        setResetEmailSentTo('');
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back to Sign-In</span>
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
                      1. Email Reset Link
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
                      2. Instant Recovery Code
                    </button>
                  </div>

                  {resetTab === 'email' ? (
                    <form onSubmit={(e) => void handlePasswordResetRequest(e)} className="space-y-3.5">
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Enter your registered staff email address and we will automatically email you a secure password reset link — no need to contact the Competition Admin.
                      </p>
                      <input
                        type="email"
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
                        <span>{sendingReset ? 'Sending reset link...' : 'Email Automated Password Reset Link'}</span>
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={(e) => void handleStaffVaultReset(e)} className="space-y-3">
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Have a Backup Recovery Code from your welcome email or Change Password panel? Reset your password instantaneously right here with zero email delay.
                      </p>
                      <input
                        type="email"
                        required
                        value={staffEmail}
                        onChange={(e) => setStaffEmail(e.target.value)}
                        placeholder="name@newtonschools.sch.qa"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                      <input
                        type="text"
                        required
                        value={staffRecoveryCode}
                        onChange={(e) => setStaffRecoveryCode(e.target.value.toUpperCase())}
                        placeholder="NWT-XXXX-XXXX-XXXX"
                        className="w-full px-3 py-2 text-sm font-mono uppercase border border-slate-300 rounded-lg"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={staffNewPass}
                          onChange={(e) => setStaffNewPass(e.target.value)}
                          placeholder="New password"
                          className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                        />
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={staffConfirmPass}
                          onChange={(e) => setStaffConfirmPass(e.target.value)}
                          placeholder="Confirm password"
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
                        <span>{sendingReset ? 'Updating password...' : 'Reset Staff Password Instantly'}</span>
                      </button>
                    </form>
                  )}

                  <p className="text-[11px] text-slate-500 flex items-start gap-1.5 leading-relaxed">
                    <Clock className="w-3.5 h-3.5 text-[#A87B0A] shrink-0 mt-0.5" />
                    <span>
                      Single-use reset codes and 24-hour links expire automatically once used.
                    </span>
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Admin & Google Drive Sign-In */}
        <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#A87B0A]">
              Competition Director &amp; Google Drive
            </p>
            <h2 className="font-serif text-lg font-bold text-[#0F1D3A]">
              Competition Admin Sign In (Google)
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Competition Administrators only: sign in with your Google account to unlock the <strong>Admin Portal</strong>, manage staff, and connect <strong>Google Drive &amp; Gmail</strong>. Teachers and Judges should use the email &amp; password box on the left.
            </p>
          </div>

          <div className="space-y-3">
            <GoogleSignInButton
              label={signingIn ? 'Connecting...' : 'Admin Sign In with Google'}
              disabled={signingIn}
              onClick={() => void signInWithGoogle()}
              className="w-full"
            />
            <p className="text-[11px] text-slate-500 text-center">
              Official E-mail: <span className="font-mono">{OFFICIAL_MICROSOFT_EMAIL}</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
