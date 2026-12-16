import { Calendar, Clock, MapPin, Printer, ShieldCheck, Ticket } from 'lucide-react';
import { CATEGORIES, NEWTON_SCHOOLS, QUESTS } from '../data/competitionData';
import { LOGO_HORIZONTAL, NEWTON_GROUP_BLUE_LOGO, SCHOOL_LOGO_NIS } from '../lib/brandAssets';
import { useLanguage } from '../i18n/translations';
import type { StudentProfileRecord } from '../types/portal';

interface GalaPassCardProps {
  profile: StudentProfileRecord;
  ceremonyDate?: string;
  onPrint?: () => void;
}

/**
 * Generates a deterministic 7x7 architectural verification seal matrix from the student's serial.
 */
function buildVerificationGrid(seed: string): boolean[][] {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const size = 7;
  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c <= Math.floor(size / 2); c += 1) {
      const bitIndex = (r * 4 + c) % 31;
      const isCorner = (r < 2 && c < 2) || (r >= size - 2 && c < 2);
      const val = isCorner ? true : Boolean((hash >>> bitIndex) & 1);
      grid[r][c] = val;
      grid[r][size - 1 - c] = val;
    }
  }
  return grid;
}

export function GalaPassCard({
  profile,
  ceremonyDate = '29 April 2027 · 09:00–11:00 AM',
  onPrint,
}: GalaPassCardProps) {
  const { lang, t } = useLanguage();

  const school = NEWTON_SCHOOLS.find((s) => s.code === profile.campusCode);
  const category = CATEGORIES.find((c) => c.num === profile.categoryNum);
  const quest = QUESTS.find((q) => q.id === profile.questId);

  const admissionCode = `GALA-2027-${profile.campusCode}-${profile.witnessSerial.slice(-4).toUpperCase()}`;
  const matrix = buildVerificationGrid(`${profile.witnessSerial}:${profile.uid}`);

  const handlePrint = () => {
    if (onPrint) {
      onPrint();
    } else {
      window.print();
    }
  };

  return (
    <div className="bg-white border-2 border-[#C99A2E]/60 rounded-2xl overflow-hidden shadow-xs">
      {/* Top Ceremonial Header */}
      <div className="bg-[#0F1D3A] text-white px-6 py-5 border-b-2 border-[#C99A2E]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src={LOGO_HORIZONTAL}
              alt="The Witnesses"
              referrerPolicy="no-referrer"
              className="h-9 w-auto object-contain brightness-0 invert"
            />
          </div>
          <div className="text-end">
            <p className="text-[11px] font-semibold tracking-wider uppercase text-[#EAD7A4]">
              {t('Official Finalist & Guest Admission Pass', 'بطاقة دعوة رسمية للمتأهلين والضيوف')}
            </p>
            <p className="font-mono text-xs text-slate-200 mt-0.5">{admissionCode}</p>
          </div>
        </div>
      </div>

      {/* Main Pass Body */}
      <div className="p-6 sm:p-8 bg-gradient-to-b from-white to-[#FAF6EC]/50 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
        <div className="md:col-span-8 space-y-4">
          <div>
            <p className="text-xs font-semibold tracking-wider uppercase text-[#A87B0A]">
              {t('5th Annual Computing Competition · Grand Finale Gala', 'المسابقة السنوية الخامسة للحوسبة · الحفل الختامي الكبير')}
            </p>
            <h3 className="font-serif text-2xl sm:text-3xl font-bold text-[#0F1D3A] mt-1">
              {profile.pupilName}
            </h3>
            <p className="text-sm font-medium text-slate-700 mt-0.5">
              {school ? (lang === 'ar' ? school.nameAr : school.name) : profile.campusCode} · {profile.yearGroup} ({profile.keyStage})
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#C99A2E]/30 text-xs">
            <div className="flex items-start gap-2">
              <Calendar className="w-4 h-4 text-[#A87B0A] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-[#0F1D3A]">{t('Ceremony Date & Time', 'تاريخ ووقت الحفل')}</p>
                <p className="text-slate-600">{ceremonyDate}</p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <MapPin className="w-4 h-4 text-[#A87B0A] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-[#0F1D3A]">{t('Official Venue', 'مقر الحفل الرسمي')}</p>
                <p className="text-slate-600">
                  {t('Newton International Academy Lusail Auditorium', 'مسرح أكاديمية نيوتن العالمية — لوسيل')}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Ticket className="w-4 h-4 text-[#A87B0A] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-[#0F1D3A]">{t('Category & Quest', 'الفئة والمهمة')}</p>
                <p className="text-slate-600">
                  {category ? (lang === 'ar' ? category.labelAr : category.label) : `Cat ${profile.categoryNum}`} · {quest?.id ?? profile.questId}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Clock className="w-4 h-4 text-[#A87B0A] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-[#0F1D3A]">{t('Arrival & Dress Code', 'الوصول والزي الرسمي')}</p>
                <p className="text-slate-600">
                  {t('Doors open 08:30 AM · Full Newton Uniform + Witness ID', 'تفتح الأبواب 08:30 صباحاً · الزي المدرسي وبطاقة الشاهد')}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Verification Seal + Crests */}
        <div className="md:col-span-4 flex flex-col items-center justify-center text-center p-5 rounded-xl bg-white border border-[#C99A2E]/40 space-y-3">
          <svg
            viewBox="0 0 70 70"
            className="w-24 h-24 text-[#0F1D3A]"
            role="img"
            aria-label={t('Digital Gala Verification Seal', 'ختم التحقق الرقمي للحفل')}
          >
            <rect x="0" y="0" width="70" height="70" rx="6" fill="#FAF6EC" />
            {matrix.map((row, r) =>
              row.map((on, c) =>
                on ? (
                  <rect
                    key={`${r}-${c}`}
                    x={7 + c * 8}
                    y={7 + r * 8}
                    width="6.5"
                    height="6.5"
                    rx="1"
                    fill={(r === 3 && c === 3) ? '#B8860B' : '#0F1D3A'}
                  />
                ) : null,
              ),
            )}
          </svg>
          <div>
            <p className="font-mono text-xs font-bold text-[#0F1D3A]">{profile.witnessSerial}</p>
            <p className="text-[11px] text-emerald-700 font-semibold inline-flex items-center gap-1 mt-0.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{t('Admits Finalist + 2 Family Guests', 'دخول للمتأهل + ضيفين من الأسرة')}</span>
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 pt-2 border-t border-slate-100 w-full">
            <img
              src={NEWTON_GROUP_BLUE_LOGO}
              alt="The Newton Group of Schools"
              referrerPolicy="no-referrer"
              className="h-8 w-auto object-contain mix-blend-multiply"
            />
            <img
              src={SCHOOL_LOGO_NIS}
              alt="Newton International School West Bay"
              referrerPolicy="no-referrer"
              className="h-8 w-auto object-contain mix-blend-multiply"
            />
          </div>
        </div>
      </div>

      {/* Footer Print Bar */}
      <div className="no-print px-6 py-4 bg-[#F8FAFC] border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-600">
          {t(
            'Present this pass (printed or on mobile) at the Newton International Academy Lusail Auditorium welcome desk.',
            'يرجى إبراز هذه البطاقة (مطبوعة أو على الهاتف) عند مكتب الاستقبال في مسرح أكاديمية نيوتن العالمية — لوسيل.',
          )}
        </p>
        <button
          type="button"
          onClick={handlePrint}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] transition-colors cursor-pointer"
        >
          <Printer className="w-3.5 h-3.5 text-[#EAD7A4]" />
          <span>{t('Print Official Gala Pass', 'طباعة بطاقة دعوة الحفل')}</span>
        </button>
      </div>
    </div>
  );
}
