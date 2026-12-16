import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  FileCheck2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { CATEGORIES, QUESTS } from '../data/competitionData';
import { useLanguage } from '../i18n/translations';
import { useToast } from './Toast';

interface PreSubmissionCheckerProps {
  questId: string;
  witnessSerial: string;
  standardFilename: string;
  projectUrl: string;
  walkthroughUrl: string;
  logbookSummary: string;
  onInsertAiStatement?: (statement: string) => void;
}

const AI_ASSIST_OPTIONS = [
  { id: 'none', en: 'No AI tools used (100% independent authoring)', ar: 'لم أستخدم أي أداة ذكاء اصطناعي (عمل مستقل 100%)' },
  { id: 'brainstorm', en: 'Brainstorming & heritage research questions', ar: 'العصف الذهني وصياغة أسئلة البحث التراثي' },
  { id: 'debug', en: 'Debugging code errors or checking logic', ar: 'تصحيح أخطاء البرمجة ومراجعة المنطق' },
  { id: 'proofread', en: 'Spelling, grammar, or bilingual proofreading', ar: 'التدقيق الإملائي واللغوي' },
] as const;

export function PreSubmissionChecker({
  questId,
  witnessSerial,
  standardFilename,
  projectUrl,
  walkthroughUrl,
  logbookSummary,
  onInsertAiStatement,
}: PreSubmissionCheckerProps) {
  const { lang, t } = useLanguage();
  const { showToast } = useToast();

  const [manualChecks, setManualChecks] = useState<Record<string, boolean>>({
    nonAnonymous: false,
    techSpec: false,
    workbookParts: false,
    aiOriginality: false,
  });

  const [aiMode, setAiMode] = useState<'none' | 'assisted'>('none');
  const [aiToolName, setAiToolName] = useState('');
  const [aiPurposes, setAiPurposes] = useState<string[]>(['brainstorm']);
  const [copiedStatement, setCopiedStatement] = useState(false);

  const quest = useMemo(
    () => QUESTS.find((q) => q.id === questId) ?? QUESTS[0],
    [questId],
  );
  const category = useMemo(
    () => CATEGORIES.find((c) => c.num === quest.catNum) ?? CATEGORIES[0],
    [quest],
  );

  const isProgramming = category.name === 'Programming';
  const isPresentation = category.name === 'Presentation';

  const techSpecText = useMemo(() => {
    if (isProgramming) {
      return t(
        'Packaged executable source code (.sb3, .py, .html/.css/.js, .zip) PLUS a 2–3 minute screen-recorded walkthrough video (.mp4) showing code & interface.',
        'ملف الكود البرمجي القابل للتشغيل (.sb3 أو .py أو .zip) بالإضافة إلى فيديو شرح مسجل للشاشة مدته 2–3 دقائق (.mp4).',
      );
    }
    if (isPresentation) {
      return t(
        'Slide deck or narrated presentation runs 5–10 minutes and all embedded audio, video, and heritage images play smoothly offline.',
        'عرض تقديمي مدته 5–10 دقائق مع التأكد من عمل جميع الصور والمقاطع الصوتية والمرئية بسلاسة.',
      );
    }
    return t(
      'Exported as a crisp high-resolution A4 PDF or PNG file (300 DPI recommended) with legible typography and clean layout.',
      'تصدير التصميم بدقة عالية بصيغة PDF أو PNG بحجم A4 (يُفضل 300 DPI) مع وضوح النصوص وتناسق العناصر.',
    );
  }, [isProgramming, isPresentation, t]);

  const autoChecks = useMemo(() => {
    const hasSerial = /^WIT-2027-[A-Z0-9-]+$/i.test(witnessSerial.trim());
    const hasValidFilename = standardFilename.trim().length >= 12 && !/\s/.test(standardFilename.trim());
    const hasProjectLink = /^https?:\/\/.+/i.test(projectUrl.trim());
    const hasWalkthroughIfNeeded = !isProgramming || /^https?:\/\/.+/i.test(walkthroughUrl.trim());
    const hasLogbook = logbookSummary.trim().length >= 30;
    return {
      hasSerial,
      hasValidFilename,
      hasProjectLink,
      hasWalkthroughIfNeeded,
      hasLogbook,
    };
  }, [witnessSerial, standardFilename, projectUrl, walkthroughUrl, logbookSummary, isProgramming]);

  const checklistItems = [
    {
      id: 'serial',
      auto: true,
      passed: autoChecks.hasSerial,
      title: t('1. Active Witness ID & Signed Parental Consent', '1. بطاقة الشاهد الفعالة وموافقة ولي الأمر'),
      detail: autoChecks.hasSerial
        ? t(`Verified format: ${witnessSerial.trim()}`, `تم التحقق من الرقم التسلسلي: ${witnessSerial.trim()}`)
        : t('Select or enter your WIT-2027-... serial from your registered Witness ID.', 'اختر أو أدخل رقم بطاقة الشاهد WIT-2027-... المسجل.'),
    },
    {
      id: 'nonAnonymous',
      auto: false,
      passed: manualChecks.nonAnonymous,
      title: t('2. Non-Anonymous Identification on Cover', '2. وضوح بيانات الطالب على الغلاف'),
      detail: t(
        'Full Name, Year/Class, Full Newton School Name, and Quest Title are clearly visible on your cover slide/title screen and workbook.',
        'الاسم الكامل والصف واسم فرع مدرسة نيوتن الكامل وعنوان المهمة واضحة على الغلاف وسجل التأمل.',
      ),
    },
    {
      id: 'techSpec',
      auto: false,
      passed: manualChecks.techSpec && autoChecks.hasWalkthroughIfNeeded,
      title: t(`3. ${category.name} Technical Specs (Cat ${category.num})`, `3. المواصفات الفنية لمسار ${category.nameAr} (الفئة ${category.num})`),
      detail:
        isProgramming && !autoChecks.hasWalkthroughIfNeeded
          ? `${techSpecText} ${t('(Add your 2–3 min walkthrough link on the form.)', '(أضف رابط فيديو الشرح في النموذج.)')}`
          : techSpecText,
    },
    {
      id: 'workbookParts',
      auto: false,
      passed: manualChecks.workbookParts && autoChecks.hasLogbook,
      title: t('4. 15-Mark Reflection Logbook & Bibliography (Parts A, B & C)', '4. سجل التأمل وقائمة المراجع (15 درجة)'),
      detail: t(
        'Field observations (visit or Virtual Masterclass), design/debugging reflections, and full bibliography with dates accessed are completed.',
        'توثيق الملاحظات الميدانية (الزيارة أو الدرس الافتراضي) وتأملات التطوير وقائمة المراجع كاملة مع تاريخ الاطلاع.',
      ),
    },
    {
      id: 'aiOriginality',
      auto: false,
      passed: manualChecks.aiOriginality,
      title: t('5. Originality & Responsible AI Disclosure', '5. الأصالة والإفصاح الشفاف عن الذكاء الاصطناعي'),
      detail: t(
        'Confirmed 100% student-led artefact with any AI learning/debugging support transparently logged below.',
        'تأكيد أن المشروع بقيادة الطالب 100% مع الإفصاح الشفاف عن أي مساعدة تعلم أو تصحيح أدناه.',
      ),
    },
    {
      id: 'filename',
      auto: true,
      passed: autoChecks.hasValidFilename,
      title: t('6. Mandatory Standard Filename Format', '6. صيغة اسم الملف القياسية المعتمدة'),
      detail: autoChecks.hasValidFilename
        ? t(`Valid filename ready: ${standardFilename}`, `اسم الملف مطابق للمعيار: ${standardFilename}`)
        : t('Fill in pupil name and quest so your standard filename has no spaces.', 'أكمل اسم الطالب والمهمة ليتم توليد اسم ملف قياسي خالٍ من المسافات.'),
    },
    {
      id: 'link',
      auto: true,
      passed: autoChecks.hasProjectLink,
      title: t('7. Accessible Cloud Link Before 8 April 2027 (23:59 GMT+3)', '7. رابط مشروع يعمل قبل 8 أبريل 2027 الساعة 23:59'),
      detail: autoChecks.hasProjectLink
        ? t('Cloud link format detected — confirm sharing is set so Newton judges can open it.', 'الرابط سليم — يرجى التأكد من تفعيل صلاحية العرض للجنة التحكيم.')
        : t('Upload to Google Drive or paste your https:// project link.', 'ارفع الملف إلى جوجل درايف أو الصق رابط المشروع https://.'),
    },
  ];

  const completedCount = checklistItems.filter((item) => item.passed).length;
  const allReady = completedCount === checklistItems.length;

  const generatedAiStatement = useMemo(() => {
    const today = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    if (aiMode === 'none') {
      return `AI Transparency & Originality Declaration (${today}): I confirm this ${category.name} project (${quest.id}) is 100% my own original work. No generative AI tools were used during research, creation, or editing.`;
    }
    const toolLabel = aiToolName.trim() || 'AI Learning Assistant';
    const selectedLabels = AI_ASSIST_OPTIONS.filter(
      (opt) => opt.id !== 'none' && aiPurposes.includes(opt.id),
    ).map((opt) => opt.en);
    const usageText =
      selectedLabels.length > 0 ? selectedLabels.join('; ') : 'learning and debugging guidance';
    return `AI Transparency & Originality Declaration (${today}): I led and authored this ${category.name} project (${quest.id}) myself. I responsibly consulted ${toolLabel} only for: ${usageText}. All final designs, writing, heritage citations, and creative decisions are my own.`;
  }, [aiMode, aiToolName, aiPurposes, category.name, quest.id]);

  const togglePurpose = (id: string) => {
    setAiPurposes((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleCopyStatement = async () => {
    try {
      await navigator.clipboard.writeText(generatedAiStatement);
      setCopiedStatement(true);
      showToast(
        t('AI Transparency Declaration copied.', 'تم نسخ إقرار الشفافية بنجاح.'),
        'success',
      );
      window.setTimeout(() => setCopiedStatement(false), 2000);
    } catch {
      showToast(t('Unable to copy automatically.', 'تعذر النسخ التلقائي.'), 'info');
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Header & Live Readiness Score */}
      <div className="p-5 bg-[#FAF6EC]/85 border-b border-[#C99A2E]/35 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-wider uppercase text-[#8C6508]">
            {t('72-Hour Pre-Flight Audit', 'تدقيق الجاهزية قبل التسليم')}
          </p>
          <h3 className="font-serif text-lg font-bold text-[#0F1D3A] mt-0.5 flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-[#A87B0A] shrink-0" />
            <span>{t('Submission Quality Checklist', 'قائمة فحص جودة المشروع')}</span>
          </h3>
        </div>
        <div className="text-end shrink-0">
          <p
            className={`font-mono text-lg font-bold tabular-nums ${
              allReady ? 'text-emerald-700' : 'text-[#0F1D3A]'
            }`}
          >
            {completedCount} / {checklistItems.length}
          </p>
          <p className="text-[11px] text-slate-600">
            {allReady ? t('Ready to Submit', 'جاهز للتسليم') : t('Checks Passed', 'بنود مكتملة')}
          </p>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="h-1.5 w-full bg-slate-100">
        <div
          className={`h-full transition-all duration-300 ${
            allReady ? 'bg-emerald-600' : 'bg-[#C99A2E]'
          }`}
          style={{ width: `${Math.round((completedCount / checklistItems.length) * 100)}%` }}
        />
      </div>

      {/* 7 Official Verification Points */}
      <div className="divide-y divide-slate-100 p-5 space-y-1">
        {checklistItems.map((item) => (
          <div key={item.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start gap-3">
            {item.auto ? (
              <div
                className={`mt-0.5 w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${
                  item.passed
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-slate-100 text-slate-400'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
              </div>
            ) : (
              <input
                type="checkbox"
                checked={Boolean(manualChecks[item.id])}
                onChange={(e) =>
                  setManualChecks((prev) => ({ ...prev, [item.id]: e.target.checked }))
                }
                className="mt-1 w-4 h-4 accent-[#0F1D3A] rounded shrink-0 cursor-pointer"
              />
            )}
            <div className="min-w-0 text-xs">
              <p
                className={`font-semibold ${
                  item.passed ? 'text-[#0F1D3A]' : 'text-slate-700'
                }`}
              >
                {item.title}
              </p>
              <p className="text-slate-600 leading-relaxed mt-0.5 break-words">{item.detail}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Responsible AI & Integrity Transparency Statement Builder */}
      <div className="p-5 bg-[#F8FAFC] border-t border-slate-200 space-y-3.5">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-[#A87B0A] shrink-0 mt-0.5" />
          <div>
            <p className="text-xs font-bold text-[#0F1D3A]">
              {t('15-Mark AI Transparency Statement Helper', 'مولّد إقرار شفافية الذكاء الاصطناعي (15 درجة)')}
            </p>
            <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
              {t(
                'Generate a clear integrity declaration for your Reflection Logbook so judges can award full Integrity & Originality marks.',
                'أنشئ إقراراً واضحاً للنزاهة الأكاديمية لإدراجه في سجل التأمل وضمان الدرجة الكاملة لمعيار الأصالة.',
              )}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 p-1 bg-white border border-slate-200 rounded-lg text-xs font-semibold">
          <button
            type="button"
            onClick={() => setAiMode('none')}
            className={`py-1.5 px-2 rounded-md transition-colors cursor-pointer ${
              aiMode === 'none'
                ? 'bg-[#0F1D3A] text-white'
                : 'text-slate-600 hover:text-[#0F1D3A]'
            }`}
          >
            {t('No AI Used', 'بدون ذكاء اصطناعي')}
          </button>
          <button
            type="button"
            onClick={() => setAiMode('assisted')}
            className={`py-1.5 px-2 rounded-md transition-colors cursor-pointer ${
              aiMode === 'assisted'
                ? 'bg-[#0F1D3A] text-white'
                : 'text-slate-600 hover:text-[#0F1D3A]'
            }`}
          >
            {t('Disclose AI Learning Aid', 'إفصاح عن أداة تعلم')}
          </button>
        </div>

        {aiMode === 'assisted' && (
          <div className="space-y-2.5">
            <input
              type="text"
              value={aiToolName}
              onChange={(e) => setAiToolName(e.target.value)}
              placeholder={t('Tool name (e.g. Gemini, Scratch Helper, Grammarly)', 'اسم الأداة المستخدمة')}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
            />
            <div className="space-y-1.5">
              {AI_ASSIST_OPTIONS.filter((o) => o.id !== 'none').map((opt) => (
                <label
                  key={opt.id}
                  className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={aiPurposes.includes(opt.id)}
                    onChange={() => togglePurpose(opt.id)}
                    className="accent-[#0F1D3A]"
                  />
                  <span>{lang === 'ar' ? opt.ar : opt.en}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-lg p-3 text-[11px] text-slate-700 leading-relaxed">
          {generatedAiStatement}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onInsertAiStatement && (
            <button
              type="button"
              onClick={() => {
                onInsertAiStatement(generatedAiStatement);
                setManualChecks((prev) => ({ ...prev, aiOriginality: true }));
                showToast(
                  t('Declaration inserted into your Logbook Summary.', 'تم إدراج إقرار الشفافية في ملخص سجل التأمل.'),
                  'success',
                );
              }}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#EAD7A4]" />
              <span>{t('Insert into Logbook Summary', 'إدراج في ملخص السجل')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleCopyStatement()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0F1D3A] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            {copiedStatement ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-[#B8860B]" />
            )}
            <span>{copiedStatement ? t('Copied', 'تم النسخ') : t('Copy', 'نسخ')}</span>
          </button>
        </div>

        {allReady && (
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
            <FileCheck2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              {t('All 7 pre-submission checks verified — ready to submit!', 'جميع نقاط الفحص الـ7 مكتملة — جاهز للتسليم!')}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
