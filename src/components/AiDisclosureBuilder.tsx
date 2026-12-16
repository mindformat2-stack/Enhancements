import { useMemo, useState } from 'react';
import { CheckCircle2, Copy, ShieldCheck, Sparkles, X } from 'lucide-react';
import { QUESTS } from '../data/competitionData';
import { useLanguage } from '../i18n/translations';
import { useToast } from './Toast';
import { ModalPortal } from './ModalPortal';

interface AiDisclosureBuilderProps {
  questId?: string;
  onInsertIntoLogbook?: (statement: string) => void;
  compact?: boolean;
}

const TOOL_PRESETS = ['Gemini', 'ChatGPT', 'Microsoft Copilot', 'Grammarly', 'Canva Magic', 'Scratch Helper'];

const ASSISTANCE_PURPOSES = [
  {
    id: 'brainstorm',
    en: 'Brainstorming heritage research questions & outline ideas',
    ar: 'العصف الذهني وصياغة أسئلة البحث التراثي',
  },
  {
    id: 'debug',
    en: 'Explaining error messages & debugging code logic',
    ar: 'شرح رسائل الأخطاء وتصحيح المنطق البرمجي',
  },
  {
    id: 'proofread',
    en: 'Spelling, grammar, and bilingual clarity proofreading',
    ar: 'التدقيق الإملائي واللغوي ومراجعة الوضوح',
  },
  {
    id: 'concept',
    en: 'Learning a new computing or design concept',
    ar: 'فهم مفهوم حوسبي أو تصميمي جديد',
  },
] as const;

export function AiDisclosureBuilder({
  questId,
  onInsertIntoLogbook,
  compact = false,
}: AiDisclosureBuilderProps) {
  const { lang, t } = useLanguage();
  const { showToast } = useToast();

  const [mode, setMode] = useState<'original' | 'assisted'>('original');
  const [selectedTools, setSelectedTools] = useState<string[]>(['Gemini']);
  const [customTool, setCustomTool] = useState('');
  const [selectedPurposes, setSelectedPurposes] = useState<string[]>(['brainstorm']);
  const [statementLang, setStatementLang] = useState<'en' | 'ar' | 'both'>(lang === 'ar' ? 'ar' : 'en');
  const [copied, setCopied] = useState(false);

  const quest = useMemo(
    () => (questId ? QUESTS.find((q) => q.id === questId) : undefined),
    [questId],
  );

  const toggleTool = (tool: string) => {
    setSelectedTools((prev) =>
      prev.includes(tool) ? prev.filter((item) => item !== tool) : [...prev, tool],
    );
  };

  const togglePurpose = (id: string) => {
    setSelectedPurposes((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const generatedStatement = useMemo(() => {
    const todayEn = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const todayAr = new Date().toLocaleDateString('ar-QA', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
    const questTag = quest ? ` (${quest.id})` : '';

    const toolsList = [
      ...selectedTools,
      ...(customTool.trim() ? [customTool.trim()] : []),
    ];
    const toolsTextEn = toolsList.length > 0 ? toolsList.join(', ') : 'an AI learning assistant';
    const toolsTextAr = toolsList.length > 0 ? toolsList.join('، ') : 'أداة مساعدة بالذكاء الاصطناعي';

    const purposesEn = ASSISTANCE_PURPOSES.filter((p) => selectedPurposes.includes(p.id)).map((p) => p.en);
    const purposesAr = ASSISTANCE_PURPOSES.filter((p) => selectedPurposes.includes(p.id)).map((p) => p.ar);

    const enBlock =
      mode === 'original'
        ? `Responsible AI & Originality Declaration (${todayEn}): I confirm that this project${questTag} is 100% my own original student-led work. No generative AI tools were used during research, writing, design, or programming.`
        : `Responsible AI & Originality Declaration (${todayEn}): I led, built, and fully understand this project${questTag}. I responsibly consulted ${toolsTextEn} solely for: ${
            purposesEn.length > 0 ? purposesEn.join('; ') : 'learning and debugging support'
          }. All final creative decisions, heritage citations, and deliverables are my own authentic work.`;

    const arBlock =
      mode === 'original'
        ? `إقرار الأصالة والاستخدام المسؤول للذكاء الاصطناعي (${todayAr}): أقرّ بأن هذا المشروع${questTag} هو عملي الأصيل بقيادتي بنسبة 100%، ولم أستخدم أي أداة ذكاء اصطناعي توليدي أثناء البحث أو الكتابة أو التصميم أو البرمجة.`
        : `إقرار الأصالة والاستخدام المسؤول للذكاء الاصطناعي (${todayAr}): قدتُ وبنيتُ هذا المشروع${questTag} وأفهمه بالكامل، واستعنتُ بشكل مسؤول بـ (${toolsTextAr}) فقط لغرض: ${
            purposesAr.length > 0 ? purposesAr.join('؛ ') : 'التعلم وتصحيح الأخطاء'
          }. جميع القرارات الإبداعية والمصادر التراثية والمخرجات النهائية هي من عملي الأصيل.`;

    if (statementLang === 'both') return `${enBlock}\n\n${arBlock}`;
    return statementLang === 'ar' ? arBlock : enBlock;
  }, [mode, selectedTools, customTool, selectedPurposes, statementLang, quest]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(generatedStatement);
      setCopied(true);
      showToast(
        t('AI Disclosure Statement copied to clipboard.', 'تم نسخ إقرار شفافية الذكاء الاصطناعي.'),
        'success',
      );
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast(t('Unable to copy automatically.', 'تعذر النسخ التلقائي.'), 'info');
    }
  };

  return (
    <div
      className={`bg-[#FAF6EC]/70 border border-[#C99A2E]/45 rounded-xl ${
        compact ? 'p-4 space-y-3' : 'p-5 space-y-4'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-[#A87B0A] shrink-0 mt-0.5" />
          <div>
            <p className="text-xs font-bold text-[#0F1D3A]">
              {t('Responsible AI Disclosure Builder (15-Mark Logbook)', 'مولّد إقرار الاستخدام المسؤول للذكاء الاصطناعي')}
            </p>
            <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
              {t(
                'Generate a transparent originality statement for your Reflection Logbook — honest disclosure earns full Integrity marks.',
                'ولّد إقراراً شفافاً للأصالة لإدراجه في سجل التأمل — الإفصاح الصادق يمنحك الدرجة الكاملة لمعيار النزاهة.',
              )}
            </p>
          </div>
        </div>

        <div className="inline-flex items-center p-0.5 bg-white border border-slate-200 rounded-lg text-[11px] font-semibold">
          {(
            [
              { id: 'en', label: 'EN' },
              { id: 'ar', label: 'عربي' },
              { id: 'both', label: 'EN+AR' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setStatementLang(opt.id)}
              className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                statementLang === opt.id
                  ? 'bg-[#0F1D3A] text-white'
                  : 'text-slate-600 hover:text-[#0F1D3A]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Mode Switch */}
      <div className="grid grid-cols-2 gap-1.5 p-1 bg-white border border-slate-200 rounded-lg text-xs font-semibold">
        <button
          type="button"
          onClick={() => setMode('original')}
          className={`py-2 px-2.5 rounded-md transition-colors cursor-pointer ${
            mode === 'original' ? 'bg-[#0F1D3A] text-white' : 'text-slate-600 hover:text-[#0F1D3A]'
          }`}
        >
          {t('100% Original (No AI)', 'عمل أصيل 100% (بدون ذكاء اصطناعي)')}
        </button>
        <button
          type="button"
          onClick={() => setMode('assisted')}
          className={`py-2 px-2.5 rounded-md transition-colors cursor-pointer ${
            mode === 'assisted' ? 'bg-[#0F1D3A] text-white' : 'text-slate-600 hover:text-[#0F1D3A]'
          }`}
        >
          {t('Used AI Learning Assistant', 'استعنت بمساعد ذكاء اصطناعي')}
        </button>
      </div>

      {mode === 'assisted' && (
        <div className="space-y-3 bg-white border border-slate-200 rounded-lg p-3.5">
          <div>
            <p className="text-[11px] font-semibold text-[#0F1D3A] mb-1.5">
              {t('1. Select AI tools consulted:', '1. اختر أدوات الذكاء الاصطناعي المستخدمة:')}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {TOOL_PRESETS.map((tool) => {
                const active = selectedTools.includes(tool);
                return (
                  <button
                    key={tool}
                    type="button"
                    onClick={() => toggleTool(tool)}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#0F1D3A] text-white border-[#0F1D3A]'
                        : 'bg-[#F8FAFC] text-slate-700 border-slate-200 hover:border-[#C99A2E]'
                    }`}
                  >
                    {tool}
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              value={customTool}
              onChange={(e) => setCustomTool(e.target.value)}
              placeholder={t('Other tool name (optional)...', 'اسم أداة أخرى (اختياري)...')}
              className="mt-2 w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <p className="text-[11px] font-semibold text-[#0F1D3A] mb-1.5">
              {t('2. How did it assist your learning?', '2. كيف ساعدتك الأداة في التعلم؟')}
            </p>
            <div className="space-y-1.5">
              {ASSISTANCE_PURPOSES.map((p) => (
                <label
                  key={p.id}
                  className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={selectedPurposes.includes(p.id)}
                    onChange={() => togglePurpose(p.id)}
                    className="mt-0.5 accent-[#0F1D3A] cursor-pointer"
                  />
                  <span>{lang === 'ar' ? p.ar : p.en}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Preview Box */}
      <div
        dir={statementLang === 'ar' ? 'rtl' : 'ltr'}
        className="bg-white border border-slate-200 rounded-lg p-3.5 text-xs text-slate-800 leading-relaxed whitespace-pre-line"
      >
        {generatedStatement}
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center gap-2">
        {onInsertIntoLogbook && (
          <button
            type="button"
            onClick={() => {
              onInsertIntoLogbook(generatedStatement);
              showToast(
                t('AI Disclosure Statement inserted into your Logbook!', 'تم إدراج إقرار الشفافية في سجل التأمل بنجاح!'),
                'success',
              );
            }}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#EAD7A4]" />
            <span>{t('Insert into Logbook', 'إدراج في سجل التأمل')}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F1D3A] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
        >
          {copied ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          ) : (
            <Copy className="w-3.5 h-3.5 text-[#B8860B]" />
          )}
          <span>{copied ? t('Copied', 'تم النسخ') : t('Copy Statement', 'نسخ الإقرار')}</span>
        </button>
      </div>
    </div>
  );
}

interface AiDisclosureModalProps {
  open: boolean;
  onClose: () => void;
  questId?: string;
}

export function AiDisclosureModal({ open, onClose, questId }: AiDisclosureModalProps) {
  const { t } = useLanguage();
  if (!open) return null;

  return (
    <ModalPortal onClose={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('Responsible AI Disclosure Builder', 'مولّد إقرار الذكاء الاصطناعي')}
        className="fixed inset-0 bg-[#091326]/65 backdrop-blur-xs flex items-center justify-center p-4"
        onClick={onClose}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
        >
          <div className="bg-[#0F1D3A] text-white px-6 py-4 flex items-center justify-between gap-4 shrink-0">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#EAD7A4]">
                {t('Academic Integrity · 15-Mark Logbook', 'النزاهة الأكاديمية · سجل التأمل (15 درجة)')}
              </p>
              <h2 className="font-serif text-xl font-bold mt-0.5">
                {t('Responsible AI Disclosure Builder', 'مولّد إقرار الاستخدام المسؤول للذكاء الاصطناعي')}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('Close AI disclosure builder', 'إغلاق')}
              className="text-slate-300 hover:text-white p-1.5 rounded-lg hover:bg-white/10 cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="p-6 overflow-y-auto flex-1">
            <AiDisclosureBuilder questId={questId} />
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
