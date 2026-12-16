import type { WitnessCode } from './competitionData';

export interface HeritageGlossaryTerm {
  termEn: string;
  termAr: string;
  defEn: string;
  defAr: string;
}

export interface LandmarkGlossaryPack {
  code: WitnessCode;
  virtualArchiveLabelEn: string;
  virtualArchiveLabelAr: string;
  virtualArchiveUrl: string;
  secondaryLinkLabelEn: string;
  secondaryLinkLabelAr: string;
  secondaryLinkUrl: string;
  parityNoteEn: string;
  parityNoteAr: string;
  terms: HeritageGlossaryTerm[];
}

/**
 * Bilingual Qatari Heritage Mini-Glossary & Digital Parity Research Starters
 * for Qatar National Library (QNL), National Museum of Qatar (NMoQ), and Qatar National Theatre (QNT).
 */
export const HERITAGE_GLOSSARY_BY_LANDMARK: Record<WitnessCode, LandmarkGlossaryPack> = {
  QNL: {
    code: 'QNL',
    virtualArchiveLabelEn: 'Qatar Digital Library (qdl.qa)',
    virtualArchiveLabelAr: 'مكتبة قطر الرقمية (qdl.qa)',
    virtualArchiveUrl: 'https://www.qdl.qa',
    secondaryLinkLabelEn: 'QNL Heritage Library Portal',
    secondaryLinkLabelAr: 'بوابة المكتبة التراثية في QNL',
    secondaryLinkUrl: 'https://www.qnl.qa/en/explore/heritage-library',
    parityNoteEn: 'Cannot visit in person? Cite manuscripts & historic Gulf maps from qdl.qa for full 25/25 Heritage Research credit.',
    parityNoteAr: 'لا يمكنك الزيارة حضورياً؟ وثّق المخطوطات وخرائط الخليج من qdl.qa للحصول على الدرجة الكاملة (25/25) في البحث التراثي.',
    terms: [
      {
        termEn: 'Ex Libris',
        termAr: 'ختم الملكية (إكس ليبريس)',
        defEn: 'An ornate bookplate or ownership stamp placed inside a book to identify its library or scholar.',
        defAr: 'ختم أو بطاقة ملكية فنية توضع داخل الكتاب لبيان المكتبة أو الباحث المالك له.',
      },
      {
        termEn: 'Makhtutat (Manuscripts)',
        termAr: 'المخطوطات',
        defEn: 'Handwritten historical books, astronomical treatises, and calligraphic folios preserved in QNL’s sunken vault.',
        defAr: 'الكتب التاريخية والرسائل العلمية المكتوبة بخط اليد والمحفوظة في قبو المكتبة التراثية.',
      },
      {
        termEn: 'Arabic OCR & Metadata',
        termAr: 'التعرف الضوئي والبيانات الوصفية',
        defEn: 'Computing technologies that convert scanned Arabic manuscripts into searchable, catalogued digital text.',
        defAr: 'تقنيات حوسبة تحوّل صور المخطوطات العربية إلى نصوص رقمية مفهرسة وقابلة للبحث.',
      },
      {
        termEn: 'Automated Sorter',
        termAr: 'نظام الفرز الآلي للكتب',
        defEn: 'QNL’s robotic RFID conveyor system that automatically sorts and routes returned books across floors.',
        defAr: 'نظام السيور الروبوتية بتقنية RFID الذي يفرز الكتب المعادة ويوزعها آلياً بين الطوابق.',
      },
    ],
  },
  NMoQ: {
    code: 'NMoQ',
    virtualArchiveLabelEn: 'NMoQ Online Collections',
    virtualArchiveLabelAr: 'مقتنيات متحف قطر الوطني الرقمية',
    virtualArchiveUrl: 'https://nmoq.org.qa/en/explore/',
    secondaryLinkLabelEn: 'Qatar Museums Digital Explorer',
    secondaryLinkLabelAr: 'مستكشف متاحف قطر الرقمي',
    secondaryLinkUrl: 'https://qm.org.qa/en/',
    parityNoteEn: 'Virtual researchers can explore gallery stories, artefacts, and Baraha architecture online on equal judging parity.',
    parityNoteAr: 'يمكن للباحثين افتراضياً استكشاف قاعات المتحف والمقتنيات وعمارة البراحة رقمياً بتكافؤ تام في التحكيم.',
    terms: [
      {
        termEn: 'Ghais (Pearl Diver)',
        termAr: 'الغيص (غواص اللؤلؤ)',
        defEn: 'A skilled Qatari diver who plunged to the seabed pearl banks (Heirat) during the traditional diving season.',
        defAr: 'الغواص القطري الماهر الذي يغوص إلى مغاصات اللؤلؤ (الهيرات) خلال موسم الغوص التقليدي.',
      },
      {
        termEn: 'Baraha',
        termAr: 'البراحة',
        defEn: 'The open-air central courtyard linking NMoQ’s interlocking desert rose galleries, echoing traditional Qatari gathering spaces.',
        defAr: 'الساحة المفتوحة المركزية التي تربط قاعات وردة الصحراء وتستحضر فضاء التجمع القطري الأصيل.',
      },
      {
        termEn: 'Fidjeri',
        termAr: 'فن الفجري',
        defEn: 'Soulful traditional maritime vocal music sung by pearl divers aboard wooden dhows to build rhythm and solidarity.',
        defAr: 'الغناء البحري التراثي الأصيل الذي يردّده البحارة والغواصون على ظهر المحامل لتوحيد الإيقاع وبث الحماس.',
      },
      {
        termEn: 'Al Sadu',
        termAr: 'حرفة السدو',
        defEn: 'Traditional Bedouin geometric hand-weaving recognised by UNESCO, crafted from camel and sheep wool.',
        defAr: 'حرفة النسيج البدوي التقليدي ذات النقوش الهندسية المدرجة على قائمة اليونسكو للتراث الثقافي.',
      },
    ],
  },
  QNT: {
    code: 'QNT',
    virtualArchiveLabelEn: 'Ministry of Culture Digital Portal',
    virtualArchiveLabelAr: 'البوابة الرقمية لوزارة الثقافة',
    virtualArchiveUrl: 'https://www.moc.gov.qa/en/',
    secondaryLinkLabelEn: 'Qatar National Theatre Cultural Archive',
    secondaryLinkLabelAr: 'الأرشيف الثقافي لمسرح قطر الوطني',
    secondaryLinkUrl: 'https://www.moc.gov.qa/ar/',
    parityNoteEn: 'Research Qatari theatre pioneers, stage architecture, and traditional costumes online via Ministry of Culture archives.',
    parityNoteAr: 'ابحث عن رواد المسرح القطري والعمارة المسرحية والأزياء التراثية عبر أرشيف وزارة الثقافة الرقمي.',
    terms: [
      {
        termEn: 'Bukhnoq',
        termAr: 'البخنق',
        defEn: 'A traditional embroidered silk headscarf worn by young Qatari girls, richly decorated with golden Zari thread.',
        defAr: 'غطاء رأس تقليدي للفتيات القطريات من الحرير المطرز بخيوط الزري الذهبية الفاخرة.',
      },
      {
        termEn: 'Playbill',
        termAr: 'برنامج العرض المسرحي (بلاي بيل)',
        defEn: 'An illustrated theatrical programme introducing the playwright, cast, synopsis, and stagecraft credits.',
        defAr: 'كتيّب وملصق مصوّر يعرّف بالمسرحية والمؤلف والممثلين وفريق الإخراج وتقنيات العرض.',
      },
      {
        termEn: 'Stage Cue',
        termAr: 'إشارة الإضاءة والصوت المسرحية',
        defEn: 'A timed technical signal coordinating spotlights, sound effects, and curtains during a live performance.',
        defAr: 'إشارة تقنية موقوتة تنسّق تشغيل الكشافات والمؤثرات الصوتية والستائر أثناء العرض الحي.',
      },
      {
        termEn: 'Al-Hakawati (Oral Storyteller)',
        termAr: 'الراوي (الحكواتي)',
        defEn: 'The traditional keeper of spoken folktales and proverbs that shaped modern Qatari drama.',
        defAr: 'حافظ الحكايات الشعبية والأمثال الشفهية التي شكّلت الجذور الأولى للمسرح القطري الحديث.',
      },
    ],
  },
};
