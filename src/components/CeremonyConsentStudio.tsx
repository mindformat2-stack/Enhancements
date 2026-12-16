import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Lock,
  Printer,
  RotateCcw,
  Save,
  ShieldCheck,
} from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { NEWTON_SCHOOLS } from '../data/competitionData';
import { useLanguage } from '../i18n/translations';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from './Toast';
import {
  DEFAULT_CEREMONY_EVENT,
  PrintableConsentDocument,
  type ConsentDocumentData,
} from './PrintableConsentDocument';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  CeremonyConsentRecord,
  MedicalDeclarationStatus,
  StudentProfileRecord,
} from '../types/portal';

interface CeremonyConsentStudioProps {
  studentProfile?: StudentProfileRecord | null;
  ceremonyDate?: string;
  mode?: 'student' | 'parent' | 'document';
  onConsentChange?: (record: CeremonyConsentRecord | null) => void;
}

const YEAR_GROUP_OPTIONS = [
  'Year 1',
  'Year 2',
  'Year 3',
  'Year 4',
  'Year 5',
  'Year 6',
  'Year 7',
  'Year 8',
  'Year 9',
  'Year 10',
  'Year 11',
];

function formatTodayDisplay(): string {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function CeremonyConsentStudio({
  studentProfile,
  ceremonyDate,
  mode = 'student',
  onConsentChange,
}: CeremonyConsentStudioProps) {
  const { lang, t } = useLanguage();
  const { user, authReady, signInWithGoogle, signingIn } = useAuth();
  const { showToast } = useToast();

  // Persisted cloud consent record for the current account (if any)
  const [savedConsents, setSavedConsents] = useState<CeremonyConsentRecord[]>([]);
  const [activeRecordId, setActiveRecordId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Interactive form fields
  const [studentName, setStudentName] = useState(studentProfile?.pupilName ?? '');
  const [campusCode, setCampusCode] = useState(studentProfile?.campusCode ?? 'NISWB');
  const [yearGroup, setYearGroup] = useState(studentProfile?.yearGroup ?? 'Year 5');
  const [witnessSerial, setWitnessSerial] = useState(studentProfile?.witnessSerial ?? '');
  const [attendancePermission, setAttendancePermission] = useState(false);
  const [mediaRelease, setMediaRelease] = useState(false);
  const [medicalStatus, setMedicalStatus] = useState<MedicalDeclarationStatus>('clear');
  const [medicalDetails, setMedicalDetails] = useState('');
  const [transportationAck, setTransportationAck] = useState(false);
  const [parentName, setParentName] = useState(studentProfile?.parentName ?? '');
  const [signatureName, setSignatureName] = useState('');
  const [signedDate, setSignedDate] = useState(formatTodayDisplay);

  // Preview & Print mode ('filled' or 'blank')
  const [previewMode, setPreviewMode] = useState<'filled' | 'blank'>('filled');
  const [printBlank, setPrintBlank] = useState(false);

  // Sync defaults from studentProfile or logged-in Google parent if form is untouched
  useEffect(() => {
    if (studentProfile && !activeRecordId) {
      setStudentName((prev) => prev || studentProfile.pupilName);
      setCampusCode(studentProfile.campusCode);
      setYearGroup(studentProfile.yearGroup);
      setWitnessSerial(studentProfile.witnessSerial);
      setParentName((prev) => prev || studentProfile.parentName);
    } else if (user && !activeRecordId) {
      setParentName((prev) => prev || user.displayName || '');
    }
  }, [studentProfile, user, activeRecordId]);

  // Listen to signed-in user's saved Ceremony Consent records
  useEffect(() => {
    if (!authReady || !user) {
      setSavedConsents([]);
      setActiveRecordId(null);
      onConsentChange?.(null);
      return;
    }

    const q = query(
      collection(db, 'ceremony_consents'),
      where('ownerUid', '==', user.uid),
      limit(10),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: CeremonyConsentRecord[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CeremonyConsentRecord, 'id'>),
        }));
        setSavedConsents(list);
        const primary = list[0] ?? null;
        onConsentChange?.(primary);

        if (primary && !activeRecordId) {
          setActiveRecordId(primary.id);
          setStudentName(primary.studentName);
          setCampusCode(primary.campusCode);
          setYearGroup(primary.yearGroup);
          setWitnessSerial(primary.witnessSerial);
          setAttendancePermission(primary.attendancePermission);
          setMediaRelease(primary.mediaRelease);
          setMedicalStatus(primary.medicalStatus);
          setMedicalDetails(primary.medicalDetails);
          setTransportationAck(primary.transportationAck);
          setParentName(primary.parentName);
          setSignatureName(primary.signatureName);
          setSignedDate(primary.signedDate);
        }
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'ceremony_consents');
        } catch {
          // Non-fatal fallback
        }
      },
    );

    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user]);

  const activeRecord = savedConsents.find((r) => r.id === activeRecordId) ?? null;
  const isLockedVerified = activeRecord?.status === 'teacher_verified';

  const effectiveEventDate =
    ceremonyDate && !ceremonyDate.includes('Tentative')
      ? ceremonyDate
      : t(DEFAULT_CEREMONY_EVENT.dateEn, DEFAULT_CEREMONY_EVENT.dateAr);

  const formReady =
    studentName.trim().length >= 2 &&
    yearGroup.trim().length >= 2 &&
    attendancePermission &&
    transportationAck &&
    (medicalStatus === 'clear' || medicalDetails.trim().length >= 2) &&
    parentName.trim().length >= 2 &&
    signatureName.trim().length >= 2 &&
    signedDate.trim().length >= 4;

  const docData: ConsentDocumentData = {
    studentName: studentName.trim(),
    campusCode,
    yearGroup: yearGroup.trim(),
    witnessSerial: witnessSerial.trim(),
    eventTitle: t(DEFAULT_CEREMONY_EVENT.titleEn, DEFAULT_CEREMONY_EVENT.titleAr),
    eventDate: effectiveEventDate,
    attendancePermission,
    mediaRelease,
    medicalStatus,
    medicalDetails: medicalStatus === 'specified' ? medicalDetails.trim() : '',
    transportationAck,
    parentName: parentName.trim(),
    signatureName: signatureName.trim(),
    signedDate: signedDate.trim(),
    status: activeRecord?.status ?? 'draft',
    verifiedBy: activeRecord?.verifiedBy,
    referenceId: activeRecord?.id,
  };

  const handleLoadRecord = (rec: CeremonyConsentRecord) => {
    setActiveRecordId(rec.id);
    setStudentName(rec.studentName);
    setCampusCode(rec.campusCode);
    setYearGroup(rec.yearGroup);
    setWitnessSerial(rec.witnessSerial);
    setAttendancePermission(rec.attendancePermission);
    setMediaRelease(rec.mediaRelease);
    setMedicalStatus(rec.medicalStatus);
    setMedicalDetails(rec.medicalDetails);
    setTransportationAck(rec.transportationAck);
    setParentName(rec.parentName);
    setSignatureName(rec.signatureName);
    setSignedDate(rec.signedDate);
    setPreviewMode('filled');
  };

  const handleStartNewForm = () => {
    setActiveRecordId(null);
    setStudentName(studentProfile?.pupilName ?? '');
    setCampusCode(studentProfile?.campusCode ?? 'NISWB');
    setYearGroup(studentProfile?.yearGroup ?? 'Year 5');
    setWitnessSerial(studentProfile?.witnessSerial ?? '');
    setAttendancePermission(false);
    setMediaRelease(false);
    setMedicalStatus('clear');
    setMedicalDetails('');
    setTransportationAck(false);
    setParentName(studentProfile?.parentName ?? user?.displayName ?? '');
    setSignatureName('');
    setSignedDate(formatTodayDisplay());
    setPreviewMode('filled');
  };

  const handleSaveAcknowledgement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      showToast(
        t(
          'Sign in first to save your digital acknowledgement online, or use Print A4 Form below.',
          'سجّل الدخول أولاً لحفظ الموافقة إلكترونياً، أو استخدم زر طباعة نموذج A4 أدناه.',
        ),
        'info',
      );
      return;
    }
    if (isLockedVerified) {
      showToast(
        t('This consent has already been verified by your computing teacher.', 'تم اعتماد هذه الموافقة مسبقاً من معلم الحوسبة.'),
        'info',
      );
      return;
    }
    if (!formReady) {
      showToast(
        t(
          'Please complete student details, tick Attendance & Transportation, complete the Medical Declaration, and enter Parent Name and Signature.',
          'يرجى استكمال بيانات الطالب، والموافقة على الحضور والمواصلات والإقرار الطبي، وإدخال اسم ولي الأمر والتوقيع.',
        ),
        'error',
      );
      return;
    }

    setSaving(true);
    try {
      const sanitizedDetails = medicalStatus === 'specified' ? medicalDetails.trim().slice(0, 600) : '';
      if (activeRecord) {
        await updateDoc(doc(db, 'ceremony_consents', activeRecord.id), {
          studentName: studentName.trim().slice(0, 100),
          campusCode,
          yearGroup: yearGroup.trim().slice(0, 32),
          witnessSerial: witnessSerial.trim().slice(0, 32),
          attendancePermission: true,
          mediaRelease,
          medicalStatus,
          medicalDetails: sanitizedDetails,
          transportationAck: true,
          parentName: parentName.trim().slice(0, 100),
          signatureName: signatureName.trim().slice(0, 100),
          signedDate: signedDate.trim().slice(0, 30),
          status: 'acknowledged',
          updatedAt: serverTimestamp(),
        });
        showToast(
          t('Parental consent acknowledgement updated and saved.', 'تم تحديث وحفظ إقرار وموافقة ولي الأمر بنجاح.'),
          'success',
        );
      } else {
        const ref = await addDoc(collection(db, 'ceremony_consents'), {
          ownerUid: user.uid,
          studentName: studentName.trim().slice(0, 100),
          campusCode,
          yearGroup: yearGroup.trim().slice(0, 32),
          witnessSerial: witnessSerial.trim().slice(0, 32),
          eventTitle: DEFAULT_CEREMONY_EVENT.titleEn.slice(0, 140),
          eventDate: (ceremonyDate || DEFAULT_CEREMONY_EVENT.dateEn).slice(0, 80),
          attendancePermission: true,
          mediaRelease,
          medicalStatus,
          medicalDetails: sanitizedDetails,
          transportationAck: true,
          parentName: parentName.trim().slice(0, 100),
          signatureName: signatureName.trim().slice(0, 100),
          signedDate: signedDate.trim().slice(0, 30),
          status: 'acknowledged',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setActiveRecordId(ref.id);
        showToast(
          t(
            'Parental consent acknowledged and recorded! You can print a signed copy now.',
            'تم تسجيل موافقة ولي الأمر بنجاح! يمكنك طباعة النسخة الموقّعة الآن.',
          ),
          'success',
        );
      }
      setPreviewMode('filled');
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : t('Could not save parental consent.', 'تعذّر حفظ نموذج الموافقة.'),
        'error',
      );
    } finally {
      setSaving(false);
    }
  };

  const triggerPrint = (blankMode: boolean) => {
    setPrintBlank(blankMode);
    window.setTimeout(() => {
      window.print();
    }, 90);
  };

  return (
    <>
      <div className="no-print space-y-6">
        {/* Top Institutional Banner & Quick Print Bar */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wider text-[#A87B0A]">
              {t(
                'Official Ceremony Safeguarding Document · Adapted for 5th Annual (2027)',
                'وثيقة الموافقة الرسمية للحفل الختامي · محدثة للنسخة الخامسة (2027)',
              )}
            </p>
            <h2 className="font-serif text-2xl font-bold text-[#0F1D3A] mt-1">
              {t('Ceremony Parental Consent & Medical Declaration', 'نموذج موافقة ولي الأمر والإقرار الطبي للحفل الختامي')}
            </h2>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              {mode === 'student'
                ? t(
                    'Parents and guardians can review all ceremony terms, acknowledge attendance, media release, medical notes, and campus transport directly in your student account, and print a clean A4 copy for your computing teacher.',
                    'يمكن لولي الأمر مراجعة شروط الحفل الختامي والإقرار بالحضور والتصوير والحالة الطبية والمواصلات مباشرة من بوابة الطالب، ثم طباعة نسخة رسمية جاهزة للتسليم لمعلم الحوسبة.',
                  )
                : t(
                    'Complete and acknowledge the official 5th Annual Ceremony Parental Consent Form digitally, or print a blank A4 copy for wet-ink signature and return to your computing teacher.',
                    'أكمل نموذج موافقة ولي الأمر للحفل الختامي الخامس رقمياً أو اطبع نسخة A4 فارغة للتوقيع اليدوي وتسليمها لمعلم الحوسبة.',
                  )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => triggerPrint(false)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F1D3A] text-white text-xs font-semibold hover:bg-[#172A52] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-4 h-4 text-[#EAD7A4]" />
              <span>{t('Print Filled A4 Form', 'طباعة النموذج المعبّأ (A4)')}</span>
            </button>
            <button
              type="button"
              onClick={() => triggerPrint(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-[#0F1D3A] text-xs font-semibold hover:bg-[#F4F7FB] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-[#B8860B]" />
              <span>{t('Print Blank A4 Sheet', 'طباعة نسخة فارغة (A4)')}</span>
            </button>
          </div>
        </div>

        {/* Saved Forms Switcher (if family has multiple children / forms) */}
        {savedConsents.length > 0 && (
          <div className="bg-[#FAF6EC] border border-[#C99A2E]/40 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#B8860B] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-[#0F1D3A]">
                  {activeRecord?.status === 'teacher_verified'
                    ? t('Parental Consent Verified & Ceremony Seat Confirmed', 'تم التحقق من موافقة ولي الأمر وتأكيد مقعد الحفل')
                    : t('Parental Consent Acknowledged Online', 'تم تسجيل موافقة ولي الأمر إلكترونياً')}
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  {activeRecord?.status === 'teacher_verified'
                    ? t(
                        `Confirmed by ${activeRecord.verifiedBy || 'Computing Faculty'}. Print a copy below for your records.`,
                        `تم الاعتماد بواسطة ${activeRecord.verifiedBy || 'هيئة تدريس الحوسبة'}. يمكنك طباعة نسخة للاحتفاظ بها.`,
                      )
                    : t(
                        'Saved to your account and visible to your campus computing teacher. Print and return the signed copy if requested by your school.',
                        'محفوظة في حسابك ومرئية لمعلم الحوسبة في فرعك. يمكنك طباعة النسخة الموقّعة وتسليمها عند الطلب.',
                      )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {savedConsents.map((rec) => (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => handleLoadRecord(rec)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    rec.id === activeRecordId
                      ? 'bg-[#0F1D3A] text-white border-[#0F1D3A]'
                      : 'bg-white text-[#0F1D3A] border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {rec.studentName} · {rec.campusCode}
                </button>
              ))}
              {mode !== 'student' && (
                <button
                  type="button"
                  onClick={handleStartNewForm}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#0F1D3A] border border-slate-300 bg-white hover:bg-slate-50 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t('Add Another Child', 'إضافة طفل آخر')}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Split-Screen Interactive Form + Live A4 Document Proof */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Parent Interactive Acknowledgement Form */}
          <form
            onSubmit={(e) => void handleSaveAcknowledgement(e)}
            className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 space-y-6"
          >
            {/* Event Summary Strip */}
            <div className="p-4 rounded-xl bg-[#0F1D3A] text-white space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#EAD7A4]">
                {t('5th Annual Grand Finale Ceremony Details', 'تفاصيل الحفل الختامي للمسابقة السنوية الخامسة')}
              </p>
              <p className="font-serif text-base font-bold">
                {t(DEFAULT_CEREMONY_EVENT.themeEn, DEFAULT_CEREMONY_EVENT.themeAr)}
              </p>
              <p className="text-xs text-slate-300 tabular-nums">
                {effectiveEventDate} · {t(DEFAULT_CEREMONY_EVENT.timingsEn, DEFAULT_CEREMONY_EVENT.timingsAr)} ·{' '}
                {t(DEFAULT_CEREMONY_EVENT.venueEn, DEFAULT_CEREMONY_EVENT.venueAr)}
              </p>
            </div>

            {isLockedVerified && (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                <Lock className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <div className="text-xs text-emerald-900">
                  <p className="font-semibold">
                    {t('Verified & Locked by Computing Faculty', 'معتمد ومثبّت من معلم الحوسبة')}
                  </p>
                  <p className="mt-0.5">
                    {t(
                      'This form has been verified to confirm ceremony seat capacity. If you need to amend medical details, contact your campus computing teacher.',
                      'تم التحقق من هذا النموذج لتأكيد سعة المقاعد. في حال رغبتك بتحديث الملاحظات الطبية يرجى التواصل مع معلم الحوسبة.',
                    )}
                  </p>
                </div>
              </div>
            )}

            {/* Section 1: Student Identification */}
            <div className="space-y-4">
              <h3 className="font-serif text-lg font-bold text-[#0F1D3A] border-b border-slate-100 pb-2">
                {t('01. Student & Campus Details', '01. بيانات الطالب والفرع المدرسي')}
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#0F1D3A] mb-1.5">
                    {t("Student's Full Name *", 'الاسم الكامل للطالب *')}
                  </label>
                  <input
                    type="text"
                    required
                    disabled={isLockedVerified}
                    maxLength={100}
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder={t('e.g. Maryam Khalid Al-Thani', 'مثال: مريم خالد آل ثاني')}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F1D3A] disabled:bg-slate-50"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0F1D3A] mb-1.5">
                    {t('School Campus *', 'فرع المدرسة *')}
                  </label>
                  <select
                    disabled={isLockedVerified}
                    value={campusCode}
                    onChange={(e) => setCampusCode(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#0F1D3A] disabled:bg-slate-50"
                  >
                    {NEWTON_SCHOOLS.map((school) => (
                      <option key={school.code} value={school.code}>
                        {lang === 'ar' ? school.nameAr : school.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0F1D3A] mb-1.5">
                    {t('Class / Year Group *', 'الصف / المرحلة الدراسية *')}
                  </label>
                  <input
                    type="text"
                    list="newton-year-groups"
                    required
                    disabled={isLockedVerified}
                    maxLength={32}
                    value={yearGroup}
                    onChange={(e) => setYearGroup(e.target.value)}
                    placeholder={t('e.g. Year 5B', 'مثال: الصف الخامس B')}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F1D3A] disabled:bg-slate-50"
                  />
                  <datalist id="newton-year-groups">
                    {YEAR_GROUP_OPTIONS.map((yr) => (
                      <option key={yr} value={yr} />
                    ))}
                  </datalist>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#0F1D3A] mb-1.5">
                    {t('Witness ID Serial (Optional)', 'رقم بطاقة الشاهد (اختياري)')}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    disabled={isLockedVerified}
                    maxLength={32}
                    value={witnessSerial}
                    onChange={(e) => setWitnessSerial(e.target.value.toUpperCase())}
                    placeholder="WIT-2027-NIS1234"
                    className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F1D3A] disabled:bg-slate-50"
                  />
                </div>
              </div>
            </div>

            {/* Section 2: Ceremony Consent Checkboxes (Adapted from 4th Annual PDF) */}
            <div className="space-y-3.5">
              <h3 className="font-serif text-lg font-bold text-[#0F1D3A] border-b border-slate-100 pb-2">
                {t('02. Consent Items & Medical Declaration', '02. بنود الموافقة والإقرار الطبي')}
              </h3>

              {/* Item 1: Attendance Permission */}
              <label
                className={`flex items-start gap-3 p-4 rounded-xl border transition-colors ${
                  attendancePermission
                    ? 'bg-[#F4F7FB] border-[#0F1D3A]/35'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                } ${isLockedVerified ? 'opacity-80 cursor-default' : 'cursor-pointer'}`}
              >
                <input
                  type="checkbox"
                  disabled={isLockedVerified}
                  checked={attendancePermission}
                  onChange={(e) => setAttendancePermission(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-[#0F1D3A] shrink-0"
                />
                <div className="text-xs sm:text-sm leading-relaxed">
                  <p className="font-semibold text-[#0F1D3A]">
                    {t('Attendance Permission (Required)', 'إذن الحضور (مطلوب)')}
                  </p>
                  <p className="text-slate-600 mt-0.5 text-xs">
                    {t(
                      `I give permission for my child to attend The 5th Annual Newton Group Computing Competition Ceremony at the Newton International Academy (NIA) Lusail Auditorium on ${effectiveEventDate}, from 09:00 AM to 11:00 AM.`,
                      `أوافق على حضور ابني/ابنتي الحفل الختامي للمسابقة السنوية الخامسة للحوسبة في مسرح أكاديمية نيوتن العالمية (لوسيل) يوم ${effectiveEventDate} من الساعة 09:00 صباحاً حتى 11:00 صباحاً.`,
                    )}
                  </p>
                </div>
              </label>

              {/* Item 2: Media & Photography Release */}
              <label
                className={`flex items-start gap-3 p-4 rounded-xl border transition-colors ${
                  mediaRelease
                    ? 'bg-[#F4F7FB] border-[#0F1D3A]/35'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                } ${isLockedVerified ? 'opacity-80 cursor-default' : 'cursor-pointer'}`}
              >
                <input
                  type="checkbox"
                  disabled={isLockedVerified}
                  checked={mediaRelease}
                  onChange={(e) => setMediaRelease(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-[#0F1D3A] shrink-0"
                />
                <div className="text-xs sm:text-sm leading-relaxed">
                  <p className="font-semibold text-[#0F1D3A]">
                    {t('Media & Photography Release', 'إذن التصوير والنشر الإعلامي')}
                  </p>
                  <p className="text-slate-600 mt-0.5 text-xs">
                    {t(
                      'I give permission for my child to be photographed and/or filmed during the event. I understand these high-quality images and project showcases may be used for educational and promotional purposes, including ClassDojo updates, official school social media platforms, and school publications.',
                      'أوافق على تصوير ابني/ابنتي فوتوغرافياً أو بالفيديو خلال الفعالية لاستخدامها لأغراض تعليمية وترويجية بما في ذلك تحديثات ClassDojo ومنصات التواصل الاجتماعي الرسمية ومطبوعات المدرسة.',
                    )}
                  </p>
                </div>
              </label>

              {/* Item 3 & 4: Medical Declaration (Mutually Exclusive) */}
              <div className="p-4 rounded-xl border border-slate-200 bg-[#F8FAFC] space-y-3">
                <p className="text-xs font-semibold text-[#0F1D3A]">
                  {t('Medical Declaration (Select One) *', 'الإقرار الطبي (اختر واحداً) *')}
                </p>

                <label
                  className={`flex items-start gap-3 p-3 rounded-lg border transition-colors ${
                    medicalStatus === 'clear'
                      ? 'bg-white border-[#0F1D3A]'
                      : 'bg-transparent border-slate-200'
                  } ${isLockedVerified ? 'cursor-default' : 'cursor-pointer'}`}
                >
                  <input
                    type="radio"
                    name="medicalDeclaration"
                    disabled={isLockedVerified}
                    checked={medicalStatus === 'clear'}
                    onChange={() => setMedicalStatus('clear')}
                    className="mt-0.5 w-4 h-4 accent-[#0F1D3A] shrink-0"
                  />
                  <div className="text-xs leading-relaxed">
                    <p className="font-semibold text-[#0F1D3A]">
                      {t('Medical Declaration (Clear)', 'الإقرار الطبي (سليم — لا توجد حالات)')}
                    </p>
                    <p className="text-slate-600 mt-0.5">
                      {t(
                        'I confirm that my child does not have any medical conditions or allergies that require special attention during the event.',
                        'أؤكد أن ابني/ابنتي لا يعاني من أي حالات طبية أو حساسية تتطلب عناية خاصة أثناء الفعالية.',
                      )}
                    </p>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-3 p-3 rounded-lg border transition-colors ${
                    medicalStatus === 'specified'
                      ? 'bg-amber-50/70 border-amber-500/70'
                      : 'bg-transparent border-slate-200'
                  } ${isLockedVerified ? 'cursor-default' : 'cursor-pointer'}`}
                >
                  <input
                    type="radio"
                    name="medicalDeclaration"
                    disabled={isLockedVerified}
                    checked={medicalStatus === 'specified'}
                    onChange={() => setMedicalStatus('specified')}
                    className="mt-0.5 w-4 h-4 accent-[#0F1D3A] shrink-0"
                  />
                  <div className="text-xs leading-relaxed flex-1">
                    <p className="font-semibold text-[#0F1D3A] flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
                      <span>
                        {t('Medical Declaration (Condition Specified)', 'الإقرار الطبي (توجد حالة طبية أو حساسية)')}
                      </span>
                    </p>
                    <p className="text-slate-600 mt-0.5">
                      {t(
                        'My child has medical conditions or allergies requiring attention. Specify details and required emergency medication below:',
                        'يعاني ابني/ابنتي من حالة طبية أو حساسية تتطلب الانتباه. يرجى تحديد التفاصيل والأدوية الطارئة المطلوبة أدناه:',
                      )}
                    </p>
                  </div>
                </label>

                {medicalStatus === 'specified' && (
                  <div>
                    <textarea
                      rows={3}
                      required
                      disabled={isLockedVerified}
                      maxLength={600}
                      value={medicalDetails}
                      onChange={(e) => setMedicalDetails(e.target.value)}
                      placeholder={t(
                        'e.g. Severe peanut allergy — carries EpiPen in school bag; asthma inhaler if needed.',
                        'مثال: حساسية شديدة من الفول السوداني — يحمل قلم EpiPen؛ أو بخاخ الربو عند الحاجة.',
                      )}
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-amber-400 rounded-lg focus:outline-none focus:border-[#0F1D3A] disabled:bg-slate-50"
                    />
                  </div>
                )}
              </div>

              {/* Item 5: Transportation Acknowledgement */}
              <label
                className={`flex items-start gap-3 p-4 rounded-xl border transition-colors ${
                  transportationAck
                    ? 'bg-[#F4F7FB] border-[#0F1D3A]/35'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                } ${isLockedVerified ? 'opacity-80 cursor-default' : 'cursor-pointer'}`}
              >
                <input
                  type="checkbox"
                  disabled={isLockedVerified}
                  checked={transportationAck}
                  onChange={(e) => setTransportationAck(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-[#0F1D3A] shrink-0"
                />
                <div className="text-xs sm:text-sm leading-relaxed">
                  <p className="font-semibold text-[#0F1D3A]">
                    {t('Transportation Acknowledgement (Required)', 'إقرار المواصلات والإشراف (مطلوب)')}
                  </p>
                  <p className="text-slate-600 mt-0.5 text-xs">
                    {t(
                      "I understand that my child's home campus is responsible for coordinating and supervising the transportation to and from the NIA-LUSAIL event venue.",
                      'أقر بأن الفرع المدرسي التابع له ابني/ابنتي مسؤول عن تنسيق والإشراف على المواصلات من وإلى مقر الفعالية في أكاديمية نيوتن العالمية — لوسيل.',
                    )}
                  </p>
                </div>
              </label>
            </div>

            {/* Section 3: Parent/Guardian Signature & Date */}
            <div className="space-y-4">
              <h3 className="font-serif text-lg font-bold text-[#0F1D3A] border-b border-slate-100 pb-2">
                {t('03. Parent/Guardian Sign-Off', '03. توقيع وإقرار ولي الأمر')}
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#0F1D3A] mb-1.5">
                    {t('Parent/Guardian Full Name *', 'الاسم الكامل لولي الأمر *')}
                  </label>
                  <input
                    type="text"
                    required
                    disabled={isLockedVerified}
                    maxLength={100}
                    value={parentName}
                    onChange={(e) => setParentName(e.target.value)}
                    placeholder={t('e.g. Khalid Al-Thani', 'مثال: خالد آل ثاني')}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F1D3A] disabled:bg-slate-50"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0F1D3A] mb-1.5">
                    {t('Parent Signature (Type Full Name) *', 'توقيع ولي الأمر (اكتب الاسم الكامل) *')}
                  </label>
                  <input
                    type="text"
                    required
                    disabled={isLockedVerified}
                    maxLength={100}
                    value={signatureName}
                    onChange={(e) => setSignatureName(e.target.value)}
                    placeholder={t('Type full name to sign digitally', 'اكتب الاسم الكامل للتوقيع الرقمي')}
                    className="w-full px-3.5 py-2.5 text-sm font-serif italic border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F1D3A] disabled:bg-slate-50"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0F1D3A] mb-1.5">
                    {t('Date *', 'التاريخ *')}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    required
                    disabled={isLockedVerified}
                    maxLength={30}
                    value={signedDate}
                    onChange={(e) => setSignedDate(e.target.value)}
                    placeholder="DD/MM/YYYY"
                    className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F1D3A] disabled:bg-slate-50"
                  />
                </div>
              </div>
            </div>

            {/* Submit / Auth Gate / Print Footer */}
            <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              {user ? (
                <button
                  type="submit"
                  disabled={saving || isLockedVerified || !formReady}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#0F1D3A] text-white text-xs sm:text-sm font-semibold hover:bg-[#172A52] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {activeRecord ? (
                    <Save className="w-4 h-4 text-[#EAD7A4]" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-[#EAD7A4]" />
                  )}
                  <span>
                    {saving
                      ? t('Saving Acknowledgement...', 'جارٍ حفظ الموافقة...')
                      : isLockedVerified
                        ? t('Verified by Teacher', 'تم الاعتماد من المعلم')
                        : activeRecord
                          ? t('Update Digital Acknowledgement', 'تحديث الموافقة الرقمية')
                          : t('Acknowledge & Save Parental Consent', 'تأكيد وحفظ موافقة ولي الأمر')}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() => void signInWithGoogle()}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#0F1D3A] text-white text-xs sm:text-sm font-semibold hover:bg-[#172A52] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-[#EAD7A4]" />
                  <span>
                    {t('Sign In to Save Online (Optional)', 'سجّل الدخول لحفظ الموافقة إلكترونياً')}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => triggerPrint(false)}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-xl border border-slate-300 bg-white text-[#0F1D3A] text-xs font-semibold hover:bg-[#F4F7FB] transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4 text-[#B8860B]" />
                <span>{t('Print Official Copy', 'طباعة النسخة الرسمية')}</span>
              </button>
            </div>
          </form>

          {/* Right Column: Live A4 Printable Document Proof */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="font-serif text-base font-bold text-[#0F1D3A]">
                    {t('Live A4 Document Preview', 'معاينة وثيقة A4 المباشرة')}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {t('Prints cleanly on a single A4 portrait sheet.', 'تُطبع بوضوح على صفحة A4 عمودية واحدة.')}
                  </p>
                </div>

                <div className="flex items-center gap-1 p-1 bg-[#F4F7FB] border border-slate-200 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setPreviewMode('filled')}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                      previewMode === 'filled'
                        ? 'bg-[#0F1D3A] text-white'
                        : 'text-slate-600 hover:text-[#0F1D3A]'
                    }`}
                  >
                    {t('Filled', 'معبّأ')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('blank')}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                      previewMode === 'blank'
                        ? 'bg-[#0F1D3A] text-white'
                        : 'text-slate-600 hover:text-[#0F1D3A]'
                    }`}
                  >
                    {t('Blank', 'فارغ')}
                  </button>
                </div>
              </div>

              <div className="bg-[#F8FAFC] p-3 rounded-xl border border-slate-200">
                <PrintableConsentDocument
                  data={docData}
                  blank={previewMode === 'blank'}
                  compactPreview
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-500">
                <span>
                  {t(
                    'Adapted from the 4th Annual Ceremony Consent Form.',
                    'محدّث عن نموذج موافقة الحفل الختامي للمسابقة الرابعة.',
                  )}
                </span>
                <a
                  href="/assets/aistudio/Parental_Consent_Form_9ff9aefd.pdf"
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-[#0F1D3A] hover:text-[#B8860B] underline underline-offset-4"
                >
                  {t('View 4th Annual Reference PDF', 'عرض مرجع النسخة الرابعة PDF')}
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Dedicated Print-Only Single-Page A4 Consent Form */}
      <div className="hidden print-only">
        <PrintableConsentDocument data={docData} blank={printBlank} />
      </div>
    </>
  );
}
