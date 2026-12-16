/**
 * Client-side RFC 5545 (.ics) Calendar Generator for Apple Calendar, Outlook, and Google Calendar.
 * Includes all 3 official 2027 competition milestones in Asia/Qatar (GMT+3) with 1-day reminders.
 */

interface IcsMilestone {
  uid: string;
  summaryEn: string;
  summaryAr: string;
  descriptionEn: string;
  descriptionAr: string;
  locationEn: string;
  locationAr: string;
  /** UTC format YYYYMMDDTHHMMSSZ */
  dtStartUtc: string;
  dtEndUtc: string;
}

export const OFFICIAL_2027_ICS_MILESTONES: IcsMilestone[] = [
  {
    uid: 'ngcc-2027-launch@witnesses.newtonschools.sch.qa',
    summaryEn: 'The Witnesses — Official Competition Launch (5th Annual)',
    summaryAr: 'مسابقة الشهود — الإطلاق الرسمي للمسابقة السنوية الخامسة',
    descriptionEn:
      'Group-wide launch across all 10 Newton Group campuses (Years 1–11). Explore 54 heritage quests across QNL, NMoQ, and QNT and apply for your official Witness ID lanyard.',
    descriptionAr:
      'الإطلاق الرسمي عبر جميع فروع مدارس نيوتن العشرة (الصفوف 1–11). استكشف المهمات الـ54 وتقدم للحصول على بطاقة الشاهد الرسمية.',
    locationEn: 'All 10 Newton Group Schools, Doha, Qatar',
    locationAr: 'جميع فروع مجموعة مدارس نيوتن العشرة، الدوحة، قطر',
    // 12 Jan 2027 08:00–09:00 GMT+3 -> 05:00–06:00 UTC
    dtStartUtc: '20270112T050000Z',
    dtEndUtc: '20270112T060000Z',
  },
  {
    uid: 'ngcc-2027-deadline@witnesses.newtonschools.sch.qa',
    summaryEn: 'The Witnesses — Final Project Submission Freeze (23:59 GMT+3)',
    summaryAr: 'مسابقة الشهود — الموعد النهائي لتسليم المشاريع (23:59 بتوقيت الدوحة)',
    descriptionEn:
      'Hard submission freeze at 23:59 Doha time (GMT+3). Upload your finished project, 2–3 min walkthrough video (Programming Cats 5/7/9), and 15-mark Reflection Logbook via the Student Hub.',
    descriptionAr:
      'إغلاق باب التسليم نهائياً الساعة 23:59 بتوقيت الدوحة. ارفع مشروعك النهائي وفيديو الشرح (للبرمجة) وسجل التأمل (15 درجة) عبر بوابة الطالب.',
    locationEn: 'The Witnesses Competition Portal (Online · Doha GMT+3)',
    locationAr: 'بوابة مسابقة الشهود الإلكترونية (توقيت الدوحة GMT+3)',
    // 8 Apr 2027 22:59–23:59 GMT+3 -> 19:59–20:59 UTC
    dtStartUtc: '20270408T195900Z',
    dtEndUtc: '20270408T205900Z',
  },
  {
    uid: 'ngcc-2027-gala@witnesses.newtonschools.sch.qa',
    summaryEn: 'The Witnesses — Grand Finale & Awards Gala (NIA Lusail)',
    summaryAr: 'مسابقة الشهود — الحفل الختامي وتوزيع الجوائز (أكاديمية نيوتن لوسيل)',
    descriptionEn:
      'Grand Finale Showcase & Awards Ceremony (08:30 check-in, 09:00–11:00 AM programme). Celebrating finalists across Categories 1–9 with 27 Fnac Qatar gift vouchers (QAR 10,800 purse) and engraved crystal shields.',
    descriptionAr:
      'الحفل الختامي وتوزيع الجوائز (الاستقبال 08:30، البرنامج 09:00–11:00 صباحاً). تكريم الفائزين في الفئات 1–9 بـ27 قسيمة فناك قطر والدروع الكريستالية.',
    locationEn: 'Newton International Academy Lusail Auditorium, Lusail, Doha, Qatar',
    locationAr: 'مسرح أكاديمية نيوتن العالمية — لوسيل، الدوحة، قطر',
    // 29 Apr 2027 08:30–11:00 GMT+3 -> 05:30–08:00 UTC
    dtStartUtc: '20270429T053000Z',
    dtEndUtc: '20270429T080000Z',
  },
];

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function buildCompetitionIcsContent(lang: 'en' | 'ar'): string {
  const nowUtc = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Newton Group//The Witnesses 5th Annual Computing Competition//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(
      lang === 'ar'
        ? 'مسابقة الشهود — المواعيد الرسمية 2027'
        : 'The Witnesses — 2027 Competition Dates',
    )}`,
    'X-WR-TIMEZONE:Asia/Qatar',
  ];

  for (const ev of OFFICIAL_2027_ICS_MILESTONES) {
    const summary = lang === 'ar' ? ev.summaryAr : ev.summaryEn;
    const desc = lang === 'ar' ? ev.descriptionAr : ev.descriptionEn;
    const loc = lang === 'ar' ? ev.locationAr : ev.locationEn;

    lines.push(
      'BEGIN:VEVENT',
      `UID:${ev.uid}`,
      `DTSTAMP:${nowUtc}`,
      `DTSTART:${ev.dtStartUtc}`,
      `DTEND:${ev.dtEndUtc}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(desc)}`,
      `LOCATION:${escapeIcsText(loc)}`,
      'STATUS:CONFIRMED',
      'BEGIN:VALARM',
      'TRIGGER:-P1D',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(
        lang === 'ar' ? `تذكير قبل يوم واحد: ${summary}` : `1-Day Reminder: ${summary}`,
      )}`,
      'END:VALARM',
      'END:VEVENT',
    );
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function downloadCompetitionIcs(lang: 'en' | 'ar'): void {
  const content = buildCompetitionIcsContent(lang);
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'The_Witnesses_2027_Official_Dates.ics';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
