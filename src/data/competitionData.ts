export type KeyStage = 'KS1' | 'KS2' | 'KS3' | 'KS4';
export type WitnessCode = 'QNL' | 'NMoQ' | 'QNT';
export type CategoryName = 'Graphic Design' | 'Presentation' | 'Programming';

export interface NewtonSchool {
  code: string;
  name: string;
  nameAr: string;
  role?: 'lead' | 'gala' | 'campus';
}

export interface LandmarkInfo {
  code: WitnessCode;
  name: string;
  nameAr: string;
  subtitle: string;
  subtitleAr: string;
  architect: string;
  architectAr: string;
  description: string;
  descriptionAr: string;
  image: string;
  focusThemes: string[];
  focusThemesAr: string[];
}

export interface CategoryInfo {
  num: number;
  ks: KeyStage;
  years: string;
  name: CategoryName;
  nameAr: string;
  label: string;
  labelAr: string;
  fnVal: string;
}

export interface QuestItem {
  id: string;
  ks: KeyStage;
  years: string;
  catNum: number;
  catName: CategoryName;
  witness: WitnessCode;
  code: string;
  title: string;
  brief: string;
}

export interface PhaseItem {
  num: number;
  name: string;
  nameAr: string;
  date: string;
  dateAr?: string;
  status: 'completed' | 'in-progress' | 'upcoming';
  desc: string;
  descAr: string;
}

export interface ResourceItem {
  id: string;
  audience: 'STUDENT' | 'PARENT' | 'TEACHER';
  title: string;
  titleAr: string;
  desc: string;
  descAr: string;
  format: string;
  driveUrl: string;
  restricted: boolean;
}

export interface FaqItem {
  id: number;
  q: string;
  qAr: string;
  a: string;
  aAr: string;
}

export interface HostTaskDefault {
  id: string;
  campusCode: 'NISWB' | 'NIAL';
  code: string;
  text: string;
  textAr: string;
  done: boolean;
}

export interface ConsentClause {
  id: string;
  title: string;
  titleAr: string;
  body: string;
  bodyAr: string;
}

export const HERO_IMAGE_PATH = '/src/assets/images/hero_doha_heritage_1796704562771.jpg';

export const NEWTON_SCHOOLS: NewtonSchool[] = [
  { code: 'NISWB', name: 'Newton International School West Bay', nameAr: 'مدرسة نيوتن العالمية — الخليج الغربي', role: 'lead' },
  { code: 'NIAB', name: 'Newton International Academy Barwa City', nameAr: 'أكاديمية نيوتن العالمية — مدينة بروة', role: 'campus' },
  { code: 'NISL', name: 'Newton International School Lagoon', nameAr: 'مدرسة نيوتن العالمية — لاجون', role: 'campus' },
  { code: 'NISD', name: 'Newton International School D-Ring', nameAr: 'مدرسة نيوتن العالمية — الدائري الرابع', role: 'campus' },
  { code: 'NIASM', name: 'Newton International Academy Smash', nameAr: 'أكاديمية نيوتن العالمية — سماش', role: 'campus' },
  { code: 'NBAB', name: 'Newton British Academy Barwa City', nameAr: 'الأكاديمية البريطانية نيوتن — مدينة بروة', role: 'campus' },
  { code: 'NBSAB', name: 'Newton British School Al Waab', nameAr: 'مدرسة نيوتن البريطانية — الوعب', role: 'campus' },
  { code: 'NBAD', name: 'Newton British Academy Al Dafna', nameAr: 'الأكاديمية البريطانية نيوتن — الدفنة', role: 'campus' },
  { code: 'NBSM', name: 'Newton British School Muraikh', nameAr: 'مدرسة نيوتن البريطانية — مريخ', role: 'campus' },
  { code: 'NIAL', name: 'Newton International Academy Lusail', nameAr: 'أكاديمية نيوتن العالمية — لوسيل', role: 'gala' },
];

export const LANDMARKS: LandmarkInfo[] = [
  {
    code: 'QNL',
    name: 'Qatar National Library',
    nameAr: 'مكتبة قطر الوطنية',
    subtitle: 'Education City · Knowledge & Manuscripts',
    subtitleAr: 'المدينة التعليمية · المعرفة والمخطوطات',
    architect: 'Rem Koolhaas (OMA)',
    architectAr: 'ريم كولهاس (OMA)',
    description:
      'A soaring terraced sanctuary preserving centuries of Arab and Islamic manuscripts alongside automated robotic book-handling systems and the Qatar Digital Library.',
    descriptionAr:
      'صرح معرفي معماري يحفظ قروناً من المخطوطات العربية والإسلامية إلى جانب أنظمة فرز الكتب الروبوتية ومكتبة قطر الرقمية.',
    image: '/src/assets/images/landmark_qnl_1796704569626.jpg',
    focusThemes: ['Manuscript Conservation', 'Qatar Digital Library', 'Automated Archives'],
    focusThemesAr: ['ترميم المخطوطات', 'مكتبة قطر الرقمية', 'الأرشفة الذكية'],
  },
  {
    code: 'NMoQ',
    name: 'National Museum of Qatar',
    nameAr: 'متحف قطر الوطني',
    subtitle: 'Corniche · Desert Rose & Living History',
    subtitleAr: 'الكورنيش · وردة الصحراء والتاريخ الحي',
    architect: 'Jean Nouvel',
    architectAr: 'جان نوفيل',
    description:
      'Interlocking crystal discs inspired by the desert rose crystal, tracing Qatar’s geology, pearling heritage, Bedouin craftsmanship, and modern transformation.',
    descriptionAr:
      'أقراص متشابكة مستوحاة من بلورة وردة الصحراء تروي تاريخ قطر الجيولوجي وتراث الغوص على اللؤلؤ والحرف البدوية ونهضتها المعاصرة.',
    image: '/src/assets/images/landmark_nmoq_1796704563607.jpg',
    focusThemes: ['Pearling & Dhow Craft', 'Desert Ecology', 'Oral Heritage Archives'],
    focusThemesAr: ['الغوص والمحامل التقليدية', 'البيئة الصحراوية', 'أرشيف التاريخ الشفهي'],
  },
  {
    code: 'QNT',
    name: 'Qatar National Theatre',
    nameAr: 'مسرح قطر الوطني',
    subtitle: 'Al Rumaila · Dramatic Arts & Storytelling',
    subtitleAr: 'الرميلة · الفنون المسرحية والحكاية القطرية',
    architect: 'Qatar Cultural Heritage Landmark (1982)',
    architectAr: 'معلم ثقافي قطري بارز (1982)',
    description:
      'The historic cradle of Qatari drama and oral storytelling, showcasing arched colonnades, theatrical stagecraft, lighting design, and community performance.',
    descriptionAr:
      'المهد التاريخي للمسرح القطري والحكاية الشفهية بأروقته المقوسة وفنون الإضاءة والصوت والإخراج المسرحي.',
    image: '/assets/aistudio/QNT_071ac224.jpg',
    focusThemes: ['Qatari Playwriting', 'Stagecraft & Cue Control', 'Traditional Costumes'],
    focusThemesAr: ['التأليف المسرحي القطري', 'تقنيات المسرح والإضاءة', 'الأزياء التراثية'],
  },
];

export const CATEGORIES: CategoryInfo[] = [
  { num: 1, ks: 'KS1', years: 'Y1–2', name: 'Graphic Design', nameAr: 'التصميم الجرافيكي', label: 'Cat 1 · KS1 Graphic Design', labelAr: 'الفئة 1 · المرحلة 1 التصميم الجرافيكي', fnVal: 'GraphicDesign' },
  { num: 2, ks: 'KS1', years: 'Y1–2', name: 'Presentation', nameAr: 'العروض التقديمية', label: 'Cat 2 · KS1 Presentation', labelAr: 'الفئة 2 · المرحلة 1 العروض التقديمية', fnVal: 'Presentation' },
  { num: 3, ks: 'KS2', years: 'Y3–6', name: 'Graphic Design', nameAr: 'التصميم الجرافيكي', label: 'Cat 3 · KS2 Graphic Design', labelAr: 'الفئة 3 · المرحلة 2 التصميم الجرافيكي', fnVal: 'GraphicDesign' },
  { num: 4, ks: 'KS2', years: 'Y3–6', name: 'Presentation', nameAr: 'العروض التقديمية', label: 'Cat 4 · KS2 Presentation', labelAr: 'الفئة 4 · المرحلة 2 العروض التقديمية', fnVal: 'Presentation' },
  { num: 5, ks: 'KS2', years: 'Y3–6', name: 'Programming', nameAr: 'البرمجة', label: 'Cat 5 · KS2 Programming', labelAr: 'الفئة 5 · المرحلة 2 البرمجة', fnVal: 'Programming' },
  { num: 6, ks: 'KS3', years: 'Y7–9', name: 'Presentation', nameAr: 'العروض التقديمية', label: 'Cat 6 · KS3 Presentation', labelAr: 'الفئة 6 · المرحلة 3 العروض التقديمية', fnVal: 'Presentation' },
  { num: 7, ks: 'KS3', years: 'Y7–9', name: 'Programming', nameAr: 'البرمجة', label: 'Cat 7 · KS3 Programming', labelAr: 'الفئة 7 · المرحلة 3 البرمجة', fnVal: 'Programming' },
  { num: 8, ks: 'KS4', years: 'Y10–11', name: 'Presentation', nameAr: 'العروض التقديمية', label: 'Cat 8 · KS4 Presentation', labelAr: 'الفئة 8 · المرحلة 4 العروض التقديمية', fnVal: 'Presentation' },
  { num: 9, ks: 'KS4', years: 'Y10–11', name: 'Programming', nameAr: 'البرمجة', label: 'Cat 9 · KS4 Programming', labelAr: 'الفئة 9 · المرحلة 4 البرمجة', fnVal: 'Programming' },
];

export const QUESTS: QuestItem[] = [
  // Category 1: KS1 Graphic Design
  { id: 'C1-QNL1', ks: 'KS1', years: 'Y1–2', catNum: 1, catName: 'Graphic Design', witness: 'QNL', code: 'QNL1', title: "The Scholar's Stamp", brief: "Design an official digital ownership seal (ex libris stamp) for Qatar National Library's Children's Library." },
  { id: 'C1-QNL2', ks: 'KS1', years: 'Y1–2', catNum: 1, catName: 'Graphic Design', witness: 'QNL', code: 'QNL2', title: 'The Golden Cover', brief: 'Create an illustrated digital book cover for a classic Qatari folktale housed in QNL.' },
  { id: 'C1-NMoQ1', ks: 'KS1', years: 'Y1–2', catNum: 1, catName: 'Graphic Design', witness: 'NMoQ', code: 'NMoQ1', title: 'The Ancestral Ticket', brief: 'Design a commemorative illustrated entry pass for families visiting the National Museum of Qatar.' },
  { id: 'C1-NMoQ2', ks: 'KS1', years: 'Y1–2', catNum: 1, catName: 'Graphic Design', witness: 'NMoQ', code: 'NMoQ2', title: 'The Desert Rose Badge', brief: "Create a digital explorer's badge inspired by the interlocking discs of the Qatari desert rose crystal." },
  { id: 'C1-QNT1', ks: 'KS1', years: 'Y1–2', catNum: 1, catName: 'Graphic Design', witness: 'QNT', code: 'QNT1', title: "The Storyteller's Mask", brief: 'Illustrate an expressive ceremonial theatre mask celebrating traditional Qatari oral storytelling at QNT.' },
  { id: 'C1-QNT2', ks: 'KS1', years: 'Y1–2', catNum: 1, catName: 'Graphic Design', witness: 'QNT', code: 'QNT2', title: 'The Stage Banner', brief: 'Design a welcoming digital festival banner for the grand foyer of Qatar National Theatre.' },

  // Category 2: KS1 Presentation
  { id: 'C2-QNL1', ks: 'KS1', years: 'Y1–2', catNum: 2, catName: 'Presentation', witness: 'QNL', code: 'QNL1', title: 'Where Books Live', brief: 'Build a 4–6 slide multimedia story introducing young readers to how books are cared for inside QNL.' },
  { id: 'C2-QNL2', ks: 'KS1', years: 'Y1–2', catNum: 2, catName: 'Presentation', witness: 'QNL', code: 'QNL2', title: 'My Favourite Tale', brief: 'Produce an interactive digital retelling of a traditional story discovered at QNL with voiceover.' },
  { id: 'C2-NMoQ1', ks: 'KS1', years: 'Y1–2', catNum: 2, catName: 'Presentation', witness: 'NMoQ', code: 'NMoQ1', title: "The Pearl Diver's Treasure", brief: 'Create a multimedia journey following a traditional Qatari pearl diver (Ghais) aboard a wooden dhow.' },
  { id: 'C2-NMoQ2', ks: 'KS1', years: 'Y1–2', catNum: 2, catName: 'Presentation', witness: 'NMoQ', code: 'NMoQ2', title: 'Animals of the Past', brief: "Construct a wildlife showcase featuring native fauna of Qatar's desert and sea observed at NMoQ." },
  { id: 'C2-QNT1', ks: 'KS1', years: 'Y1–2', catNum: 2, catName: 'Presentation', witness: 'QNT', code: 'QNT1', title: 'The Red Curtain', brief: 'Develop a behind-the-curtain presentation explaining actors, lights, sound, and audience etiquette at QNT.' },
  { id: 'C2-QNT2', ks: 'KS1', years: 'Y1–2', catNum: 2, catName: 'Presentation', witness: 'QNT', code: 'QNT2', title: "The Actors' Wardrobe", brief: 'Create a narrated presentation exploring traditional Qatari garments and theatrical costumes (Thobe, Bisht, Bukhnoq).' },

  // Category 3: KS2 Graphic Design
  { id: 'C3-QNL1', ks: 'KS2', years: 'Y3–6', catNum: 3, catName: 'Graphic Design', witness: 'QNL', code: 'QNL1', title: 'The Manuscript Restorer', brief: 'Produce a digital infographic poster illustrating how conservation scientists at QNL restore fragile Arabic manuscripts.' },
  { id: 'C3-QNL2', ks: 'KS2', years: 'Y3–6', catNum: 3, catName: 'Graphic Design', witness: 'QNL', code: 'QNL2', title: 'The Library Navigator', brief: "Design a colour-coded visual wayfinding map of Qatar National Library's Heritage and Children's zones." },
  { id: 'C3-NMoQ1', ks: 'KS2', years: 'Y3–6', catNum: 3, catName: 'Graphic Design', witness: 'NMoQ', code: 'NMoQ1', title: 'The Artefact Exhibition', brief: "Create a museum-grade exhibition poster showcasing three interconnected artefacts from NMoQ's galleries." },
  { id: 'C3-NMoQ2', ks: 'KS2', years: 'Y3–6', catNum: 3, catName: 'Graphic Design', witness: 'NMoQ', code: 'NMoQ2', title: "The Curator's ID", brief: 'Design a complete visual identity credential and field pass kit for an NMoQ Junior Curator.' },
  { id: 'C3-QNT1', ks: 'KS2', years: 'Y3–6', catNum: 3, catName: 'Graphic Design', witness: 'QNT', code: 'QNT1', title: 'The Stagecraft Blueprint', brief: 'Construct a labelled architectural and technical stage diagram for a heritage production at QNT.' },
  { id: 'C3-QNT2', ks: 'KS2', years: 'Y3–6', catNum: 3, catName: 'Graphic Design', witness: 'QNT', code: 'QNT2', title: 'The Playbill', brief: 'Design a multi-panel theatrical programme and poster (Playbill) for a historical Qatari drama.' },

  // Category 4: KS2 Presentation
  { id: 'C4-QNL1', ks: 'KS2', years: 'Y3–6', catNum: 4, catName: 'Presentation', witness: 'QNL', code: 'QNL1', title: 'Library of Tomorrow', brief: 'Build an interactive, hyperlinked presentation exploring how QNL blends ancient books with automated robotics.' },
  { id: 'C4-QNL2', ks: 'KS2', years: 'Y3–6', catNum: 4, catName: 'Presentation', witness: 'QNL', code: 'QNL2', title: 'The Preservation Process', brief: 'Create a documentary-style presentation chronicling the lifecycle of a historical document at QNL.' },
  { id: 'C4-NMoQ1', ks: 'KS2', years: 'Y3–6', catNum: 4, catName: 'Presentation', witness: 'NMoQ', code: 'NMoQ1', title: 'Echoes of the Desert', brief: "Develop a non-linear virtual tour of NMoQ's desert life galleries exploring Bedouin weaving and falconry." },
  { id: 'C4-NMoQ2', ks: 'KS2', years: 'Y3–6', catNum: 4, catName: 'Presentation', witness: 'NMoQ', code: 'NMoQ2', title: 'The Dhow Journey', brief: 'Produce an animated and narrated chronicle of a historic Qatari trading and pearling dhow voyage.' },
  { id: 'C4-QNT1', ks: 'KS2', years: 'Y3–6', catNum: 4, catName: 'Presentation', witness: 'QNT', code: 'QNT1', title: 'Behind the Scenes', brief: 'Construct an interactive backstage guide showing how directors, lighting, and sound engineers coordinate a live show.' },
  { id: 'C4-QNT2', ks: 'KS2', years: 'Y3–6', catNum: 4, catName: 'Presentation', witness: 'QNT', code: 'QNT2', title: 'A Night at the Theatre', brief: "Create an immersive multimedia showcase capturing QNT's cultural role with oral folklore recordings." },

  // Category 5: KS2 Programming
  { id: 'C5-QNL1', ks: 'KS2', years: 'Y3–6', catNum: 5, catName: 'Programming', witness: 'QNL', code: 'QNL1', title: "The Archivist's Algorithm", brief: 'Program a block-based sorting simulation helping a QNL archivist categorise manuscripts using conditionals and lists.' },
  { id: 'C5-QNL2', ks: 'KS2', years: 'Y3–6', catNum: 5, catName: 'Programming', witness: 'QNL', code: 'QNL2', title: 'The Book Fetcher', brief: "Develop a block-based robotic conveyor game modelling QNL's automated book-handling system." },
  { id: 'C5-NMoQ1', ks: 'KS2', years: 'Y3–6', catNum: 5, catName: 'Programming', witness: 'NMoQ', code: 'NMoQ1', title: "The Dhow's Voyage", brief: 'Code a maritime navigation simulation steering a traditional dhow from Doha to historic pearl banks.' },
  { id: 'C5-NMoQ2', ks: 'KS2', years: 'Y3–6', catNum: 5, catName: 'Programming', witness: 'NMoQ', code: 'NMoQ2', title: 'The Artefact Puzzle', brief: 'Program a multi-stage archaeological restoration game reassembling fragmented NMoQ pottery and astrolabes.' },
  { id: 'C5-QNT1', ks: 'KS2', years: 'Y3–6', catNum: 5, catName: 'Programming', witness: 'QNT', code: 'QNT1', title: "The Director's Cue", brief: 'Create a programmable theatrical stage simulator triggering synchronised spotlights, curtains, and audio cues.' },
  { id: 'C5-QNT2', ks: 'KS2', years: 'Y3–6', catNum: 5, catName: 'Programming', witness: 'QNT', code: 'QNT2', title: "The Actor's Mark", brief: 'Build an interactive storytelling app where QNT characters perform a moral tale with branching audience choices.' },

  // Category 6: KS3 Presentation
  { id: 'C6-QNL1', ks: 'KS3', years: 'Y7–9', catNum: 6, catName: 'Presentation', witness: 'QNL', code: 'QNL1', title: 'The Knowledge Hub', brief: 'Deliver an analytical research presentation evaluating how QNL functions as an educational ecosystem.' },
  { id: 'C6-QNL2', ks: 'KS3', years: 'Y7–9', catNum: 6, catName: 'Presentation', witness: 'QNL', code: 'QNL2', title: 'The Qatar Digital Library', brief: 'Conduct a technical analysis of the QDL bilingual archive, metadata taxonomy, and Arabic OCR.' },
  { id: 'C6-NMoQ1', ks: 'KS3', years: 'Y7–9', catNum: 6, catName: 'Presentation', witness: 'NMoQ', code: 'NMoQ1', title: 'The Visitor Journey', brief: "Analyse the physical and digital UX across NMoQ's gallery loop and propose wireframed kiosk improvements." },
  { id: 'C6-NMoQ2', ks: 'KS3', years: 'Y7–9', catNum: 6, catName: 'Presentation', witness: 'NMoQ', code: 'NMoQ2', title: 'Voices of Heritage', brief: "Produce an analytical study of NMoQ's oral history archives preserving Qatari dialects and Fidjeri songs." },
  { id: 'C6-QNT1', ks: 'KS3', years: 'Y7–9', catNum: 6, catName: 'Presentation', witness: 'QNT', code: 'QNT1', title: 'Cradle of National Drama', brief: "Present a longitudinal analysis of QNT's role in nurturing Qatari playwrights with timeline visualisations." },
  { id: 'C6-QNT2', ks: 'KS3', years: 'Y7–9', catNum: 6, catName: 'Presentation', witness: 'QNT', code: 'QNT2', title: 'Community on Stage', brief: 'Evaluate how QNT engages youth in Doha and pitch UI mockups for a youth theatre digital platform.' },

  // Category 7: KS3 Programming
  { id: 'C7-QNL1', ks: 'KS3', years: 'Y7–9', catNum: 7, catName: 'Programming', witness: 'QNL', code: 'QNL1', title: 'The QNL Book Finder', brief: 'Develop a functional search app filtering a curated dataset of QNL heritage books by period and language.' },
  { id: 'C7-QNL2', ks: 'KS3', years: 'Y7–9', catNum: 7, catName: 'Programming', witness: 'QNL', code: 'QNL2', title: 'The Heritage Reading Pass', brief: 'Build an interactive digital reading log and gamified heritage passport app with form validation.' },
  { id: 'C7-NMoQ1', ks: 'KS3', years: 'Y7–9', catNum: 7, catName: 'Programming', witness: 'NMoQ', code: 'NMoQ1', title: 'The NMoQ Gallery Guide', brief: 'Code a responsive web or kiosk guide for NMoQ featuring floor-plan filtering and accessibility toggles.' },
  { id: 'C7-NMoQ2', ks: 'KS3', years: 'Y7–9', catNum: 7, catName: 'Programming', witness: 'NMoQ', code: 'NMoQ2', title: 'The Timeline of Qatar', brief: "Program a dynamic interactive chronological engine spanning Qatar's pearling era to Vision 2030." },
  { id: 'C7-QNT1', ks: 'KS3', years: 'Y7–9', catNum: 7, catName: 'Programming', witness: 'QNT', code: 'QNT1', title: 'The QNT Box Office', brief: 'Engineer a functional theatre seating and ticket reservation prototype calculating tiered pricing.' },
  { id: 'C7-QNT2', ks: 'KS3', years: 'Y7–9', catNum: 7, catName: 'Programming', witness: 'QNT', code: 'QNT2', title: 'The Stage Cue Controller', brief: 'Create a programmable digital soundboard and lighting cue controller app for QNT technicians.' },

  // Category 8: KS4 Presentation
  { id: 'C8-QNL1', ks: 'KS4', years: 'Y10–11', catNum: 8, catName: 'Presentation', witness: 'QNL', code: 'QNL1', title: 'QNL Vision: Next-Generation Archives', brief: 'Formulate an executive 10-year digital preservation, semantic search, and cybersecurity strategy for QNL.' },
  { id: 'C8-QNL2', ks: 'KS4', years: 'Y10–11', catNum: 8, catName: 'Presentation', witness: 'QNL', code: 'QNL2', title: 'Safeguarding Qatari Document Heritage', brief: 'Deliver a risk-management and technical policy brief for climate-resilient manuscript digitisation.' },
  { id: 'C8-NMoQ1', ks: 'KS4', years: 'Y10–11', catNum: 8, catName: 'Presentation', witness: 'NMoQ', code: 'NMoQ1', title: 'NMoQ Cultural Tourism & Impact', brief: "Present an executive consultancy report analysing NMoQ's cultural tourism KPIs and multilingual strategy." },
  { id: 'C8-NMoQ2', ks: 'KS4', years: 'Y10–11', catNum: 8, catName: 'Presentation', witness: 'NMoQ', code: 'NMoQ2', title: 'Virtual Museum Outreach', brief: "Design a strategic blueprint for expanding NMoQ's global reach via 3D photogrammetry and VR classrooms." },
  { id: 'C8-QNT1', ks: 'KS4', years: 'Y10–11', catNum: 8, catName: 'Presentation', witness: 'QNT', code: 'QNT1', title: 'Revitalising the National Stage', brief: 'Author an executive modernisation proposal for QNT integrating smart-venue and hybrid broadcast tech.' },
  { id: 'C8-QNT2', ks: 'KS4', years: 'Y10–11', catNum: 8, catName: 'Presentation', witness: 'QNT', code: 'QNT2', title: 'QNT Patron Experience & Analytics', brief: 'Develop a patron lifecycle and data analytics strategy covering predictive demand and sentiment metrics.' },

  // Category 9: KS4 Programming
  { id: 'C9-QNL1', ks: 'KS4', years: 'Y10–11', catNum: 9, catName: 'Programming', witness: 'QNL', code: 'QNL1', title: 'The Heritage Manuscript Portal', brief: 'Architect a database-backed web or desktop portal for cataloguing QNL manuscripts with SQL filtering.' },
  { id: 'C9-QNL2', ks: 'KS4', years: 'Y10–11', catNum: 9, catName: 'Programming', witness: 'QNL', code: 'QNL2', title: 'The QNL Research Desk', brief: 'Engineer a research consultation and archival request system with conflict-free slot allocation.' },
  { id: 'C9-NMoQ1', ks: 'KS4', years: 'Y10–11', catNum: 9, catName: 'Programming', witness: 'NMoQ', code: 'NMoQ1', title: 'The NMoQ Digital Visitor Companion', brief: 'Build a mobile-ready or full-stack companion app generating personalised gallery itineraries.' },
  { id: 'C9-NMoQ2', ks: 'KS4', years: 'Y10–11', catNum: 9, catName: 'Programming', witness: 'NMoQ', code: 'NMoQ2', title: 'The National Artefact Registry', brief: 'Develop a relational CRUD database application enabling NMoQ registrars to track artefact provenance.' },
  { id: 'C9-QNT1', ks: 'KS4', years: 'Y10–11', catNum: 9, catName: 'Programming', witness: 'QNT', code: 'QNT1', title: 'The QNT Festival Manager', brief: 'Program a comprehensive festival management platform handling stage scheduling and seating matrices.' },
  { id: 'C9-QNT2', ks: 'KS4', years: 'Y10–11', catNum: 9, catName: 'Programming', witness: 'QNT', code: 'QNT2', title: 'The Live Theatre Cue Console', brief: 'Engineer a real-time show-control console storing and executing time-coded lighting and audio cues.' },
];

export const DEFAULT_PHASES: PhaseItem[] = [
  {
    num: 1,
    name: 'Pre-Launch Mobilisation',
    nameAr: 'التعبئة قبل الإطلاق',
    date: 'Sunday, 10th January 2027',
    dateAr: 'الأحد، 10 يناير 2027',
    status: 'in-progress',
    desc: 'SLT ratification, QAR 10,800 Oracle ERP requisition, Mr Stuart diplomatic letters to QNL/NMoQ/QNT, Ms Layal PR collateral, faculty onboarding.',
    descAr: 'اعتماد القيادة العليا، طلب الميزانية (10,800 ر.ق)، مخاطبات المعالم الوطنية، المواد الإعلامية وتأهيل المعلمين.',
  },
  {
    num: 2,
    name: 'Official Launch',
    nameAr: 'الإطلاق الرسمي',
    date: 'Tuesday, 12th January 2027',
    dateAr: 'الثلاثاء، 12 يناير 2027',
    status: 'upcoming',
    desc: 'Group-wide announcement (KS1–KS4), quest briefs, parent consent packs, and serialised Witness ID lanyard registration.',
    descAr: 'الإعلان على مستوى جميع فروع نيوتن (الصفوف 1–11)، طرح المهمات الـ54 وفتح باب التسجيل لبطاقة الشاهد.',
  },
  {
    num: 3,
    name: 'Research Window',
    nameAr: 'فترة البحث الميداني',
    date: 'Sunday, 17th January – Thursday, 28th January 2027',
    dateAr: 'الأحد، 17 يناير – الخميس، 28 يناير 2027',
    status: 'upcoming',
    desc: 'Parent-supervised off-campus research, 3-Day Quest Selection Grace Period, Field Guide & 20-min Curatorial Masterclasses.',
    descAr: 'زيارات بحثية بإشراف أولياء الأمور وفترة سماح 3 أيام لتغيير المهمة والدروس التوجيهية.',
  },
  {
    num: 4,
    name: 'Faculty Development',
    nameAr: 'التطوير المهني للمعلمين',
    date: 'Thursday, 21st January 2027',
    dateAr: 'الخميس، 21 يناير 2027',
    status: 'upcoming',
    desc: 'Network-wide workshop led by Mr Mohammed Omar on the 100-mark rubric and Bibliography/Logbook verification.',
    descAr: 'ورشة عمل لشبكة معلمي الحوسبة حول معيار التقييم (100 درجة) ومراجعة سجل التأمل والمصادر.',
  },
  {
    num: 5,
    name: '72-Hour Countdown Drive',
    nameAr: 'العد التنازلي 72 ساعة',
    date: '5th – 8th April 2027',
    dateAr: '5 – 8 أبريل 2027',
    status: 'upcoming',
    desc: 'Final parent bulletins and classroom submission checklist verification across all 10 campuses.',
    descAr: 'النشرات الختامية لأولياء الأمور ومراجعة قائمة التحقق قبل تسليم المشاريع في جميع الفروع العشرة.',
  },
  {
    num: 6,
    name: 'Submission Deadline',
    nameAr: 'الموعد النهائي للتسليم',
    date: 'Thursday, 8th April 2027 (23:59 GMT+3)',
    dateAr: 'الخميس، 8 أبريل 2027 (23:59 بتوقيت الدوحة)',
    status: 'upcoming',
    desc: 'Hard cut-off at 23:59 GMT+3 via official competition portal and isolated campus cloud folders.',
    descAr: 'إغلاق باب التسليم نهائياً الساعة 23:59 بتوقيت الدوحة عبر البوابة الرسمية ومجلدات الفروع المعزولة.',
  },
  {
    num: 7,
    name: 'Adjudication Period',
    nameAr: 'فترة التحكيم والتقييم',
    date: '18th – 25th April 2027',
    dateAr: '18 – 25 أبريل 2027',
    status: 'upcoming',
    desc: 'Evaluated strictly by internal Newton Group computing teachers to select top 3 finalists per category.',
    descAr: 'تقييم محايد من معلمي الحوسبة في مجموعة نيوتن لاختيار أفضل 3 متأهلين في كل فئة.',
  },
  {
    num: 8,
    name: 'Technical Staging',
    nameAr: 'التجهيز الفني والبروفات',
    date: 'Thursday, 22nd April 2027',
    dateAr: 'الخميس، 22 أبريل 2027',
    status: 'upcoming',
    desc: 'Finalist rehearsals, AV/lighting staging, and floral/hospitality setup at NIA-LUSAIL Auditorium.',
    descAr: 'بروفات المتأهلين وتجهيزات الصوت والإضاءة والضيافة في مسرح أكاديمية نيوتن العالمية — لوسيل.',
  },
  {
    num: 9,
    name: 'Grand Finale Gala',
    nameAr: 'الحفل الختامي الكبير',
    date: 'Thursday, 29th April 2027 (Tentative)',
    dateAr: 'الخميس، 29 أبريل 2027 (تقديري)',
    status: 'upcoming',
    desc: 'Showcase of winning artefacts, VIP speeches, Fnac Qatar vouchers, Crystal Shields, and awards ceremony at NIA-LUSAIL.',
    descAr: 'معرض الأعمال الفائزة، كلمات الضيوف، توزيع الجوائز والدروع الكريستالية في أكاديمية نيوتن — لوسيل.',
  },
];

export interface PublicTimelineStage {
  step: 1 | 2 | 3 | 4;
  phaseNum: 2 | 3 | 6 | 9;
  iconKey: 'launch' | 'research' | 'submission' | 'finale';
  name: string;
  nameAr: string;
  date: string;
  dateAr: string;
  status: PhaseItem['status'];
  desc: string;
  descAr: string;
}

export const PUBLIC_STAGE_PHASE_NUMS = [2, 3, 6, 9] as const;

const PUBLIC_STAGE_DEFINITIONS: Array<{
  step: 1 | 2 | 3 | 4;
  phaseNum: 2 | 3 | 6 | 9;
  iconKey: PublicTimelineStage['iconKey'];
  fallbackName: string;
  fallbackNameAr: string;
  fallbackDate: string;
  fallbackDateAr: string;
  desc: string;
  descAr: string;
}> = [
  {
    step: 1,
    phaseNum: 2,
    iconKey: 'launch',
    fallbackName: 'Official Launch',
    fallbackNameAr: 'الإطلاق الرسمي',
    fallbackDate: 'Tuesday, 12th January 2027',
    fallbackDateAr: 'الثلاثاء، 12 يناير 2027',
    desc: 'Explore the 54 quests, apply for your Witness ID lanyard, and choose your project.',
    descAr: 'استكشف المهمات الـ54، قدّم للحصول على بطاقة الشاهد الخاصة بك، واختر مشروعك.',
  },
  {
    step: 2,
    phaseNum: 3,
    iconKey: 'research',
    fallbackName: 'Research Window',
    fallbackNameAr: 'فترة البحث الميداني',
    fallbackDate: 'Sunday, 17th January – Thursday, 28th January 2027',
    fallbackDateAr: 'الأحد، 17 يناير – الخميس، 28 يناير 2027',
    desc: 'Visit Qatar National Library, National Museum of Qatar, or Qatar National Theatre with your family.',
    descAr: 'قم بزيارة مكتبة قطر الوطنية أو متحف قطر الوطني أو مسرح قطر الوطني برفقة أسرتك.',
  },
  {
    step: 3,
    phaseNum: 6,
    iconKey: 'submission',
    fallbackName: 'Submission Deadline',
    fallbackNameAr: 'الموعد النهائي للتسليم',
    fallbackDate: 'Thursday, 8th April 2027 (23:59 GMT+3)',
    fallbackDateAr: 'الخميس، 8 أبريل 2027 (23:59 بتوقيت الدوحة)',
    desc: 'Upload your finished project and Reflection Workbook before midnight.',
    descAr: 'ارفع مشروعك النهائي ودفتر التأمل والتوثيق قبل منتصف الليل.',
  },
  {
    step: 4,
    phaseNum: 9,
    iconKey: 'finale',
    fallbackName: 'Grand Finale Gala',
    fallbackNameAr: 'الحفل الختامي الكبير',
    fallbackDate: 'Thursday, 29th April 2027 (Tentative)',
    fallbackDateAr: 'الخميس، 29 أبريل 2027 (تقديري)',
    desc: 'Finalists showcase their work and celebrate at the NIA-LUSAIL Auditorium awards ceremony.',
    descAr: 'يعرض المتأهلون أعمالهم ويحتفلون في حفل توزيع الجوائز بمسرح أكاديمية نيوتن العالمية — لوسيل.',
  },
];

export function getPublicTimelineStages(phases: PhaseItem[]): PublicTimelineStage[] {
  return PUBLIC_STAGE_DEFINITIONS.map((def) => {
    const matched = phases.find((p) => p.num === def.phaseNum);
    return {
      step: def.step,
      phaseNum: def.phaseNum,
      iconKey: def.iconKey,
      name: matched?.name || def.fallbackName,
      nameAr: matched?.nameAr || def.fallbackNameAr,
      date: matched?.date || def.fallbackDate,
      dateAr: matched?.dateAr || def.fallbackDateAr,
      status: matched?.status ?? 'upcoming',
      desc: def.desc,
      descAr: def.descAr,
    };
  });
}

export const OFFICIAL_RESOURCES: ResourceItem[] = [
  {
    id: 'doc-02',
    audience: 'STUDENT',
    title: '02 — Step-by-Step 54-Quest Student Guide (KS1–KS4)',
    titleAr: '02 — دليل الطالب التطبيقي للمهمات الـ54 (المراحل 1–4)',
    desc: 'Complete 5-step roadmap and 3-tier ability differentiation (Starter, Standard, Challenge) for all 54 quests.',
    descAr: 'خارطة طريق من 5 خطوات مع 3 مستويات متمايزة (تأسيسي، قياسي، تحدي) لجميع المهمات الـ54.',
    format: 'Google Doc',
    driveUrl: 'https://docs.google.com/document/d/1iXwXjm5v9QzqJ4Da121i32n64ut2TyKy0ISt3nBxOFU/edit?usp=drivesdk',
    restricted: false,
  },
  {
    id: 'doc-04',
    audience: 'STUDENT',
    title: '04 — Pupil Field Guide, Reflection Logbook & Bibliography Workbook',
    titleAr: '04 — الدليل الميداني وسجل التأمل والمصادر (15 درجة)',
    desc: 'Primary observation sheets, differentiated KS1 vs KS2–KS4 reflection logs, and official Bibliography citation table.',
    descAr: 'بطاقات الملاحظة الميدانية، نماذج سجل التأمل للمرحلة الأولى والمراحل العليا وجدول توثيق المصادر.',
    format: 'Google Doc',
    driveUrl: 'https://docs.google.com/document/d/1w7xEsk6_zD13Gm_yhjK2ED93bKKb-Go8egNODsHD7po/edit?usp=drivesdk',
    restricted: false,
  },
  {
    id: 'doc-03',
    audience: 'PARENT',
    title: '03 — Competition Entry, Parental Consent & Witness ID Form',
    titleAr: '03 — نموذج الاشتراك وموافقة ولي الأمر وبطاقة الشاهد',
    desc: '1-page printable form with Categories 1–9, 5 safeguarding clauses, and Witness ID serial verification block.',
    descAr: 'نموذج جاهز للطباعة يتضمن الفئات التسع وبنود السلامة الخمسة وبيانات بطاقة الشاهد.',
    format: 'Google Doc',
    driveUrl: 'https://docs.google.com/document/d/1Ovk79jLyJQGPNTF0pgJrAoOu7oCWJEyzXUWpysKUiL8/edit?usp=drivesdk',
    restricted: false,
  },
  {
    id: 'doc-05',
    audience: 'PARENT',
    title: '05 — Parent Info Pack, 72h Checklist, Letters & Certificates',
    titleAr: '05 — حزمة أولياء الأمور وقائمة الـ72 ساعة والخطابات الرسمية',
    desc: 'Parent briefing, 72-hour countdown checklist, diplomatic venue letters (QNL/NMoQ/QNT), lanyard template, and certificates.',
    descAr: 'دليل ولي الأمر، قائمة المراجعة قبل التسليم، خطابات زيارة المعالم الوطنية ونماذج الشهادات.',
    format: 'Google Doc',
    driveUrl: 'https://docs.google.com/document/d/1bk4XDW1tS-i4A-zidRiISnsWmbbOKrMEXWPWb2urZXY/edit?usp=drivesdk',
    restricted: false,
  },
  {
    id: 'doc-01',
    audience: 'TEACHER',
    title: '01 — Master Faculty Reference Manual & Operational Handbook',
    titleAr: '01 — الدليل التشغيلي المرجعي للهيئة التدريسية (خاص بالمعلمين)',
    desc: 'Exhaustive operational handbook: tripartite compliance, 9 phases, 54 quests, 100-mark rubric, QAR 10,800 budget, and 14 FAQs.',
    descAr: 'الدليل الكامل للعمليات والمراحل التسع ومعيار التقييم وميزانية الجوائز (10,800 ر.ق).',
    format: 'Google Doc',
    driveUrl: 'https://docs.google.com/document/d/1lgtYSoeGkWVyL6w3xzQ_xBDlJK3Y5VFg0ckWd_9AJ6U/edit?usp=drivesdk',
    restricted: true,
  },
  {
    id: 'doc-06',
    audience: 'TEACHER',
    title: '06 — 100-Mark Adjudication Workbook & Witness ID Registry',
    titleAr: '06 — مصنف التحكيم (100 درجة) وسجل بطاقات الشاهد',
    desc: 'Automated Google Sheet with SUM/Mastery Tier/Rank formulas, Witness ID serial registry, and QAR 10,800 prize purse tab.',
    descAr: 'جدول تحكيم آلي بمعادلات الدرجات والترتيب وسجل بطاقات الشاهد وتوزيع القسائم.',
    format: 'Google Sheet',
    driveUrl: 'https://docs.google.com/spreadsheets/d/1LMmsEsXDW8d_8yG0nux8mv6TqXpA0neGrRExc500S0Q/edit?usp=drivesdk',
    restricted: true,
  },
];

export const CONSENT_CLAUSES: ConsentClause[] = [
  {
    id: 'c1',
    title: '100% Parent-Supervised Visits Outside School Hours',
    titleAr: 'زيارات ميدانية بإشراف ولي الأمر بالكامل خارج أوقات الدوام',
    body: 'I understand all visits to QNL, NMoQ, and QNT are independent and parent-supervised. School staff never provide transport or assume off-campus in loco parentis liability.',
    bodyAr: 'أقر بأن جميع الزيارات إلى مكتبة قطر الوطنية ومتحف قطر الوطني ومسرح قطر الوطني مستقلة وتحت إشراف ولي الأمر بالكامل، ولا توفر المدرسة المواصلات أو الإشراف خارج الحرم المدرسي.',
  },
  {
    id: 'c2',
    title: 'Witness ID Field Conduct',
    titleAr: 'آداب الزيارة وارتداء بطاقة الشاهد',
    body: 'My child will display their lanyard at all times and follow flash-free photography, ambient audio, and sketching etiquette rules.',
    bodyAr: 'سيرتدي طفلي بطاقة الشاهد طوال الزيارة وسيلتزم بقواعد التصوير دون فلاش والهدوء واحترام مرافق المعلم الثقافي.',
  },
  {
    id: 'c3',
    title: 'Visible Attribution & Non-Anonymous Judging',
    titleAr: 'إظهار الاسم والفرع لأغراض التحكيم الداخلي',
    body: 'I consent to my child’s full name and Newton campus remaining visible on their portfolio inside isolated faculty judging folders.',
    bodyAr: 'أوافق على بقاء اسم الطالب وفرع مدرسة نيوتن ظاهرين على المشروع داخل مجلدات التحكيم المعزولة الخاصة بالمعلمين.',
  },
  {
    id: 'c4',
    title: 'E-Safety & Digital Well-Being',
    titleAr: 'السلامة الرقمية والاستخدام الآمن للإنترنت',
    body: 'I will supervise safe internet use, copyright-respecting research, and healthy screen breaks throughout the competition window.',
    bodyAr: 'سأشرف على الاستخدام الآمن للإنترنت واحترام حقوق الملكية الفكرية وأخذ فترات راحة صحية من الشاشات.',
  },
  {
    id: 'c5',
    title: 'Student Authorship & Responsible AI Literacy',
    titleAr: 'أصالة العمل والاستخدام المسؤول والشفاف للذكاء الاصطناعي',
    body: 'My child will lead, understand, and refine their own project. Ethical AI tools may be used as a learning and creative assistant (brainstorming, debugging, or drafting), provided all AI tools and assistance are transparently declared in the 15-mark Reflection Logbook uploaded before 23:59 GMT+3.',
    bodyAr: 'سيقود طفلي مشروعه ويفهمه ويطوره بنفسه، ويمكن الاستعانة بأدوات الذكاء الاصطناعي بشكل مسؤول كمساعد تعليمي وإبداعي (للعصف الذهني أو تصحيح الأخطاء) بشرط الإفصاح الشفاف عن جميع الأدوات المستخدمة في سجل التأمل (15 درجة) قبل 23:59 بتوقيت الدوحة.',
  },
];

export const FAQS: FaqItem[] = [
  {
    id: 1,
    q: 'Are pupils permitted to enter solo or collaborate in small teams?',
    qAr: 'هل يُسمح للطلاب بالمشاركة بشكل فردي أو ضمن فرق صغيرة؟',
    a: 'Solo or Small Teams (Up to 3 Pupils): Students may register individually or collaborate in a team of up to 3 members using their Student Hub workspace, shared Kanban board, and team chat.',
    aAr: 'يُسمح بالمشاركة الفردية أو ضمن فرق صغيرة (حتى 3 طلاب كحد أقصى) عبر مساحة العمل المشتركة ولوحة المهام والدردشة في بوابة الطالب.',
  },
  {
    id: 2,
    q: 'Can a pupil switch their chosen Quest after visiting a venue?',
    qAr: 'هل يمكن للطالب تغيير المهمة المختارة بعد زيارة المعلم الثقافي؟',
    a: 'Yes — during the 3-Day Quest Selection Grace Period at the start of the 14-Day Research Window, a pupil may notify their computing teacher to switch quests within their Key Stage.',
    aAr: 'نعم، خلال فترة السماح البالغة 3 أيام في بداية نافذة البحث الميداني، يمكن إبلاغ معلم الحوسبة لتبديل المهمة ضمن نفس المرحلة الدراسية.',
  },
  {
    id: 3,
    q: 'Which software tools or programming languages are mandatory?',
    qAr: 'ما هي البرامج أو لغات البرمجة الإلزامية في المسابقة؟',
    a: '100% Software-Agnostic Policy: Canva, Adobe Express, Paint, Inkscape, PowerPoint, Google Slides, Scratch, MakeCode, Python, HTML/CSS/JS, C#, Java, or SQL are all accepted.',
    aAr: 'المسابقة مفتوحة لجميع الأدوات والبرامج: Canva وPowerPoint وGoogle Slides وScratch وMakeCode وPython وHTML/CSS/JS وC# وJava وSQL وغيرها.',
  },
  {
    id: 4,
    q: 'What is the policy on using AI tools (ChatGPT, Gemini, Copilot, etc.)?',
    qAr: 'ما هي سياسة المسابقة تجاه استخدام أدوات الذكاء الاصطناعي؟',
    a: 'Responsible AI Literacy Policy: Mastering AI thoughtfully is a valued 21st-century computing skill. Pupils may use AI tools as a creative and learning partner (for brainstorming, debugging, research ideas, or refining drafts), provided the student leads and understands their final work and transparently documents every AI tool and prompt/purpose in their 15-mark Reflection Logbook. Unedited raw AI copy-paste is not accepted.',
    aAr: 'سياسة الاستخدام المسؤول للذكاء الاصطناعي: يُعد إتقان استخدام الذكاء الاصطناعي مهارة حوسبة عصرية مهمة؛ يُسمح للطلاب بالاستعانة بأدوات الذكاء الاصطناعي كمساعد للتعلم والإبداع وتصحيح الأخطاء، بشرط أن يقود الطالب عمله ويفهمه بالكامل ويوثّق بشفافية كل أداة استخدمها والغرض منها في سجل التأمل (15 درجة).',
  },
  {
    id: 5,
    q: 'What if a pupil loses their laminated Witness ID lanyard?',
    qAr: 'ماذا يحدث إذا فقد الطالب بطاقة الشاهد المغلفة؟',
    a: 'Report it to your school computing teacher. Newton International School West Bay voids the original serial and reprints a replacement with a -R suffix using the already-uploaded photo and consent.',
    aAr: 'يُرجى إبلاغ معلم الحوسبة في الفرع؛ تقوم مدرسة نيوتن الخليج الغربي بإلغاء الرقم السابق وإعادة طباعة بدل فاقد برمز (-R) باستخدام الصورة والموافقة المسجلة مسبقاً.',
  },
  {
    id: 6,
    q: 'What if a family cannot visit QNL, NMoQ, or QNT in person?',
    qAr: 'ماذا لو لم تتمكن الأسرة من زيارة المعالم الثقافية حضورياً؟',
    a: 'No pupil is penalised. Pupils may use the 20-minute Curatorial Masterclasses, Qatar Digital Library (QDL), and virtual museum archives, logging them in their Reflection Logbook.',
    aAr: 'لا يتأثر تقييم الطالب إطلاقاً؛ يمكن الاعتماد على الدروس التوجيهية ومكتبة قطر الرقمية والجولات الافتراضية للمتحف وتوثيقها في سجل التأمل.',
  },
  {
    id: 7,
    q: 'Why must student and campus names remain visible?',
    qAr: 'لماذا يجب أن يظل اسم الطالب واسم الفرع ظاهرين على المشروع؟',
    a: 'Internal Newton Group judging requires visible names to verify Key Stage eligibility, Witness ID serials, and campus representation inside isolated judge-only cloud folders.',
    aAr: 'يتطلب التحكيم الداخلي التحقق من المرحلة الدراسية والرقم التسلسلي لبطاقة الشاهد وتمثيل الفروع داخل مجلدات التحكيم المغلقة.',
  },
  {
    id: 8,
    q: 'Must computing teachers pre-moderate campus entries?',
    qAr: 'هل يراجع معلمو الحوسبة المشاريع قبل التحكيم النهائي؟',
    a: 'Yes. Before 23:59 GMT+3, campus teachers verify files open cleanly, include the 15-mark Bibliography + Logbook, comply with MoEHE/Islamic standards, and use the naming convention.',
    aAr: 'نعم، يتحقق معلمو الفرع من سلامة فتح الملفات وتضمين سجل التأمل والمصادر (15 درجة) والالتزام بالقيم التربوية وتسمية الملف القياسية.',
  },
  {
    id: 9,
    q: 'May a pupil enter a higher Key Stage category?',
    qAr: 'هل يمكن للطالب المشاركة في مرحلة دراسية أعلى من صفه؟',
    a: 'No. Pupils compete strictly within their enrolled Key Stage (KS1: Y1–2; KS2: Y3–6; KS3: Y7–9; KS4: Y10–11).',
    aAr: 'لا، يتنافس كل طالب حصراً ضمن مرحلته الدراسية المسجل بها لضمان تكافؤ الفرص.',
  },
  {
    id: 10,
    q: 'May a pupil enter more than one category?',
    qAr: 'هل يحق للطالب المشاركة في أكثر من فئة؟',
    a: 'One Quest Entry Per Pupil to ensure depth of research and prevent Grand Finale staging conflicts.',
    aAr: 'يُسمح بمشاركة واحدة فقط لكل طالب لضمان جودة البحث وتجنب تعارض العروض في الحفل الختامي.',
  },
  {
    id: 11,
    q: 'How do KS1 pupils complete the 15-Mark Logbook?',
    qAr: 'كيف يكمل طلاب المرحلة الأولى (KS1) سجل التأمل؟',
    a: 'KS1 pupils use simplified tick-boxes and short dictated/handwritten sentences in the KS1 Pupil Field Guide.',
    aAr: 'يستخدم طلاب المرحلة الأولى نسخة مبسطة بمربعات اختيار وجمل قصيرة مكتوبة أو مُملاة في الدليل الميداني.',
  },
  {
    id: 12,
    q: 'How are programming projects (Cats 5, 7, 9) packaged?',
    qAr: 'كيف يتم تسليم مشاريع البرمجة (الفئات 5 و7 و9)؟',
    a: 'Submit source code/link + a 2–3 minute screen-recorded walkthrough video + Bibliography & Reflection Logbook.',
    aAr: 'يُسلَّم رابط أو ملف الكود المصدري مع فيديو شرح مسجل للشاشة (2–3 دقائق) وسجل التأمل والمصادر.',
  },
  {
    id: 13,
    q: 'How is campus bias prevented during judging?',
    qAr: 'كيف يتم ضمان الحيادية ومنع التحيز بين الفروع أثناء التحكيم؟',
    a: 'Teachers do not judge their own classes, and every finalist shortlist is cross-moderated by judges from different Newton campuses.',
    aAr: 'لا يقيّم المعلم طلاب صفه أبداً، وتتم مراجعة القائمة النهائية بشكل متبادل من محكمين من فروع نيوتن الأخرى.',
  },
  {
    id: 14,
    q: 'How are teachers and faculty judges recognised?',
    qAr: 'كيف يتم تكريم المعلمين والمحكمين المشاركين؟',
    a: 'Supporting teachers receive Certificates of Professional Appreciation, and faculty judges receive Bespoke Engraved Crystal Shields on stage at NIA-LUSAIL.',
    aAr: 'يحصل المعلمون الداعمون على شهادات تقدير مهنية، بينما يُكرَّم المحكمون بدروع كريستالية محفورة على مسرح أكاديمية نيوتن لوسيل.',
  },
];

export const DEFAULT_HOST_TASKS: HostTaskDefault[] = [
  { id: 'WB-1', campusCode: 'NISWB', code: 'WB-1', text: 'Master Curricular & Pedagogical Design (9 categories, 54 quests, Field Guide, 20-min masterclasses & 100-mark rubric led by Mr Mohammed Omar)', textAr: 'التصميم المنهجي والتربوي (9 فئات، 54 مهمة، الدليل الميداني، الدروس التوجيهية ومعيار 100 درجة)', done: true },
  { id: 'WB-2', campusCode: 'NISWB', code: 'WB-2', text: 'Oracle ERP Financial Requisition (QAR 10,800 across 27 Fnac Qatar Gift Vouchers)', textAr: 'طلب الميزانية عبر نظام Oracle ERP (10,800 ر.ق لـ27 قسيمة هدايا من فناك قطر)', done: true },
  { id: 'WB-3', campusCode: 'NISWB', code: 'WB-3', text: 'Diplomatic Outreach Letters (Mr Stuart) & Witness ID Printing/Lamination Dispatch', textAr: 'خطابات التنسيق للمعالم الوطنية وطباعة وتغليف وتوزيع بطاقات الشاهد', done: true },
  { id: 'WB-4', campusCode: 'NISWB', code: 'WB-4', text: 'Group-Wide PR & Launch Collateral (Ms Layal, PR & Comms Director)', textAr: 'الحملة الإعلامية ومواد الإطلاق الرسمية على مستوى مجموعة نيوتن', done: true },
  { id: 'WB-5', campusCode: 'NISWB', code: 'WB-5', text: 'Faculty Onboarding Form & Phase 4 Network CPD Workshop', textAr: 'تسجيل الهيئة التدريسية وورشة التطوير المهني في المرحلة الرابعة', done: false },
  { id: 'WB-6', campusCode: 'NISWB', code: 'WB-6', text: 'Enterprise Cloud Folders, 23:59 GMT+3 Freeze & 7-Day Internal Adjudication', textAr: 'تجهيز المجلدات السحابية المعزولة وإغلاق التسليم وتنفيذ التحكيم الداخلي', done: false },
  { id: 'WB-7', campusCode: 'NISWB', code: 'WB-7', text: 'Bespoke Engraved Crystal Shields & Embossed Certificates Production', textAr: 'إنتاج الدروع الكريستالية المحفورة والشهادات المعتمدة', done: false },
  { id: 'LU-1', campusCode: 'NIAL', code: 'LU-1', text: 'Auditorium & Exhibition Foyer Reservation at NIA-LUSAIL', textAr: 'حجز المسرح وبهو المعرض في أكاديمية نيوتن العالمية — لوسيل', done: true },
  { id: 'LU-2', campusCode: 'NIAL', code: 'LU-2', text: '2-Day Technical Staging, AV, Stage Lighting & Dress Rehearsals', textAr: 'التجهيز الفني لمدة يومين وأنظمة الصوت والإضاءة والبروفات النهائية', done: false },
  { id: 'LU-3', campusCode: 'NIAL', code: 'LU-3', text: 'Stage Podium Floral Styling & VIP Catering Hospitality', textAr: 'تنسيق المنصة والزهور وضيافة كبار الشخصيات', done: false },
  { id: 'LU-4', campusCode: 'NIAL', code: 'LU-4', text: 'VIP Parking Bays, External Visitor Badges, Gate Security & Ushers', textAr: 'مواقف كبار الشخصيات وبطاقات الضيوف وأمن البوابات والمنظمين', done: false },
];

export interface QuestStep {
  num: number;
  title: string;
  titleAr: string;
  detail: string;
  detailAr: string;
}

export interface QuestDifferentiation {
  starter: { title: string; detail: string; titleAr: string; detailAr: string };
  standard: { title: string; detail: string; titleAr: string; detailAr: string };
  challenge: { title: string; detail: string; titleAr: string; detailAr: string };
}

export function getQuestRoadmap(q: QuestItem): { steps: QuestStep[]; tiers: QuestDifferentiation } {
  const landmarkName = LANDMARKS.find((l) => l.code === q.witness)?.name ?? q.witness;
  const landmarkNameAr = LANDMARKS.find((l) => l.code === q.witness)?.nameAr ?? q.witness;

  const toolAdvice =
    q.catName === 'Graphic Design'
      ? 'Canva, Adobe Express, Inkscape, Vectornator, or digital illustration tools'
      : q.catName === 'Presentation'
        ? 'PowerPoint, Google Slides, Keynote, or interactive multimedia decks'
        : q.ks === 'KS2'
          ? 'Scratch, MakeCode, or block-based interactive environments'
          : 'Python, HTML/CSS/JavaScript, C#, Java, or SQL-backed prototypes';

  const toolAdviceAr =
    q.catName === 'Graphic Design'
      ? 'Canva أو Adobe Express أو Inkscape أو أدوات الرسم الرقمي'
      : q.catName === 'Presentation'
        ? 'PowerPoint أو Google Slides أو Keynote أو العروض التفاعلية'
        : q.ks === 'KS2'
          ? 'Scratch أو MakeCode أو بيئات البرمجة باللبنات'
          : 'Python أو HTML/CSS/JavaScript أو C# أو Java أو قواعد البيانات SQL';

  const steps: QuestStep[] = [
    {
      num: 1,
      title: 'Field Discovery & Curatorial Notes',
      titleAr: 'الاستكشاف الميداني وتدوين الملاحظات',
      detail: `Visit ${landmarkName} with your Witness ID (or explore the Qatar Digital Library / 20-min masterclass) and capture 3–5 authentic heritage observations, textures, or facts.`,
      detailAr: `قم بزيارة ${landmarkNameAr} مع بطاقة الشاهد (أو استكشف مكتبة قطر الرقمية والدروس التوجيهية) ودوّن 3–5 ملاحظات تراثية أصيلة.`,
    },
    {
      num: 2,
      title: 'Plan & Sketch Your Blueprint',
      titleAr: 'التخطيط ورسم المخطط الأولي',
      detail: `Map out your structure for "${q.title}" on paper first—define layout zones, storyline flow, or core logic before opening software.`,
      detailAr: `ارسم تصوراً أولياً لمشروع "${q.title}" على الورق وحدد العناصر الأساسية أو تدفق الكود قبل البدء بالتنفيذ.`,
    },
    {
      num: 3,
      title: 'Build Using Software-Agnostic Tools',
      titleAr: 'التنفيذ الرقمي بأدواتك المفضلة',
      detail: `Build your student-led deliverable using ${toolAdvice}. AI tools may be used responsibly to brainstorm, debug, or refine ideas—be sure to log every AI tool used in your Reflection Logbook.`,
      detailAr: `نفّذ مشروعك بقيادتك باستخدام ${toolAdviceAr}. يمكنك الاستعانة بالذكاء الاصطناعي بشكل مسؤول للعصف الذهني أو تصحيح الأخطاء مع توثيق كل أداة في سجل التأمل.`,
    },
    {
      num: 4,
      title: 'Test, Refine & Cite Sources',
      titleAr: 'الاختبار والتحسين وتوثيق المصادر',
      detail: `Review legibility, cultural accuracy, and functionality. Document debugging decisions and all heritage references in your 15-mark Reflection Logbook.`,
      detailAr: `راجع وضوح التصميم والدقة الثقافية وسلامة التشغيل، ووثّق التحسينات والمراجع في سجل التأمل (15 درجة).`,
    },
    {
      num: 5,
      title: 'Standardise Filename & Submit',
      titleAr: 'تسمية الملف القياسية والتسليم',
      detail: `Generate your official filename via the File Name Generator, verify teacher pre-moderation, and submit before 8 April 2027 (23:59 GMT+3).`,
      detailAr: `ولّد اسم الملف الرسمي عبر مولد الأسماء وتحقق من المراجعة الأولية وسلّم قبل 8 أبريل 2027 الساعة 23:59 بتوقيت الدوحة.`,
    },
  ];

  const tiers: QuestDifferentiation = {
    starter: {
      title: 'Starter (Foundation)',
      titleAr: 'المستوى التأسيسي',
      detail: `Focus on clear, accurate representation of ${landmarkName} using core elements, neat alignment, and at least 2 cited observations in your logbook.`,
      detailAr: `التركيز على تقديم فكرة واضحة ودقيقة عن ${landmarkNameAr} بعناصر أساسية مرتبة وتوثيق ملاحظتين على الأقل في سجل التأمل.`,
    },
    standard: {
      title: 'Standard (Core)',
      titleAr: 'المستوى القياسي',
      detail: `Integrate rich Qatari heritage detail, polished visual hierarchy or structured interactions, and thoughtful design-iteration notes in your Reflection Logbook.`,
      detailAr: `دمج تفاصيل تراثية قطرية غنية مع تنسيق بصري متقن أو تفاعل منظم، وتدوين خطوات التطوير والتصحيح في سجل التأمل.`,
    },
    challenge: {
      title: 'Challenge (Extension)',
      titleAr: 'مستوى التحدي والتميز',
      detail: `Elevate "${q.title}" with bilingual touches, advanced technical depth (accessibility, custom interactivity, or analytical rigour), and primary curatorial citations.`,
      detailAr: `الارتقاء بمشروع "${q.title}" بلمسات ثنائية اللغة وعمق تقني متقدم وتوثيق بحثي دقيق يعكس معايير التميز (90–100 درجة).`,
    },
  };

  return { steps, tiers };
}

export function computeMasteryTier(total: number): {
  label: string;
  labelAr: string;
  tone: 'emerald' | 'navy' | 'amber' | 'crimson';
} {
  if (total >= 90) return { label: 'Exemplary (90–100)', labelAr: 'متميز (90–100)', tone: 'emerald' };
  if (total >= 75) return { label: 'Proficient (75–89)', labelAr: 'متقن (75–89)', tone: 'navy' };
  if (total >= 60) return { label: 'Developing (60–74)', labelAr: 'متطور (60–74)', tone: 'amber' };
  return { label: 'Emerging (0–59)', labelAr: 'ناشئ (0–59)', tone: 'crimson' };
}
