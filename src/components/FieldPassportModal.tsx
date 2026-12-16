import { useState } from 'react';
import { BookOpen, CameraOff, Printer, ShieldCheck, X } from 'lucide-react';
import { LANDMARKS, NEWTON_SCHOOLS, QUESTS, type WitnessCode } from '../data/competitionData';
import { getLocalizedQuest } from '../data/questTranslationsAr';
import { useLanguage } from '../i18n/translations';
import { OfficialDocumentShell } from './OfficialDocumentShell';
import { ModalPortal } from './ModalPortal';

interface FieldPassportModalProps {
  open: boolean;
  onClose: () => void;
  defaultLandmark?: WitnessCode;
}

export function FieldPassportModal({
  open,
  onClose,
  defaultLandmark = 'QNL',
}: FieldPassportModalProps) {
  const { lang, t } = useLanguage();
  const [studentName, setStudentName] = useState('');
  const [campusCode, setCampusCode] = useState('NISWB');
  const [yearGroup, setYearGroup] = useState('Year 5');
  const [landmarkCode, setLandmarkCode] = useState<WitnessCode>(defaultLandmark);
  const [questId, setQuestId] = useState(() => {
    return QUESTS.find((q) => q.witness === defaultLandmark)?.id ?? QUESTS[0].id;
  });

  if (!open) return null;

  const school = NEWTON_SCHOOLS.find((s) => s.code === campusCode) ?? NEWTON_SCHOOLS[0];
  const landmark = LANDMARKS.find((l) => l.code === landmarkCode) ?? LANDMARKS[0];
  const landmarkQuests = QUESTS.filter((q) => q.witness === landmarkCode);
  const activeQuest = QUESTS.find((q) => q.id === questId) ?? landmarkQuests[0] ?? QUESTS[0];
  const activeQuestLoc = getLocalizedQuest(activeQuest, lang);

  const handleLandmarkChange = (code: WitnessCode) => {
    setLandmarkCode(code);
    const first = QUESTS.find((q) => q.witness === code);
    if (first) setQuestId(first.id);
  };

  return (
    <ModalPortal onClose={onClose} zIndexClass="z-[130]">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('Junior Archivist Field Passport (A4)', 'جواز المؤرخ الرقمي الميداني (A4)')}
        className="fixed inset-0 bg-[#091326]/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto print:static print:bg-white print:p-0"
        onClick={onClose}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl print:max-h-none print:border-0 print:shadow-none print:rounded-none"
        >
          {/* Modal Controls Bar (Hidden in Print) */}
          <div className="no-print bg-[#0F1D3A] text-white px-5 py-4 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5">
              <BookOpen className="w-5 h-5 text-[#EAD7A4] shrink-0" />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#EAD7A4]">
                  {t('Printable A4 Worksheet · Personalised Field Kit', 'ورقة عمل A4 قابلة للطباعة · جواز البحث الميداني')}
                </p>
                <h2 className="font-serif text-lg font-bold">
                  {t('Junior Archivist Field Passport', 'جواز المؤرخ الرقمي الميداني')}
                </h2>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0F1D3A] bg-[#EAD7A4] rounded-lg hover:bg-[#f3e3b8] cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{t('Print A4 Passport', 'طباعة الجواز (A4)')}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label={t('Close passport', 'إغلاق')}
                className="text-slate-300 hover:text-white p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Personalisation Inputs (Hidden in Print) */}
          <div className="no-print bg-[#F8FAFC] border-b border-slate-200 px-5 py-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 shrink-0">
            <div>
              <label className="block text-[11px] font-semibold text-[#0F1D3A] mb-1">
                {t('Student Name', 'اسم الطالب')}
              </label>
              <input
                type="text"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder={t('Optional — or write by hand', 'اختياري أو يُكتب بخط اليد')}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#0F1D3A] mb-1">
                {t('Newton Campus', 'الفرع')}
              </label>
              <select
                value={campusCode}
                onChange={(e) => setCampusCode(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                {NEWTON_SCHOOLS.map((s) => (
                  <option key={s.code} value={s.code}>
                    {lang === 'ar' ? s.nameAr : s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#0F1D3A] mb-1">
                {t('Year Group', 'الصف')}
              </label>
              <select
                value={yearGroup}
                onChange={(e) => setYearGroup(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                {Array.from({ length: 11 }, (_, i) => `Year ${i + 1}`).map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#0F1D3A] mb-1">
                {t('Cultural Witness', 'المعلم الثقافي')}
              </label>
              <select
                value={landmarkCode}
                onChange={(e) => handleLandmarkChange(e.target.value as WitnessCode)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                {LANDMARKS.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.code} — {lang === 'ar' ? l.nameAr : l.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#0F1D3A] mb-1">
                {t('Selected Quest', 'المهمة')}
              </label>
              <select
                value={activeQuest.id}
                onChange={(e) => setQuestId(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                {landmarkQuests.map((q) => {
                  const loc = getLocalizedQuest(q, lang);
                  return (
                    <option key={q.id} value={q.id}>
                      {q.id} — {loc.title}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          {/* Printable A4 Official Document Preview */}
          <div className="p-4 sm:p-6 overflow-y-auto flex-1 bg-slate-100/70 print:bg-white print:p-0">
            <OfficialDocumentShell
              title={t('Junior Archivist Field Passport', 'جواز المؤرخ الرقمي الميداني')}
              subtitle={t(
                'Carry this field sheet during your parent-supervised visit or virtual archive session to record primary sketches, heritage facts, and citations for your 15-mark Reflection Logbook.',
                'اصطحب هذه الورقة أثناء زيارتك الميدانية بإشراف ولي الأمر أو جلستك البحثية الرقمية لتدوين الرسومات والملاحظات التراثية والمراجع لسجل التأمل (15 درجة).',
              )}
              categoryLabel={t('Official Pupil Field Worksheet · Doc 04 Companion', 'ورقة عمل ميدانية رسمية · مرفق الوثيقة 04')}
              documentCode={`NGCC-2027-FP-${landmark.code}`}
              audienceLabel={`${campusCode} · ${yearGroup}`}
              metaStrip={[
                {
                  label: t('Junior Archivist', 'المؤرخ الرقمي'),
                  value: studentName.trim() || '________________________________',
                },
                {
                  label: t('Newton Campus', 'فرع مدرسة نيوتن'),
                  value: lang === 'ar' ? school.nameAr : school.name,
                },
                {
                  label: t('Cultural Witness', 'المعلم الثقافي'),
                  value: `${landmark.code} — ${lang === 'ar' ? landmark.nameAr : landmark.name}`,
                },
                {
                  label: t('Assigned Quest', 'المهمة المختارة'),
                  value: `${activeQuest.id} · ${activeQuestLoc.title}`,
                },
              ]}
            >
              {/* 1. Field Sketch Frame */}
              <section className="space-y-2 break-inside-avoid">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-serif text-base font-bold text-[#0F1D3A]">
                    {t('1. Primary Field Sketch Frame', '1. إطار الرسم الميداني الأولي')}
                  </h2>
                  <span className="text-[10.5px] text-slate-500">
                    {t('Sketch an architectural detail, artefact pattern, or stage layout', 'ارسم تفصيلاً معمارياً أو زخرفة قطعة أثرية أو مخططاً للمكان')}
                  </span>
                </div>
                <div
                  className="h-44 rounded-lg border-2 border-dashed border-[#C99A2E]/70 bg-[#FDFBF7] relative flex items-end justify-end p-2.5"
                  style={{
                    backgroundImage:
                      'radial-gradient(circle, rgba(15,29,58,0.12) 1px, transparent 1px)',
                    backgroundSize: '16px 16px',
                  }}
                >
                  <span className="text-[10px] font-mono text-slate-400 bg-white/90 px-2 py-0.5 rounded border border-slate-200">
                    {landmark.code} · {t('Pencil Sketch Zone', 'مساحة الرسم بقلم الرصاص')}
                  </span>
                </div>
              </section>

              {/* 2. Three Primary Observations Lines */}
              <section className="space-y-2.5 break-inside-avoid">
                <h2 className="font-serif text-base font-bold text-[#0F1D3A]">
                  {t('2. Three Primary Heritage Observations', '2. ثلاث ملاحظات تراثية أولية')}
                </h2>
                <div className="space-y-3">
                  {[
                    t('Observation 1 (Artefact, Manuscript, or Architectural Feature):', 'الملاحظة 1 (قطعة أثرية أو مخطوطة أو تفصيل معماري):'),
                    t('Observation 2 (Historical Story, Material, or Cultural Term):', 'الملاحظة 2 (قصة تاريخية أو مادة تقليدية أو مصطلح تراثي):'),
                    t('Observation 3 (How I Will Bring This Into My Digital Project):', 'الملاحظة 3 (كيف سأوظّف هذه الملاحظة في مشروعي الرقمي):'),
                  ].map((promptLabel, idx) => (
                    <div key={idx} className="space-y-1.5">
                      <p className="text-xs font-semibold text-[#0F1D3A]">{promptLabel}</p>
                      <div className="h-6 border-b border-slate-300" />
                      <div className="h-6 border-b border-slate-200" />
                    </div>
                  ))}
                </div>
              </section>

              {/* 3. Bibliography Citation Table */}
              <section className="space-y-2 break-inside-avoid">
                <h2 className="font-serif text-base font-bold text-[#0F1D3A]">
                  {t('3. Bibliography & Source Citation Table (15-Mark Logbook)', '3. جدول توثيق المصادر والمراجع (سجل التأمل 15 درجة)')}
                </h2>
                <table className="w-full text-xs border-collapse border border-slate-300">
                  <thead>
                    <tr className="bg-[#0F1D3A] text-white">
                      <th className="border border-slate-300 px-2.5 py-1.5 text-start font-semibold w-8">#</th>
                      <th className="border border-slate-300 px-2.5 py-1.5 text-start font-semibold">
                        {t('Exhibit Plaque / Book Title / Virtual URL', 'اسم المعروضة / الكتاب / الرابط الرقمي')}
                      </th>
                      <th className="border border-slate-300 px-2.5 py-1.5 text-start font-semibold w-36">
                        {t('Venue or Archive', 'المعلم أو الأرشيف')}
                      </th>
                      <th className="border border-slate-300 px-2.5 py-1.5 text-start font-semibold w-28">
                        {t('Date Accessed', 'تاريخ الاطلاع')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {[1, 2, 3].map((row) => (
                      <tr key={row}>
                        <td className="border border-slate-300 px-2.5 py-3 font-mono text-slate-500">{row}</td>
                        <td className="border border-slate-300 px-2.5 py-3" />
                        <td className="border border-slate-300 px-2.5 py-3" />
                        <td className="border border-slate-300 px-2.5 py-3" />
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>

              {/* 4. Zero-Flash Archivist Oath */}
              <section className="bg-[#FAF6EC] border border-[#C99A2E]/50 rounded-lg p-3.5 break-inside-avoid space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#0F1D3A]">
                  <CameraOff className="w-4 h-4 text-[#A87B0A] shrink-0" />
                  <span>{t('4. Zero-Flash Junior Archivist Oath (Al-Adab)', '4. عهد المؤرخ الرقمي وآداب الزيارة')}</span>
                </div>
                <p className="text-[11.5px] text-slate-700 leading-relaxed">
                  {t(
                    'I promise to wear my Witness ID visibly during family-supervised visits, keep camera flash strictly OFF to protect Qatari manuscripts and artefacts, speak softly, respect public privacy, and credit every primary source honestly.',
                    'أتعهد بارتداء بطاقة الشاهد بوضوح أثناء زياراتي العائلية، وإغلاق فلاش الكاميرا تماماً لحماية المخطوطات والآثار القطرية، والالتزام بالهدوء واحترام خصوصية الزوار وتوثيق جميع مصادري بأمانة.',
                  )}
                </p>
                <div className="grid grid-cols-2 gap-6 pt-2 text-[11px] text-slate-600">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#A87B0A] shrink-0" />
                    <span>{t('Archivist Signature: ___________________', 'توقيع الطالب: ___________________')}</span>
                  </div>
                  <div className="text-end">
                    <span>{t('Parent / Guardian Date: ____ / ____ / 2027', 'تاريخ إشراف ولي الأمر: ____ / ____ / 2027')}</span>
                  </div>
                </div>
              </section>
            </OfficialDocumentShell>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
