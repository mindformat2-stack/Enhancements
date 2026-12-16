import React, { useEffect, useMemo, useState } from 'react';
import { Check, ExternalLink, FileSignature, FileText, Lock, Palette, Plus, Printer, Share2, X } from 'lucide-react';
import { addDoc, collection, getDocs, limit, query, serverTimestamp, where } from 'firebase/firestore';
import { OFFICIAL_RESOURCES, type ResourceItem } from '../data/competitionData';
import { useLanguage } from '../i18n/translations';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from './Toast';
import { CeremonyConsentStudio } from './CeremonyConsentStudio';
import { PrintableConsentDocument } from './PrintableConsentDocument';
import { DriveHouseStyleFormatter } from './DriveHouseStyleFormatter';
import {
  OfficialHouseStyleDocument,
  isOfficialDocId,
  type OfficialDocId,
} from './OfficialDocumentsLibrary';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { COMPETITION_VISUALS } from '../lib/brandAssets';
import { buildShareUrl } from '../lib/shareLinks';
import { EditorialImage } from './EditorialImage';
import { ModalPortal } from './ModalPortal';
import type { SupplementaryResourceRecord } from '../types/portal';

type AudienceFilter = 'ALL' | 'STUDENT' | 'PARENT' | 'TEACHER';

export function ResourceVault() {
  const { lang, t } = useLanguage();
  const { user, isFaculty, studentProfile, signInWithGoogle } = useAuth();
  const { showToast } = useToast();
  const canAccessCeremonyConsent = isFaculty || Boolean(studentProfile?.ceremonyInvited);

  const [filter, setFilter] = useState<AudienceFilter>('ALL');
  const [extraResources, setExtraResources] = useState<SupplementaryResourceRecord[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showConsentStudio, setShowConsentStudio] = useState(false);
  const [showDriveFormatter, setShowDriveFormatter] = useState(false);
  const [activeDocPreview, setActiveDocPreview] = useState<OfficialDocId | null>(null);
  const [printDocMode, setPrintDocMode] = useState<'consent' | 'official_doc'>('consent');
  const [copiedPacksLink, setCopiedPacksLink] = useState(false);

  const handleCopyPacksLink = async () => {
    try {
      await navigator.clipboard.writeText(buildShareUrl({ view: 'resources' }));
      setCopiedPacksLink(true);
      showToast(
        t(
          'Direct link to Official Packs copied — ready for parent emails or Google Classroom.',
          'تم نسخ الرابط المباشر للأدلة الرسمية — جاهز للمشاركة.',
        ),
        'success',
      );
      window.setTimeout(() => setCopiedPacksLink(false), 2000);
    } catch {
      showToast(t('Unable to copy link automatically.', 'تعذر نسخ الرابط تلقائياً.'), 'info');
    }
  };

  // Add supplementary resource form (Faculty only)
  const [title, setTitle] = useState('');
  const [titleAr, setTitleAr] = useState('');
  const [desc, setDesc] = useState('');
  const [descAr, setDescAr] = useState('');
  const [audience, setAudience] = useState<'STUDENT' | 'PARENT' | 'TEACHER'>('STUDENT');
  const [format, setFormat] = useState('Google Doc');
  const [driveUrl, setDriveUrl] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const loadExtra = async () => {
      try {
        const q = isFaculty
          ? query(collection(db, 'resources'), limit(40))
          : query(collection(db, 'resources'), where('restricted', '==', false), limit(40));
        const snap = await getDocs(q);
        setExtraResources(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SupplementaryResourceRecord, 'id'>),
          })),
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'resources');
      }
    };
    void loadExtra();
  }, [isFaculty]);

  const combinedResources: ResourceItem[] = useMemo(() => {
    const mappedExtra: ResourceItem[] = extraResources.map((r) => ({
      id: r.id,
      audience: r.audience,
      title: r.title,
      titleAr: r.titleAr || r.title,
      desc: r.desc,
      descAr: r.descAr || r.desc,
      format: r.format,
      driveUrl: r.driveUrl,
      restricted: r.restricted,
    }));
    return [...OFFICIAL_RESOURCES, ...mappedExtra];
  }, [extraResources]);

  const visibleResources = useMemo(() => {
    if (filter === 'ALL') return combinedResources;
    return combinedResources.filter((r) => r.audience === filter);
  }, [combinedResources, filter]);

  const handleAddResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isFaculty) return;
    if (title.trim().length < 3 || desc.trim().length < 5 || driveUrl.trim().length < 8) {
      showToast(t('Please fill in title, description, and valid link.', 'يرجى تعبئة العنوان والوصف والرابط.'), 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: title.trim().slice(0, 140),
        titleAr: titleAr.trim().slice(0, 140),
        desc: desc.trim().slice(0, 400),
        descAr: descAr.trim().slice(0, 400),
        audience,
        format: format.trim().slice(0, 40),
        driveUrl: driveUrl.trim().slice(0, 500),
        restricted: audience === 'TEACHER',
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      };
      const ref = await addDoc(collection(db, 'resources'), payload);
      setExtraResources((prev) => [{ id: ref.id, ...payload }, ...prev]);
      setTitle('');
      setTitleAr('');
      setDesc('');
      setDescAr('');
      setDriveUrl('');
      setShowAddModal(false);
      showToast(t('Supplementary resource published.', 'تمت إضافة المصدر بنجاح.'), 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'resources');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickPrintBlankConsent = () => {
    setShowConsentStudio(false);
    setActiveDocPreview(null);
    setPrintDocMode('consent');
    window.setTimeout(() => {
      window.print();
    }, 80);
  };

  const handlePrintHouseStyleDoc = (docId: OfficialDocId) => {
    setActiveDocPreview(docId);
    setPrintDocMode('official_doc');
    window.setTimeout(() => {
      window.print();
    }, 100);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Dedicated A4 Print Views in Official Newton House Style */}
      {!showConsentStudio && printDocMode === 'consent' && (
        <div className="hidden print-only">
          <PrintableConsentDocument
            blank
            data={{
              studentName: '',
              campusCode: 'NISWB',
              yearGroup: '',
              attendancePermission: false,
              mediaRelease: false,
              medicalStatus: null,
              medicalDetails: '',
              transportationAck: false,
              parentName: '',
              signatureName: '',
              signedDate: '',
            }}
          />
        </div>
      )}

      {printDocMode === 'official_doc' && activeDocPreview && (
        <div className="hidden print-only">
          <OfficialHouseStyleDocument docId={activeDocPreview} />
        </div>
      )}

      {/* Header */}
      <div className="no-print border-b border-slate-200 pb-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-7 space-y-4">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#A87B0A] mb-2">
              {t('Official Documentation & Packs', 'الأدلة والنماذج الرسمية المعتمدة')}
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#0F1D3A]">
              {t('Download Guides, Forms & Handbooks', 'تحميل الأدلة والنماذج وحزم المسابقة')}
            </h1>
            <p className="text-sm text-slate-600 mt-2.5 leading-relaxed max-w-2xl">
              {t(
                'Access official Google Docs, printable A4 ceremony consent forms, and workbooks for students, families, and faculty. Restricted teacher handbooks unlock automatically for verified Newton Computing staff.',
                'تصفح المستندات الرسمية ونموذج موافقة الحفل الختامي القابل للطباعة للطلاب وأولياء الأمور والمعلمين. تُفتح أدلة المعلمين الحصرية تلقائياً عند تسجيل دخول الهيئة التدريسية.',
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => void handleCopyPacksLink()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0F1D3A] bg-white border border-slate-300 rounded-lg hover:bg-[#FAF6EC] hover:border-[#C99A2E]/60 transition-colors cursor-pointer"
            >
              {copiedPacksLink ? (
                <Check className="w-4 h-4 text-emerald-700" />
              ) : (
                <Share2 className="w-4 h-4 text-[#A87B0A]" />
              )}
              <span>
                {copiedPacksLink
                  ? t('Direct Link Copied', 'تم نسخ الرابط')
                  : t('Copy Direct Link', 'نسخ رابط الصفحة')}
              </span>
            </button>
            {isFaculty && (
              <>
                <button
                  type="button"
                  onClick={() => setShowDriveFormatter((v) => !v)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0F1D3A] bg-[#FAF6EC] border border-[#C99A2E]/60 rounded-lg hover:bg-[#F3E9CE] cursor-pointer"
                >
                  <Palette className="w-4 h-4 text-[#A87B0A]" />
                  <span>
                    {showDriveFormatter
                      ? t('Hide Drive Styler', 'إخفاء أداة التنسيق')
                      : t('Format Linked Google Drive Files', 'تنسيق ملفات جوجل درايف المرتبطة')}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddModal(true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-[#EAD7A4]" />
                  <span>{t('Add Supplementary Resource', 'إضافة مصدر جديد')}</span>
                </button>
              </>
            )}
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="rounded-xl overflow-hidden border border-slate-300 shadow-xs bg-white">
            <EditorialImage
              src={COMPETITION_VISUALS.digitalArchivistDesk}
              alt={t(
                'Official competition handbooks, field logbooks, and maroon lanyard arranged on a study desk',
                'الأدلة الرسمية للمسابقة وسجلات التأمل الميداني وشريط البطاقة على طاولة الدراسة',
              )}
              aspectClass="aspect-[16/9]"
              overlayKicker={t('2026–2027 Official Pack Suite', 'الحزمة الرسمية لموسم 2026–2027')}
              overlayTitle={t('Everything Students, Families & Faculty Need', 'كل ما يحتاجه الطالب والأسرة والهيئة التدريسية')}
            />
          </div>
        </div>
      </div>

      {isFaculty && showDriveFormatter && (
        <div className="no-print">
          <DriveHouseStyleFormatter extraResources={extraResources} compactHeader />
        </div>
      )}

      {/* Featured 5th Annual Ceremony Parental Consent Document (Admin-Assigned to Finalists & Winners, plus Faculty access) */}
      <section className="no-print bg-[#FAF6EC] border border-[#C99A2E]/45 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-4 min-h-[200px]">
          <EditorialImage
            src={COMPETITION_VISUALS.galaAwards}
            alt={t(
              'Newton Group Computing teachers and competition organisers celebrating with certificates and awards on the auditorium stage',
              'معلمو الحوسبة ومنظمو مسابقة مدارس نيوتن يحتفلون بالشهادات والدروع التقديرية على مسرح الحفل الختامي',
            )}
            aspectClass="aspect-[16/10] lg:aspect-auto lg:h-full"
            imgClassName="object-[50%_18%]"
            overlayKicker={t('29 April 2027 · 09:00–11:00 AM', '29 أبريل 2027 · 09:00–11:00 صباحاً')}
            overlayTitle={t('Newton International Academy Lusail', 'أكاديمية نيوتن الدولية لوسيل')}
          />
        </div>

        <div className="lg:col-span-8 p-6 sm:p-7 flex flex-col justify-between gap-5">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[#A87B0A]">
              {t(
                'Admin-Assigned Document · Finalists, Winners & Computing Faculty · A4 Portrait',
                'وثيقة يخصصها المشرف · للمتأهلين والفائزين ومعلمي الحوسبة · A4',
              )}
            </p>
            <h2 className="font-serif text-xl sm:text-2xl font-bold text-[#0F1D3A]">
              {t(
                '5th Annual Ceremony Parental Consent & Medical Declaration Form (2027)',
                'نموذج موافقة ولي الأمر والإقرار الطبي للحفل الختامي الخامس (2027)',
              )}
            </h2>
            <p className="text-sm text-slate-700 leading-relaxed">
              {canAccessCeremonyConsent
                ? t(
                    'For invited ceremony participants at Newton International Academy Lusail Auditorium (29 April 2027 · 09:00–11:00 AM). Fill and acknowledge digitally or print blank A4 copies for classroom distribution.',
                    'للمشاركين المدعوين إلى الحفل الختامي في مسرح أكاديمية نيوتن الدولية لوسيل (29 أبريل 2027 · 09:00–11:00 صباحاً). يمكن تعبئته وإقراره إلكترونياً أو طباعة نسخ A4 فارغة.',
                  )
                : t(
                    'To protect ceremony logistics at Newton International Academy Lusail Auditorium (29 April 2027), this form is unlocked directly by the Competition Admin inside the Student Hub for shortlisted finalists and award winners.',
                    'تنظيماً لإجراءات الحفل الختامي في مسرح أكاديمية نيوتن الدولية لوسيل (29 أبريل 2027)، يتم إتاحة هذا النموذج مباشرةً من قبل إدارة المسابقة داخل بوابة الطالب للمتأهلين والفائزين المختارين فقط.',
                  )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {canAccessCeremonyConsent ? (
              <>
                <button
                  type="button"
                  onClick={() => setShowConsentStudio((v) => !v)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F1D3A] text-white text-xs font-semibold hover:bg-[#172A52] transition-colors cursor-pointer"
                >
                  <FileSignature className="w-4 h-4 text-[#EAD7A4]" />
                  <span>
                    {showConsentStudio
                      ? t('Hide Interactive Form', 'إخفاء النموذج التفاعلي')
                      : t('Open & Fill Consent Form', 'فتح وتعبئة نموذج الموافقة')}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleQuickPrintBlankConsent}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-[#0F1D3A] text-xs font-semibold hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <Printer className="w-4 h-4 text-[#B8860B]" />
                  <span>{t('Print Blank A4 Form', 'طباعة نموذج A4 فارغ')}</span>
                </button>
                {isFaculty && (
                  <a
                    href="/assets/aistudio/Parental_Consent_Form_9ff9aefd.pdf"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-[#0F1D3A] hover:text-[#B8860B] underline underline-offset-4"
                  >
                    <span>{t('4th Annual PDF', 'مرجع النسخة الرابعة')}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </>
            ) : (
              <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white border border-[#C99A2E]/40 text-xs font-semibold text-[#0F1D3A]">
                <Lock className="w-3.5 h-3.5 text-[#A87B0A]" />
                <span>{t('Assigned by Admin in Student Hub', 'يُفعّل من الإدارة داخل بوابة الطالب')}</span>
              </div>
            )}
          </div>
        </div>
      </section>

      {canAccessCeremonyConsent && showConsentStudio && <CeremonyConsentStudio mode="document" />}

      {/* Audience Filter Bar */}
      <div className="no-print flex items-center gap-1 p-1 bg-[#F4F7FB] border border-slate-200 rounded-lg w-fit overflow-x-auto max-w-full">
        {(
          [
            { id: 'ALL', label: t('All Packs', 'الجميع') },
            { id: 'STUDENT', label: t('Student Guides', 'أدلة الطالب') },
            { id: 'PARENT', label: t('Parent Packs', 'حزم أولياء الأمور') },
            { id: 'TEACHER', label: t('Faculty Only', 'خاص بالمعلمين') },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilter(item.id)}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              filter === item.id
                ? 'bg-[#0F1D3A] text-white'
                : 'text-slate-600 hover:text-[#0F1D3A]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Resource Curatorial Grid */}
      <div className="no-print grid grid-cols-1 md:grid-cols-2 gap-6">
        {visibleResources.map((res) => {
          const isLocked = res.restricted && !isFaculty;
          return (
            <article
              key={res.id}
              className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    {res.audience === 'STUDENT'
                      ? t('Student Pack', 'حزمة الطالب')
                      : res.audience === 'PARENT'
                        ? t('Parent Pack', 'حزمة ولي الأمر')
                        : t('Faculty Restricted', 'خاص بالمعلمين')}
                    {' · '}
                    {res.format}
                  </span>
                  {res.restricted && (
                    <span className="inline-flex items-center gap-1 text-[#A87B0A] font-semibold">
                      <Lock className="w-3.5 h-3.5" />
                      {isFaculty ? t('Unlocked', 'مفتوح') : t('Faculty Only', 'مقيد')}
                    </span>
                  )}
                </div>

                <h2 className="font-serif text-lg font-bold text-[#0F1D3A]">
                  {lang === 'ar' ? res.titleAr : res.title}
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {lang === 'ar' ? res.descAr : res.desc}
                </p>
              </div>

              <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                {isLocked ? (
                  <button
                    type="button"
                    onClick={() => void signInWithGoogle()}
                    className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F1D3A] hover:text-[#A87B0A] cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>{t('Sign in as Newton Faculty to open', 'سجل الدخول كعضو هيئة تدريس لفتح الملف')}</span>
                  </button>
                ) : (
                  <>
                    {isOfficialDocId(res.id) && (
                      <button
                        type="button"
                        onClick={() => setActiveDocPreview(res.id as OfficialDocId)}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] transition-colors cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5 text-[#EAD7A4]" />
                        <span>{t('Open & Print', 'عرض وطباعة')}</span>
                      </button>
                    )}
                    <a
                      href={res.driveUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-[#F4F7FB] transition-colors"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#A87B0A]" />
                      <span>{t('Google Drive Copy', 'نسخة جوجل درايف')}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Faculty Add Resource Modal */}
      {showAddModal && (
        <ModalPortal onClose={() => setShowAddModal(false)}>
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 bg-[#091326]/60 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setShowAddModal(false)}
          >
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => void handleAddResource(e)}
              className="bg-white border border-slate-200 rounded-xl max-w-lg w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl"
            >
              <div className="bg-[#0F1D3A] text-white px-6 py-4 flex items-center justify-between shrink-0">
                <h2 className="font-serif text-lg font-bold">
                  {t('Add Supplementary Resource', 'إضافة مصدر إضافي')}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-6 space-y-4 overflow-y-auto flex-1">
              <div>
                <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                  {t('Title (English) *', 'العنوان بالإنجليزية *')}
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                  {t('Title (Arabic, optional)', 'العنوان بالعربية (اختياري)')}
                </label>
                <input
                  type="text"
                  dir="rtl"
                  value={titleAr}
                  onChange={(e) => setTitleAr(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                    {t('Audience', 'الفئة المستهدفة')}
                  </label>
                  <select
                    value={audience}
                    onChange={(e) => setAudience(e.target.value as 'STUDENT' | 'PARENT' | 'TEACHER')}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="STUDENT">Student</option>
                    <option value="PARENT">Parent</option>
                    <option value="TEACHER">Faculty Only</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                    {t('Format', 'الصيغة')}
                  </label>
                  <input
                    type="text"
                    value={format}
                    onChange={(e) => setFormat(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                  {t('Description *', 'الوصف *')}
                </label>
                <textarea
                  rows={2}
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                  {t('Document URL *', 'رابط المستند *')}
                </label>
                <input
                  type="url"
                  dir="ltr"
                  value={driveUrl}
                  onChange={(e) => setDriveUrl(e.target.value)}
                  placeholder="https://docs.google.com/..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  {t('Cancel', 'إلغاء')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-50 cursor-pointer"
                >
                  {saving ? t('Publishing...', 'جارٍ النشر...') : t('Publish Resource', 'نشر المصدر')}
                </button>
              </div>
            </div>
          </form>
        </div>
        </ModalPortal>
      )}
      {/* Official Competition Document Viewer & Print Studio Modal */}
      {activeDocPreview && (
        <ModalPortal onClose={() => setActiveDocPreview(null)}>
          <div
            role="dialog"
            aria-modal="true"
            className="no-print fixed inset-0 bg-[#091326]/65 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setActiveDocPreview(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-[#F8FAFC] border border-slate-200 rounded-xl max-w-4xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl"
            >
            <div className="bg-[#0F1D3A] text-white px-6 py-4 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div>
                <p className="text-[10.5px] font-semibold tracking-wider text-[#EAD7A4]">
                  {t('Official Competition Document · A4 Print Ready', 'وثيقة المسابقة الرسمية · جاهزة للطباعة A4')}
                </p>
                <h2 className="font-serif text-base sm:text-lg font-bold">
                  {OFFICIAL_RESOURCES.find((r) => r.id === activeDocPreview)?.title}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePrintHouseStyleDoc(activeDocPreview)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0F1D3A] bg-[#EAD7A4] rounded-lg hover:bg-white cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{t('Print / Save PDF (A4)', 'طباعة / حفظ PDF')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveDocPreview(null)}
                  className="p-1.5 text-slate-300 hover:text-white cursor-pointer"
                  aria-label="Close document preview"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="p-5 sm:p-6 overflow-y-auto flex-1">
              <OfficialHouseStyleDocument docId={activeDocPreview} />
            </div>
          </div>
        </div>
        </ModalPortal>
      )}
    </div>
  );
}
