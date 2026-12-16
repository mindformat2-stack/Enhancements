import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useLanguage } from '../i18n/translations';
import { useAuth } from '../contexts/AuthContext';
import { peekRecoveryVault } from '../lib/recoveryVault';
import { LOGO_MARK } from '../lib/brandAssets';
import { useToast } from './Toast';

interface ResetPasswordViewProps {
  /** Standard Firebase oobCode reset link */
  oobCode?: string;
  /** Zero-knowledge 24-hour / personal Recovery Vault reset link */
  vaultEmail?: string;
  vaultCode?: string;
  issuedAtMs: number | null;
  expiresAtMs: number | null;
  onGoToLogin: (target: 'student' | 'teacher') => void;
}

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

export function ResetPasswordView({
  oobCode = '',
  vaultEmail = '',
  vaultCode = '',
  issuedAtMs,
  expiresAtMs,
  onGoToLogin,
}: ResetPasswordViewProps) {
  const { t } = useLanguage();
  const {
    verifyResetActionCode,
    completePasswordReset,
    completeVaultPasswordReset,
    sendAccountPasswordReset,
  } = useAuth();
  const { showToast } = useToast();

  const isVaultMode = Boolean(vaultEmail && vaultCode);

  const [checking, setChecking] = useState(true);
  const [verifiedEmail, setVerifiedEmail] = useState('');
  const [vaultExpiryLabel, setVaultExpiryLabel] = useState('');
  const [linkError, setLinkError] = useState<'expired_24h' | 'expired_code' | 'invalid' | ''>('');

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [freshRecoveryCode, setFreshRecoveryCode] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  // Instant self-service resend if link expired
  const [resendEmail, setResendEmail] = useState('');
  const [resending, setResending] = useState(false);
  const [resentDone, setResentDone] = useState(false);

  useEffect(() => {
    let active = true;
    const validateLink = async () => {
      setChecking(true);
      setLinkError('');

      if (isVaultMode) {
        const cleanEmail = vaultEmail.trim().toLowerCase();
        setResendEmail(cleanEmail);
        try {
          const info = await peekRecoveryVault(cleanEmail);
          if (!active) return;
          if (!info.exists) {
            setLinkError('invalid');
          } else if (info.expired) {
            setLinkError('expired_24h');
          } else {
            setVerifiedEmail(cleanEmail);
            if (info.expiresAtMs > 0) {
              setVaultExpiryLabel(
                new Date(info.expiresAtMs).toLocaleString('en-GB', {
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                }),
              );
            }
          }
        } catch {
          if (active) setLinkError('invalid');
        } finally {
          if (active) setChecking(false);
        }
        return;
      }

      // Standard Firebase oobCode flow
      const now = Date.now();
      const effectiveExpiry =
        expiresAtMs ?? (issuedAtMs ? issuedAtMs + TWENTY_FOUR_HOURS_MS : null);
      if (effectiveExpiry && Number.isFinite(effectiveExpiry) && now > effectiveExpiry) {
        if (active) {
          setLinkError('expired_24h');
          setChecking(false);
        }
        return;
      }

      try {
        const email = await verifyResetActionCode(oobCode);
        if (active) {
          setVerifiedEmail(email);
          setResendEmail(email);
        }
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code ?? '';
        if (active) {
          if (code === 'auth/expired-action-code') {
            setLinkError('expired_code');
          } else {
            setLinkError('invalid');
          }
        }
      } finally {
        if (active) setChecking(false);
      }
    };
    void validateLink();
    return () => {
      active = false;
    };
  }, [isVaultMode, vaultEmail, vaultCode, oobCode, issuedAtMs, expiresAtMs, verifyResetActionCode]);

  const handleSetNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (newPassword.length < 6) {
      setFormError(
        t(
          'Your new password must be at least 6 characters long.',
          'يجب أن تتكون كلمة المرور الجديدة من 6 أحرف على الأقل.',
        ),
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setFormError(
        t(
          'Both password fields must match.',
          'يجب أن تتطابق كلمة المرور الجديدة مع التأكيد.',
        ),
      );
      return;
    }

    setSubmitting(true);
    try {
      if (isVaultMode) {
        const res = await completeVaultPasswordReset(vaultEmail, vaultCode, newPassword);
        setFreshRecoveryCode(res.newRecoveryCode);
      } else {
        await completePasswordReset(oobCode, newPassword);
      }
      setNewPassword('');
      setConfirmPassword('');
      setCompleted(true);
      window.history.replaceState({}, '', window.location.pathname);
      showToast(
        t(
          'Password reset complete! You can now sign in.',
          'تمت إعادة تعيين كلمة المرور بنجاح! يمكنك تسجيل الدخول الآن.',
        ),
        'success',
      );
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'vault/expired') {
        setLinkError('expired_24h');
      } else if (code === 'vault/invalid-code' || code === 'vault/not-found') {
        setLinkError('invalid');
      } else if (code === 'auth/expired-action-code' || code === 'auth/invalid-action-code') {
        setLinkError('expired_code');
      } else if (code === 'auth/weak-password') {
        setFormError(
          t(
            'Please choose a stronger password with at least 6 characters.',
            'يرجى اختيار كلمة مرور أقوى من 6 أحرف على الأقل.',
          ),
        );
      } else {
        setFormError(
          t(
            'Could not save the new password right now. Please check that this reset link has not already been used.',
            'تعذر حفظ كلمة المرور الجديدة حالياً. يرجى التأكد من عدم استخدام الرابط مسبقاً.',
          ),
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = resendEmail.trim().toLowerCase();
    if (!clean.includes('@')) {
      showToast(
        t('Please enter your registered email address.', 'يرجى إدخال بريدك الإلكتروني المسجل.'),
        'error',
      );
      return;
    }
    setResending(true);
    try {
      await sendAccountPasswordReset(clean, 'student');
    } catch {
      // Uniform confirmation prevents exposing which addresses exist
    } finally {
      setResending(false);
      setResentDone(true);
      showToast(
        t(
          'If an account matches that email, a fresh reset link has been sent.',
          'إذا كان هناك حساب مسجل بهذا البريد، فقد تم إرسال رابط إعادة تعيين جديد.',
        ),
        'success',
      );
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 sm:px-6 py-12">
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
        {/* Newton House-Style Header with Official Crest */}
        <div className="bg-[#0F1D3A] text-white px-6 py-5 border-b-2 border-[#C99A2E] flex items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-[#EAD7A4]">
              {t('Automated Self-Service Password Reset', 'إعادة تعيين كلمة المرور تلقائياً')}
            </p>
            <h1 className="font-serif text-2xl font-bold mt-1">
              {t('Set a New Account Password', 'تعيين كلمة مرور جديدة')}
            </h1>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[#FDFBF7] border border-[#C99A2E] p-1.5 flex items-center justify-center shrink-0">
            <img
              src={LOGO_MARK}
              alt="The Witnesses Crest"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>
        </div>

        <div className="p-6 sm:p-8 space-y-5">
          {checking ? (
            <div className="py-8 text-center space-y-3">
              <RefreshCw className="w-6 h-6 text-[#A87B0A] animate-spin mx-auto" />
              <p className="text-sm text-slate-600">
                {t('Verifying your secure reset link...', 'جارٍ التحقق من رابط إعادة التعيين الآمن...')}
              </p>
            </div>
          ) : completed ? (
            <div className="space-y-5 text-center py-2">
              <CheckCircle2 className="w-12 h-12 text-emerald-700 mx-auto" />
              <div className="space-y-1.5">
                <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                  {t('Your Password Has Been Updated', 'تم تحديث كلمة المرور بنجاح')}
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {t(
                    `The new password for ${verifiedEmail} is now active. The old link has been automatically deactivated.`,
                    `أصبحت كلمة المرور الجديدة للحساب ${verifiedEmail} فعالة الآن، وتم إبطال الرابط القديم تلقائياً.`,
                  )}
                </p>
              </div>

              {freshRecoveryCode && (
                <div className="bg-[#FAF6EC] border border-[#C99A2E]/60 rounded-xl p-4 text-start space-y-2">
                  <p className="text-[11px] font-semibold text-[#8C6508]">
                    {t(
                      'Your New Personal Recovery Code (Save Safely)',
                      'رمز الاستعادة الشخصي الجديد (احفظه في مكان آمن)',
                    )}
                  </p>
                  <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2">
                    <span dir="ltr" className="font-mono text-sm font-bold text-[#0F1D3A] tracking-wider">
                      {freshRecoveryCode}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(freshRecoveryCode);
                          setCopiedCode(true);
                          showToast(t('Recovery code copied!', 'تم نسخ رمز الاستعادة!'), 'success');
                        } catch {
                          // ignore
                        }
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F1D3A] hover:text-[#A87B0A] cursor-pointer"
                    >
                      {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedCode ? t('Copied', 'تم النسخ') : t('Copy', 'نسخ')}</span>
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    {t(
                      'Keep this code safely — it lets you reset your password anytime without waiting for email delivery.',
                      'احتفظ بهذا الرمز بأمان — يمكنك استخدامه لإعادة تعيين كلمة مرورك في أي وقت دون انتظار البريد الإلكتروني.',
                    )}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onGoToLogin('student')}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
                >
                  <span>{t('Student Hub', 'بوابة الطالب')}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#EAD7A4] rtl:rotate-180" />
                </button>
                <button
                  type="button"
                  onClick={() => onGoToLogin('teacher')}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-[#F4F7FB] cursor-pointer"
                >
                  <span>{t('Teacher / Judge Panel', 'بوابة المعلم / المحكم')}</span>
                  <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                </button>
              </div>
            </div>
          ) : linkError ? (
            <div className="space-y-5">
              <div className="flex items-start gap-3 bg-rose-50 border border-rose-200 rounded-xl p-4">
                <AlertCircle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs text-rose-900 leading-relaxed">
                  <p className="font-bold text-sm">
                    {linkError === 'expired_24h'
                      ? t('This Reset Link Has Expired (24-Hour Limit)', 'انتهت صلاحية رابط إعادة التعيين (تجاوز 24 ساعة)')
                      : t('This Reset Link Has Expired or Already Been Used', 'انتهت صلاحية هذا الرابط أو تم استخدامه مسبقاً')}
                  </p>
                  <p>
                    {t(
                      'For your security, password reset links expire automatically and can only be used once. Request a fresh link below or sign in using your Personal Recovery Code.',
                      'لحماية حسابك، تنتهي صلاحية روابط إعادة التعيين تلقائياً وتُستخدم لمرة واحدة فقط. اطلب رابطاً جديداً أدناه.',
                    )}
                  </p>
                </div>
              </div>

              {resentDone ? (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-xs text-emerald-900 space-y-1">
                  <p className="font-bold inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                    <span>{t('Fresh Reset Link Sent', 'تم إرسال رابط جديد')}</span>
                  </p>
                  <p>
                    {t(
                      'Check your registered email inbox (and Junk/Spam folder) for your new automated password reset link.',
                      'تحقق من بريدك الإلكتروني المسجل (ومجلد الرسائل غير المرغوب فيها) للوصول إلى رابط إعادة التعيين الجديد.',
                    )}
                  </p>
                </div>
              ) : (
                <form onSubmit={(e) => void handleResendLink(e)} className="space-y-3">
                  <label className="block text-xs font-semibold text-[#0F1D3A]">
                    {t('Registered Email Address', 'البريد الإلكتروني المسجل')}
                  </label>
                  <input
                    type="email"
                    dir="ltr"
                    required
                    value={resendEmail}
                    onChange={(e) => setResendEmail(e.target.value)}
                    placeholder="name@newtonschools.sch.qa"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
                  />
                  <button
                    type="submit"
                    disabled={resending}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-50 cursor-pointer"
                  >
                    <Mail className="w-4 h-4 text-[#EAD7A4]" />
                    <span>
                      {resending
                        ? t('Sending fresh link...', 'جارٍ إرسال رابط جديد...')
                        : t('Send a Fresh Reset Link', 'إرسال رابط إعادة تعيين جديد')}
                    </span>
                  </button>
                </form>
              )}

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => {
                    window.history.replaceState({}, '', window.location.pathname);
                    onGoToLogin('student');
                  }}
                  className="font-semibold text-[#0F1D3A] hover:text-[#A87B0A] cursor-pointer"
                >
                  {t('Back to Student Login', 'العودة لدخول الطالب')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    window.history.replaceState({}, '', window.location.pathname);
                    onGoToLogin('teacher');
                  }}
                  className="font-semibold text-[#0F1D3A] hover:text-[#A87B0A] cursor-pointer"
                >
                  {t('Back to Staff Sign-In', 'العودة لدخول المعلمين')}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSetNewPassword(e)} className="space-y-4">
              <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-3.5 flex items-center justify-between gap-3 text-xs">
                <div>
                  <p className="text-slate-500">{t('Verified Account Email', 'البريد الإلكتروني المؤكد')}</p>
                  <p dir="ltr" className="font-mono font-semibold text-[#0F1D3A] mt-0.5 break-all">
                    {verifiedEmail}
                  </p>
                  {vaultExpiryLabel && (
                    <p className="text-[11px] text-[#8C6508] mt-1">
                      {t(`24-hour link valid until ${vaultExpiryLabel}`, `صالح لمدة 24 ساعة حتى ${vaultExpiryLabel}`)}
                    </p>
                  )}
                </div>
                <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                  {t('New Password (at least 6 characters)', 'كلمة المرور الجديدة (6 أحرف على الأقل)')}
                </label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    dir="ltr"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full ps-3.5 pe-10 py-2.5 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0F1D3A] cursor-pointer"
                    aria-label={showPass ? 'Hide password' : 'Show password'}
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                  {t('Confirm New Password', 'تأكيد كلمة المرور الجديدة')}
                </label>
                <input
                  type={showPass ? 'text' : 'password'}
                  dir="ltr"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>

              {formError && (
                <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3">
                  {formError}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-50 cursor-pointer"
              >
                <KeyRound className="w-4 h-4 text-[#EAD7A4]" />
                <span>
                  {submitting
                    ? t('Saving new password...', 'جارٍ حفظ كلمة المرور...')
                    : t('Save New Password', 'حفظ كلمة المرور الجديدة')}
                </span>
              </button>

              <p className="text-[11px] text-slate-500 flex items-center justify-center gap-1.5 pt-1">
                <Clock className="w-3.5 h-3.5 text-[#A87B0A]" />
                <span>
                  {t(
                    'Single-use link · expires automatically once used or after 24 hours.',
                    'رابط لمرة واحدة · تنتهي صلاحيته تلقائياً بعد الاستخدام أو بعد 24 ساعة.',
                  )}
                </span>
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
