import React, { useState } from 'react';
import { Check, CheckCircle2, Copy, Eye, EyeOff, KeyRound, Mail, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { useLanguage } from '../i18n/translations';
import { STUDENT_EMAIL_DOMAIN, useAuth } from '../contexts/AuthContext';
import { useToast } from './Toast';
import { ModalPortal } from './ModalPortal';

interface ChangePasswordModalProps {
  open: boolean;
  onClose: () => void;
  accountLabel: string;
}

export function ChangePasswordModal({
  open,
  onClose,
  accountLabel,
}: ChangePasswordModalProps) {
  const { t } = useLanguage();
  const {
    user,
    hasPasswordProvider,
    changeOwnPassword,
    rotateRecoveryCode,
    sendAccountPasswordReset,
    linkRealEmail,
  } = useAuth();
  const { showToast } = useToast();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [done, setDone] = useState(false);
  const [issuedRecoveryCode, setIssuedRecoveryCode] = useState('');
  const [copiedRecovery, setCopiedRecovery] = useState(false);
  const [rotatingKey, setRotatingKey] = useState(false);

  // Legacy username-only student upgrade to real email for automated resets
  const [linkEmailMode, setLinkEmailMode] = useState(false);
  const [newRealEmail, setNewRealEmail] = useState('');
  const [linkPassword, setLinkPassword] = useState('');
  const [linkingEmail, setLinkingEmail] = useState(false);
  const [linkSentTo, setLinkSentTo] = useState('');
  const [linkError, setLinkError] = useState('');

  if (!open) return null;

  const userEmail = user?.email ?? '';
  const hasRealEmail = Boolean(
    userEmail && !userEmail.toLowerCase().endsWith(`@${STUDENT_EMAIL_DOMAIN}`),
  );

  const handleClose = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setErrorMsg('');
    setDone(false);
    setIssuedRecoveryCode('');
    setCopiedRecovery(false);
    setLinkEmailMode(false);
    setNewRealEmail('');
    setLinkPassword('');
    setLinkSentTo('');
    setLinkError('');
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!currentPassword) {
      setErrorMsg(t('Please enter your current password.', 'يرجى إدخال كلمة المرور الحالية.'));
      return;
    }
    if (newPassword.length < 6) {
      setErrorMsg(
        t(
          'Your new password must be at least 6 characters long.',
          'يجب أن تتكون كلمة المرور الجديدة من 6 أحرف على الأقل.',
        ),
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg(
        t(
          'The new password and confirmation do not match.',
          'كلمة المرور الجديدة وتأكيدها غير متطابقين.',
        ),
      );
      return;
    }
    if (newPassword === currentPassword) {
      setErrorMsg(
        t(
          'Please choose a new password that is different from your current one.',
          'يرجى اختيار كلمة مرور جديدة مختلفة عن الحالية.',
        ),
      );
      return;
    }

    setSaving(true);
    try {
      const result = await changeOwnPassword(currentPassword, newPassword);
      setDone(true);
      setIssuedRecoveryCode(result.newRecoveryCode ?? '');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast(
        t('Password updated successfully.', 'تم تحديث كلمة المرور بنجاح.'),
        'success',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('invalid-credential') || msg.includes('wrong-password')) {
        setErrorMsg(
          t(
            'Your current password is incorrect. Please check it and try again.',
            'كلمة المرور الحالية غير صحيحة. يرجى التحقق والمحاولة مرة أخرى.',
          ),
        );
      } else if (msg.includes('weak-password')) {
        setErrorMsg(
          t(
            'Please pick a stronger password with at least 6 characters.',
            'يرجى اختيار كلمة مرور أقوى مكونة من 6 أحرف على الأقل.',
          ),
        );
      } else if (msg.includes('too-many-requests')) {
        setErrorMsg(
          t(
            'Too many attempts. Please wait a few minutes and try again.',
            'محاولات كثيرة متكررة. يرجى الانتظار بضع دقائق ثم المحاولة مجدداً.',
          ),
        );
      } else {
        setErrorMsg(
          t(
            'Could not update password right now. Please try again or contact your school teacher.',
            'تعذر تحديث كلمة المرور حالياً. يرجى المحاولة مرة أخرى أو التواصل مع معلم المدرسة.',
          ),
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSendResetEmail = async () => {
    if (!hasRealEmail || !userEmail) return;
    setSendingEmail(true);
    try {
      await sendAccountPasswordReset(userEmail, accountLabel.startsWith('@') ? 'student' : 'staff');
      showToast(
        t(
          `Automated password reset link sent to ${userEmail}.`,
          `تم إرسال رابط إعادة تعيين كلمة المرور تلقائياً إلى ${userEmail}.`,
        ),
        'success',
      );
    } catch {
      showToast(
        t(
          'Could not send a reset email right now. Please try again shortly.',
          'تعذر إرسال رسالة إعادة التعيين حالياً. يرجى المحاولة بعد قليل.',
        ),
        'error',
      );
    } finally {
      setSendingEmail(false);
    }
  };

  const handleLinkRealEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setLinkError('');
    const clean = newRealEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      setLinkError(t('Please enter a valid email address.', 'يرجى إدخال بريد إلكتروني صحيح.'));
      return;
    }
    if (!linkPassword) {
      setLinkError(t('Please enter your current password to confirm.', 'يرجى إدخال كلمة المرور الحالية للتأكيد.'));
      return;
    }
    setLinkingEmail(true);
    try {
      await linkRealEmail(linkPassword, clean);
      setLinkSentTo(clean);
      setLinkPassword('');
      showToast(
        t(
          `Verification link sent to ${clean}. Click it to enable automated password resets.`,
          `تم إرسال رابط التحقق إلى ${clean}. اضغط عليه لتفعيل إعادة تعيين كلمة المرور تلقائياً.`,
        ),
        'success',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('invalid-credential') || msg.includes('wrong-password')) {
        setLinkError(t('Current password is incorrect.', 'كلمة المرور الحالية غير صحيحة.'));
      } else if (msg.includes('email-already-in-use')) {
        setLinkError(
          t(
            'That email is already linked to another account. Try another email address.',
            'هذا البريد مرتبط بحساب آخر بالفعل. جرب بريداً آخر.',
          ),
        );
      } else {
        setLinkError(
          t(
            'Could not send verification email right now. Please try again.',
            'تعذر إرسال رسالة التحقق حالياً. يرجى المحاولة مرة أخرى.',
          ),
        );
      }
    } finally {
      setLinkingEmail(false);
    }
  };

  return (
    <ModalPortal onClose={handleClose}>
      <div
        className="no-print fixed inset-0 bg-[#0F1D3A]/60 backdrop-blur-xs flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-label={t('Change Account Password', 'تغيير كلمة المرور')}
        onClick={handleClose}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-white border border-slate-200 rounded-2xl max-w-md w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl"
        >
          {/* Institutional Header */}
          <div className="bg-[#0F1D3A] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5">
              <KeyRound className="w-4 h-4 text-[#EAD7A4]" />
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-widest text-[#EAD7A4]">
                  {t('Account Security', 'أمان الحساب')}
                </p>
                <h2 className="font-serif text-base font-bold text-white">
                  {t('Change My Password', 'تغيير كلمة المرور')}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              aria-label={t('Close modal', 'إغلاق')}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 space-y-5 overflow-y-auto flex-1">
          <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg px-3.5 py-2.5 text-xs">
            <p className="text-slate-500">{t('Signed-in Account', 'الحساب المسجل')}</p>
            <p className="font-mono font-semibold text-[#0F1D3A] mt-0.5 break-all">
              {accountLabel}
            </p>
          </div>

          {!hasPasswordProvider ? (
            <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
              <div className="flex items-start gap-2.5 bg-[#FAF6EC] border border-[#C99A2E]/50 rounded-lg p-3.5">
                <ShieldCheck className="w-4 h-4 text-[#8C6508] shrink-0 mt-0.5" />
                <p>
                  {t(
                    'You are currently signed in with Google. Your password is managed securely through your Google Account settings.',
                    'أنت مسجل الدخول حالياً عبر حساب جوجل، وتتم إدارة كلمة المرور الخاصة بك مباشرة من إعدادات حساب جوجل.',
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="w-full px-4 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
              >
                {t('Close', 'إغلاق')}
              </button>
            </div>
          ) : done ? (
            <div className="space-y-4 text-center py-2">
              <CheckCircle2 className="w-10 h-10 text-emerald-700 mx-auto" />
              <div className="space-y-1">
                <p className="font-serif text-lg font-bold text-[#0F1D3A]">
                  {t('Password Updated', 'تم تحديث كلمة المرور')}
                </p>
                <p className="text-xs text-slate-600">
                  {t(
                    'Your new password is active straight away. Please keep a safe note of it for next time you log in.',
                    'أصبحت كلمة المرور الجديدة فعالة فوراً. يرجى حفظها في مكان آمن لتسجيل الدخول لاحقاً.',
                  )}
                </p>
              </div>
              {issuedRecoveryCode && (
                <div className="bg-[#FAF6EC] border border-[#C99A2E]/60 rounded-xl p-3.5 text-start space-y-2">
                  <p className="text-[11px] font-semibold text-[#8C6508]">
                    {t(
                      'Your Personal Emergency Recovery Code (No Email Needed)',
                      'رمز الاستعادة الشخصي (لإعادة التعيين الفوري دون بريد)',
                    )}
                  </p>
                  <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2">
                    <span dir="ltr" className="font-mono text-sm font-bold text-[#0F1D3A] tracking-wider">
                      {issuedRecoveryCode}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(issuedRecoveryCode);
                          setCopiedRecovery(true);
                          showToast(t('Recovery code copied!', 'تم نسخ رمز الاستعادة!'), 'success');
                        } catch {
                          // ignore
                        }
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F1D3A] hover:text-[#A87B0A] cursor-pointer"
                    >
                      {copiedRecovery ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedRecovery ? t('Copied', 'تم النسخ') : t('Copy', 'نسخ')}</span>
                    </button>
                  </div>
                </div>
              )}
              <button
                type="button"
                onClick={handleClose}
                className="w-full px-4 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
              >
                {t('Done', 'تم')}
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                  {t('Current Password', 'كلمة المرور الحالية')}
                </label>
                <div className="relative">
                  <input
                    type={showPasswords ? 'text' : 'password'}
                    dir="ltr"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full ps-3.5 pe-10 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasswords((v) => !v)}
                    className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0F1D3A] cursor-pointer"
                    aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'}
                  >
                    {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                  {t('New Password (at least 6 characters)', 'كلمة المرور الجديدة (6 أحرف على الأقل)')}
                </label>
                <input
                  type={showPasswords ? 'text' : 'password'}
                  dir="ltr"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                  {t('Confirm New Password', 'تأكيد كلمة المرور الجديدة')}
                </label>
                <input
                  type={showPasswords ? 'text' : 'password'}
                  dir="ltr"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>

              {errorMsg && (
                <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3">
                  {errorMsg}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  {t('Cancel', 'إلغاء')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-50 cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5 text-[#EAD7A4]" />
                  <span>{saving ? t('Updating...', 'جارٍ التحديث...') : t('Update Password', 'تحديث كلمة المرور')}</span>
                </button>
              </div>

              {/* Generate Personal Recovery Code (instant self-service backup) */}
              <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
                {issuedRecoveryCode ? (
                  <div className="bg-[#FAF6EC] border border-[#C99A2E]/60 rounded-lg p-3 space-y-1.5">
                    <p className="font-semibold text-[#8C6508]">
                      {t('Personal Recovery Code Ready (Save Safely)', 'رمز الاستعادة الشخصي جاهز (احفظه بأمان)')}
                    </p>
                    <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded px-2.5 py-1.5">
                      <span dir="ltr" className="font-mono font-bold text-[#0F1D3A]">
                        {issuedRecoveryCode}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(issuedRecoveryCode);
                            setCopiedRecovery(true);
                            showToast(t('Recovery code copied!', 'تم نسخ رمز الاستعادة!'), 'success');
                          } catch {
                            // ignore
                          }
                        }}
                        className="inline-flex items-center gap-1 font-semibold text-[#0F1D3A] hover:text-[#A87B0A] cursor-pointer"
                      >
                        {copiedRecovery ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedRecovery ? t('Copied', 'تم النسخ') : t('Copy', 'نسخ')}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">
                      {t('Want an instant backup reset code?', 'هل تريد رمز استعادة فوري احتياطي؟')}
                    </span>
                    <button
                      type="button"
                      disabled={rotatingKey}
                      onClick={async () => {
                        setErrorMsg('');
                        if (!currentPassword) {
                          setErrorMsg(
                            t(
                              'Enter your Current Password above first to generate a fresh Personal Recovery Code.',
                              'أدخل كلمة المرور الحالية أعلاه أولاً لإنشاء رمز استعادة شخصي جديد.',
                            ),
                          );
                          return;
                        }
                        setRotatingKey(true);
                        try {
                          const res = await rotateRecoveryCode(currentPassword);
                          setIssuedRecoveryCode(res.recoveryCode);
                          showToast(
                            t('Personal Recovery Code generated!', 'تم إنشاء رمز الاستعادة الشخصي!'),
                            'success',
                          );
                        } catch {
                          setErrorMsg(
                            t(
                              'Current password did not match. Please check it and try again.',
                              'كلمة المرور الحالية غير صحيحة. يرجى التحقق والمحاولة مجدداً.',
                            ),
                          );
                        } finally {
                          setRotatingKey(false);
                        }
                      }}
                      className="inline-flex items-center gap-1 font-semibold text-[#0F1D3A] hover:text-[#A87B0A] underline underline-offset-2 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>
                        {rotatingKey
                          ? t('Generating...', 'جارٍ الإنشاء...')
                          : t('Generate recovery code', 'إنشاء رمز استعادة')}
                      </span>
                    </button>
                  </div>
                )}
              </div>

              {hasRealEmail ? (
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-500">
                    {t('Forgotten your current password?', 'نسيت كلمة المرور الحالية؟')}
                  </span>
                  <button
                    type="button"
                    disabled={sendingEmail}
                    onClick={() => void handleSendResetEmail()}
                    className="inline-flex items-center gap-1 font-semibold text-[#0F1D3A] hover:text-[#A87B0A] underline underline-offset-2 cursor-pointer disabled:opacity-50"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>{sendingEmail ? t('Sending...', 'جارٍ الإرسال...') : t('Email reset link', 'إرسال رابط بالبريد')}</span>
                  </button>
                </div>
              ) : (
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  {linkSentTo ? (
                    <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-xs text-emerald-900 space-y-1">
                      <p className="font-bold">
                        {t('Verification Email Sent', 'تم إرسال بريد التحقق')}
                      </p>
                      <p>
                        {t(
                          `Open the verification link sent to ${linkSentTo}. Once confirmed, you can sign in and reset your password automatically by email anytime.`,
                          `افتح رابط التحقق المرسل إلى ${linkSentTo}. بعد التأكيد ستتمكن من تسجيل الدخول وإعادة تعيين كلمة المرور تلقائياً في أي وقت.`,
                        )}
                      </p>
                    </div>
                  ) : !linkEmailMode ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-slate-500">
                        {t(
                          'Enable automated email password resets:',
                          'تفعيل إعادة تعيين كلمة المرور تلقائياً بالبريد:',
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() => setLinkEmailMode(true)}
                        className="inline-flex items-center gap-1 font-semibold text-[#0F1D3A] hover:text-[#A87B0A] underline underline-offset-2 cursor-pointer"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>{t('Link my real email', 'ربط بريدي الإلكتروني')}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-3 space-y-2.5 text-xs">
                      <p className="font-semibold text-[#0F1D3A]">
                        {t(
                          'Link a real email for automated self-service resets',
                          'ربط بريد إلكتروني حقيقي لاستعادة كلمة المرور تلقائياً',
                        )}
                      </p>
                      <input
                        type="email"
                        dir="ltr"
                        value={newRealEmail}
                        onChange={(e) => setNewRealEmail(e.target.value)}
                        placeholder="student@newtonschools.sch.qa"
                        className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                      />
                      <input
                        type="password"
                        dir="ltr"
                        value={linkPassword}
                        onChange={(e) => setLinkPassword(e.target.value)}
                        placeholder={t('Confirm current password', 'تأكيد كلمة المرور الحالية')}
                        className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                      />
                      {linkError && <p className="text-rose-700">{linkError}</p>}
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setLinkEmailMode(false)}
                          className="px-2.5 py-1 text-slate-600 hover:text-[#0F1D3A] cursor-pointer"
                        >
                          {t('Cancel', 'إلغاء')}
                        </button>
                        <button
                          type="button"
                          disabled={linkingEmail}
                          onClick={(e) => void handleLinkRealEmail(e)}
                          className="px-3 py-1.5 font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-50 cursor-pointer"
                        >
                          {linkingEmail ? t('Sending...', 'جارٍ الإرسال...') : t('Verify & Link Email', 'تأكيد وربط البريد')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </form>
          )}
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
