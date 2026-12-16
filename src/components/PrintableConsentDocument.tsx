import { NEWTON_SCHOOLS } from '../data/competitionData';
import { useLanguage } from '../i18n/translations';
import { OfficialDocumentShell } from './OfficialDocumentShell';
import type { MedicalDeclarationStatus } from '../types/portal';

export interface ConsentDocumentData {
  studentName: string;
  campusCode: string;
  yearGroup: string;
  witnessSerial?: string;
  eventTitle?: string;
  eventDate?: string;
  eventTimings?: string;
  eventVenue?: string;
  attendancePermission: boolean;
  mediaRelease: boolean;
  medicalStatus: MedicalDeclarationStatus | null;
  medicalDetails: string;
  transportationAck: boolean;
  parentName: string;
  signatureName: string;
  signedDate: string;
  status?: 'draft' | 'acknowledged' | 'teacher_verified';
  verifiedBy?: string;
  referenceId?: string;
}

interface PrintableConsentDocumentProps {
  data: ConsentDocumentData;
  blank?: boolean;
  compactPreview?: boolean;
}

export const DEFAULT_CEREMONY_EVENT = {
  titleEn: 'The 5th Annual Newton Group Computing Competition Ceremony',
  titleAr: 'الحفل الختامي للمسابقة السنوية الخامسة للحوسبة في مجموعة مدارس نيوتن',
  themeEn: 'The Witnesses: A Digital Journey Through Heritage',
  themeAr: 'الشهود: رحلة رقمية في رحاب التراث القطري',
  dateEn: 'Thursday, 29th April 2027',
  dateAr: 'الخميس، 29 أبريل 2027',
  venueEn: 'NIA-LUSAIL Auditorium (Newton International Academy Lusail)',
  venueAr: 'مسرح أكاديمية نيوتن العالمية (NIA-LUSAIL) — لوسيل',
  timingsEn: '09:00 AM – 11:00 AM',
  timingsAr: '09:00 صباحاً – 11:00 صباحاً',
};

function CheckboxGlyph({ checked, blank }: { checked: boolean; blank?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-center justify-center w-4 h-4 rounded-[3px] border shrink-0 mt-0.5 text-[11px] font-bold leading-none ${
        !blank && checked
          ? 'bg-[#0F1D3A] border-[#0F1D3A] text-[#EAD7A4]'
          : 'bg-white border-slate-500 text-transparent'
      }`}
    >
      ✓
    </span>
  );
}

/**
 * Official 5th Annual Ceremony Parental Consent Form — formatted in the unified
 * Newton Group House Style (OfficialDocumentShell: Deep Heritage Navy & Royal Gold).
 */
export function PrintableConsentDocument({
  data,
  blank = false,
  compactPreview = false,
}: PrintableConsentDocumentProps) {
  const { lang, t } = useLanguage();
  const campusObj = NEWTON_SCHOOLS.find((s) => s.code === data.campusCode);
  const campusDisplay = campusObj
    ? lang === 'ar'
      ? campusObj.nameAr
      : campusObj.name
    : data.campusCode;

  const eventTitle =
    data.eventTitle || t(DEFAULT_CEREMONY_EVENT.titleEn, DEFAULT_CEREMONY_EVENT.titleAr);
  const eventDate =
    data.eventDate || t(DEFAULT_CEREMONY_EVENT.dateEn, DEFAULT_CEREMONY_EVENT.dateAr);
  const eventVenue =
    data.eventVenue || t(DEFAULT_CEREMONY_EVENT.venueEn, DEFAULT_CEREMONY_EVENT.venueAr);
  const eventTimings =
    data.eventTimings || t(DEFAULT_CEREMONY_EVENT.timingsEn, DEFAULT_CEREMONY_EVENT.timingsAr);

  const showFilled = !blank;
  const docRef =
    showFilled && data.referenceId
      ? `NGCC-2027-CON-${data.referenceId.slice(0, 6).toUpperCase()}`
      : 'NGCC-2027-FRM-CONSENT';

  return (
    <OfficialDocumentShell
      title={t('Parental Consent & Medical Declaration Form', 'نموذج موافقة ولي الأمر والإقرار الطبي')}
      subtitle={eventTitle}
      categoryLabel={t('Official Ceremony Attendance Document', 'وثيقة رسمية لحضور الحفل الختامي')}
      documentCode={docRef}
      audienceLabel={t('Parents & Computing Teachers', 'أولياء الأمور ومعلمو الحوسبة')}
      verificationNote={
        showFilled && data.status === 'teacher_verified'
          ? t('Seat Confirmed · Verified', 'تم تأكيد المقعد · معتمد')
          : undefined
      }
      compact={compactPreview}
      metaStrip={[
        { label: t('Event Date', 'تاريخ الحفل'), value: eventDate },
        { label: t('Timings', 'التوقيت'), value: eventTimings, mono: true },
        { label: t('Venue', 'المكان'), value: eventVenue },
        {
          label: t('Theme', 'الشعار'),
          value: t('The Witnesses (5th Annual)', 'الشهود (النسخة الخامسة)'),
        },
      ]}
      footerNote={
        <div className="space-y-2">
          <p className="italic text-[11px] text-slate-700">
            {t(
              "Please return this completed and signed form to your child's computing teacher as a matter of urgency to confirm our final seat capacity. Thank you for your continued support.",
              'يرجى إعادة هذا النموذج بعد تعبئته وتوقيعه إلى معلم الحوسبة الخاص بابنكم في أقرب وقت ممكن لتأكيد السعة النهائية للمقاعد. شكراً لتعاونكم المستمر.',
            )}
          </p>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="text-[11px]">
              <p className="text-slate-600">{t('Warm regards,', 'مع أطيب التحيات،')}</p>
              <p className="font-bold text-[#0F1D3A] mt-0.5">
                {t(
                  'Mr. Mohammed Omar — Event Coordinator | Computing Department',
                  'أ. محمد عمر — منسق الفعالية | قسم الحوسبة',
                )}
              </p>
              <p className="text-slate-600">
                {t(
                  'Newton International School West Bay — Host School',
                  'مدرسة نيوتن الدولية — الخليج الغربي (المدرسة المستضيفة)',
                )}
              </p>
            </div>

            {showFilled && data.verifiedBy && (
              <div className="border border-emerald-700/40 bg-emerald-50/70 rounded px-3 py-1.5 text-end">
                <p className="text-[9.5px] font-semibold tracking-wider text-emerald-800">
                  {t('Faculty Seat Confirmation', 'تأكيد المقعد من المعلم')}
                </p>
                <p className="text-[11px] font-bold text-[#0F1D3A]">{data.verifiedBy}</p>
              </div>
            )}
          </div>
        </div>
      }
    >
      {/* Official Letter Greeting */}
      <section className="space-y-2 text-slate-800">
        <p className="font-semibold text-[#0F1D3A]">
          {t('Dear Parent/Guardian,', 'السيد/السيدة ولي الأمر الفاضل،')}
        </p>
        <p>
          {t(
            'Your child has been selected as a participant in The 5th Annual Newton Group Computing Competition Ceremony ("The Witnesses: A Digital Journey Through Heritage"). Out of the amazing submissions across our ten campuses, your child’s project demonstrated outstanding technical skill and creativity. We are incredibly proud of their milestone achievement and look forward to celebrating their success on this grand stage.',
            'يسعدنا إبلاغكم بترشيح ابنكم/ابنتكم للمشاركة في الحفل الختامي للمسابقة السنوية الخامسة للحوسبة في مجموعة مدارس نيوتن («الشهود: رحلة رقمية في رحاب التراث القطري»). ومن بين المشاركات المتميزة عبر فروع مدارس نيوتن العشرة، أظهر مشروع طالبكم مهارة تقنية وإبداعاً استثنائياً. إننا فخورون للغاية بهذا الإنجاز ونتطلع إلى الاحتفاء بنجاحه على هذا المسرح الكبير.',
          )}
        </p>
        <p className="font-medium text-[#0F1D3A]">
          {t(
            'Please read the details below and provide your consent.',
            'يرجى قراءة التفاصيل أدناه وتقديم موافقتكم الكريمة.',
          )}
        </p>
      </section>

      {/* Student Identification Lines */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 pb-3 border-b border-slate-200">
        <div className="sm:col-span-2 flex items-baseline gap-2">
          <span className="font-bold text-[#0F1D3A] whitespace-nowrap">
            {t("Student's Full Name:", 'الاسم الكامل للطالب:')}
          </span>
          <span className="flex-1 border-b border-slate-400 px-1 pb-0.5 font-medium text-[#0F1D3A] min-h-[1.25em]">
            {showFilled && data.studentName ? data.studentName : ''}
          </span>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="font-bold text-[#0F1D3A] whitespace-nowrap">
            {t('School Campus:', 'فرع المدرسة:')}
          </span>
          <span className="flex-1 border-b border-slate-400 px-1 pb-0.5 font-medium text-[#0F1D3A] min-h-[1.25em]">
            {showFilled && data.campusCode ? campusDisplay : ''}
          </span>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="font-bold text-[#0F1D3A] whitespace-nowrap">
            {t('Class / Year Group:', 'الصف / المرحلة:')}
          </span>
          <span className="flex-1 border-b border-slate-400 px-1 pb-0.5 font-medium text-[#0F1D3A] min-h-[1.25em]">
            {showFilled && data.yearGroup ? data.yearGroup : ''}
          </span>
        </div>
        {showFilled && data.witnessSerial && (
          <div className="sm:col-span-2 flex items-baseline gap-2">
            <span className="font-bold text-[#0F1D3A] whitespace-nowrap">
              {t('Witness ID Serial:', 'رقم بطاقة الشاهد:')}
            </span>
            <span className="font-mono text-xs font-semibold text-[#8C6508] border-b border-slate-300 px-1 pb-0.5 tabular-nums">
              {data.witnessSerial}
            </span>
          </div>
        )}
      </section>

      {/* Consent Items */}
      <section>
        <h3 className="font-serif font-bold text-[#0F1D3A] text-sm mb-2.5">
          {t('Consent Items (please tick):', 'بنود الموافقة (يرجى وضع علامة):')}
        </h3>

        <ul className="space-y-2.5">
          <li className="flex items-start gap-2.5">
            <CheckboxGlyph checked={data.attendancePermission} blank={blank} />
            <p className="flex-1">
              <strong className="text-[#0F1D3A]">
                {t('Attendance Permission:', 'إذن الحضور:')}{' '}
              </strong>
              {t(
                `I give permission for my child to attend The 5th Annual Newton Group Computing Competition Ceremony at the ${DEFAULT_CEREMONY_EVENT.venueEn} on ${eventDate}, from ${DEFAULT_CEREMONY_EVENT.timingsEn}.`,
                `أوافق على حضور ابني/ابنتي الحفل الختامي للمسابقة السنوية الخامسة للحوسبة في ${DEFAULT_CEREMONY_EVENT.venueAr} يوم ${eventDate} من الساعة ${DEFAULT_CEREMONY_EVENT.timingsAr}.`,
              )}
            </p>
          </li>

          <li className="flex items-start gap-2.5">
            <CheckboxGlyph checked={data.mediaRelease} blank={blank} />
            <p className="flex-1">
              <strong className="text-[#0F1D3A]">
                {t('Media & Photography Release:', 'إذن التصوير والنشر الإعلامي:')}{' '}
              </strong>
              {t(
                'I give permission for my child to be photographed and/or filmed during the event. I understand these high-quality images and project showcases may be used for educational and promotional purposes, including ClassDojo updates, official school social media platforms, and school publications.',
                'أوافق على تصوير ابني/ابنتي فوتوغرافياً أو بالفيديو خلال الفعالية، وأتفهم أن هذه الصور العالية الجودة وعروض المشاريع قد تُستخدم لأغراض تعليمية وترويجية، بما في ذلك تحديثات ClassDojo ومنصات التواصل الاجتماعي الرسمية للمدرسة ومطبوعاتها.',
              )}
            </p>
          </li>

          <li className="flex items-start gap-2.5">
            <CheckboxGlyph checked={data.medicalStatus === 'clear'} blank={blank} />
            <p className="flex-1">
              <strong className="text-[#0F1D3A]">
                {t('Medical Declaration (Clear):', 'الإقرار الطبي (سليم):')}{' '}
              </strong>
              {t(
                'I confirm that my child does not have any medical conditions or allergies that require special attention during the event.',
                'أؤكد أن ابني/ابنتي لا يعاني من أي حالات طبية أو حساسية تتطلب عناية خاصة أثناء الفعالية.',
              )}
            </p>
          </li>

          <li className="flex items-start gap-2.5">
            <CheckboxGlyph checked={data.medicalStatus === 'specified'} blank={blank} />
            <div className="flex-1">
              <p>
                <strong className="text-[#0F1D3A]">
                  {t(
                    'Medical Declaration (Condition Specified):',
                    'الإقرار الطبي (توجد حالة طبية محددة):',
                  )}{' '}
                </strong>
                {t(
                  'My child has the following medical conditions/allergies (please specify details and required emergency medication below):',
                  'يعاني ابني/ابنتي من الحالات الطبية أو الحساسية التالية (يرجى تحديد التفاصيل والأدوية الطارئة المطلوبة أدناه):',
                )}
              </p>
              <div className="mt-1.5 border-b border-dashed border-slate-500 min-h-[1.6em] px-1 py-0.5 text-[#0F1D3A] font-medium">
                {showFilled && data.medicalStatus === 'specified' && data.medicalDetails
                  ? data.medicalDetails
                  : ''}
              </div>
              {blank && <div className="mt-3 border-b border-dashed border-slate-400" />}
            </div>
          </li>

          <li className="flex items-start gap-2.5">
            <CheckboxGlyph checked={data.transportationAck} blank={blank} />
            <p className="flex-1">
              <strong className="text-[#0F1D3A]">
                {t('Transportation Acknowledgement:', 'إقرار المواصلات والإشراف:')}{' '}
              </strong>
              {t(
                "I understand that my child's home campus is responsible for coordinating and supervising the transportation to and from the NIA-LUSAIL event venue.",
                'أقر بأن الفرع المدرسي التابع له ابني/ابنتي مسؤول عن تنسيق والإشراف على المواصلات من وإلى مقر الفعالية في أكاديمية نيوتن العالمية — لوسيل.',
              )}
            </p>
          </li>
        </ul>
      </section>

      {/* Parent Signature & Date Block */}
      <section className="pt-3 border-t border-slate-300 space-y-3">
        <div className="flex items-baseline gap-2">
          <span className="font-bold text-[#0F1D3A] whitespace-nowrap">
            {t('Parent/Guardian Name:', 'اسم ولي الأمر:')}
          </span>
          <span className="flex-1 border-b border-slate-500 px-1 pb-0.5 font-medium text-[#0F1D3A] min-h-[1.25em]">
            {showFilled && data.parentName ? data.parentName : ''}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-baseline">
          <div className="sm:col-span-7 flex items-baseline gap-2">
            <span className="font-bold text-[#0F1D3A] whitespace-nowrap">
              {t('Signature:', 'التوقيع:')}
            </span>
            <span className="flex-1 border-b border-slate-500 px-2 pb-0.5 min-h-[1.4em] font-serif italic text-base text-[#0F1D3A]">
              {showFilled && data.signatureName ? data.signatureName : ''}
            </span>
          </div>
          <div className="sm:col-span-5 flex items-baseline gap-2">
            <span className="font-bold text-[#0F1D3A] whitespace-nowrap">
              {t('Date:', 'التاريخ:')}
            </span>
            <span className="flex-1 border-b border-slate-500 px-2 pb-0.5 font-mono text-xs text-[#0F1D3A] tabular-nums min-h-[1.25em]">
              {showFilled && data.signedDate ? data.signedDate : '____ / ____ / 2027'}
            </span>
          </div>
        </div>

        {showFilled && data.status === 'acknowledged' && (
          <p className="text-[10.5px] text-slate-600 bg-[#FAF6EC] border border-[#C99A2E]/40 rounded px-3 py-1.5">
            {t(
              'Digitally acknowledged via The Witnesses Competition Portal. Parents may also countersign above before handing this sheet to their child’s computing teacher.',
              'تم الإقرار رقمياً عبر بوابة مسابقة الشهود. يمكن لولي الأمر أيضاً التوقيع يدوياً أعلاه قبل تسليم النموذج لمعلم الحوسبة.',
            )}
          </p>
        )}
      </section>
    </OfficialDocumentShell>
  );
}
