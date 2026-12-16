import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  CheckSquare,
  ExternalLink,
  ListTodo,
  Plus,
  Presentation,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  CATEGORIES,
  DEFAULT_HOST_TASKS,
  LANDMARKS,
  NEWTON_SCHOOLS,
  QUESTS,
  getQuestRoadmap,
  type WitnessCode,
} from '../data/competitionData';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../i18n/translations';
import { useToast } from './Toast';
import { ConfirmDialog, GoogleSignInButton } from './ConfirmDialog';
import {
  OFFICIAL_COMPETITION_CALENDAR_EVENTS,
  createBrandedSlideDeck,
  createCalendarEvent,
  createGoogleTask,
  deleteCalendarEvent,
  deleteGoogleTask,
  ensureGoogleTaskList,
  listGoogleTaskLists,
  listGoogleTasks,
  listRecentPresentations,
  listUpcomingCalendarEvents,
  toggleGoogleTaskStatus,
  type CalendarEventItem,
  type CreateCalendarEventInput,
  type CreatedSlideDeck,
  type GoogleTaskItem,
  type GoogleTaskListItem,
  type RecentSlideDeck,
  type SlideDeckSpec,
} from '../lib/googleWorkspaceSuite';
import type { StudentProfileRecord, SubmissionRecord } from '../types/portal';

type WorkspaceTab = 'slides' | 'calendar' | 'tasks';

interface PendingAction {
  title: string;
  description: string;
  items?: string[];
  confirmLabel: string;
  tone?: 'primary' | 'danger';
  run: (token: string) => Promise<void>;
}

interface WorkspaceProductivityStudioProps {
  mode: 'admin' | 'student' | 'visit';
  studentProfile?: StudentProfileRecord | null;
  submissions?: SubmissionRecord[];
  defaultTab?: WorkspaceTab;
}

const VISIT_CHECKLIST_PRESET = [
  {
    title: 'Print & pack Official Witness ID Card + maroon breakaway lanyard',
    notes: 'Required for student identification during QNL, NMoQ, or QNT family heritage visit.',
  },
  {
    title: 'Pack printed Pupil Field Guide & Reflection Logbook (15 Marks)',
    notes: 'Record primary observations, sketches, dates, and curatorial notes during the visit.',
  },
  {
    title: 'Carry parent Qatar ID (QID) for free QNL & NMoQ family admission',
    notes: 'Free admission for Qatar residents and children under 16 at NMoQ; free entry at QNL.',
  },
  {
    title: 'Confirm Zero-Flash photography & Al-Adab gallery etiquette with family',
    notes: 'Disable camera flash before entering galleries; never touch artefacts or manuscripts.',
  },
  {
    title: 'Bookmark Qatar Digital Library (qdl.qa) for bilingual follow-up citations',
    notes: 'Free verified primary sources for bibliography and digital parity.',
  },
];

const LANDMARK_LOCATIONS: Record<WitnessCode, { name: string; address: string }> = {
  QNL: {
    name: 'Qatar National Library',
    address: 'Education City, Al Luqta St, Doha, Qatar',
  },
  NMoQ: {
    name: 'National Museum of Qatar',
    address: 'Museum Park St, Corniche, Doha, Qatar',
  },
  QNT: {
    name: 'Qatar National Theatre',
    address: 'Corniche Rd, Al Rumailah, Doha, Qatar',
  },
};

function formatEventTime(ev: CalendarEventItem): string {
  const raw = ev.start.dateTime || ev.start.date;
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  if (!ev.start.dateTime) {
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  return d.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function WorkspaceProductivityStudio({
  mode,
  studentProfile,
  submissions = [],
  defaultTab,
}: WorkspaceProductivityStudioProps) {
  const { lang, t } = useLanguage();
  const { driveAccessToken, driveConnected, signingIn, connectGoogleDrive } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<WorkspaceTab>(
    defaultTab ?? (mode === 'visit' ? 'calendar' : 'slides'),
  );
  const [needsReconnect, setNeedsReconnect] = useState(false);

  // Slides state
  const [recentDecks, setRecentDecks] = useState<RecentSlideDeck[]>([]);
  const [lastCreatedDeck, setLastCreatedDeck] = useState<CreatedSlideDeck | null>(null);
  const [loadingSlides, setLoadingSlides] = useState(false);

  // Calendar state
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventItem[]>([]);
  const [loadingCalendar, setLoadingCalendar] = useState(false);
  const [visitLandmark, setVisitLandmark] = useState<WitnessCode>('NMoQ');
  const [visitDate, setVisitDate] = useState('2027-02-06');
  const [visitStartTime, setVisitStartTime] = useState('10:00');
  const [customEventTitle, setCustomEventTitle] = useState('');
  const [customEventLocation, setCustomEventLocation] = useState('Newton International School West Bay');

  // Tasks state
  const [taskLists, setTaskLists] = useState<GoogleTaskListItem[]>([]);
  const [selectedListId, setSelectedListId] = useState<string>('');
  const [tasks, setTasks] = useState<GoogleTaskItem[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskNotes, setNewTaskNotes] = useState('');

  // Mandatory explicit confirmation state for all mutating / destructive Workspace calls
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const studentSchool = useMemo(
    () => NEWTON_SCHOOLS.find((s) => s.code === studentProfile?.campusCode),
    [studentProfile?.campusCode],
  );
  const studentQuest = useMemo(
    () => QUESTS.find((q) => q.id === studentProfile?.questId),
    [studentProfile?.questId],
  );
  const studentCategory = useMemo(
    () => CATEGORIES.find((c) => c.num === studentProfile?.categoryNum),
    [studentProfile?.categoryNum],
  );

  const handleApiError = (err: unknown, fallbackMsg: string) => {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('GOOGLE_AUTH_SCOPE_ERROR') || msg.includes('401') || msg.includes('403')) {
      setNeedsReconnect(true);
      showToast(
        t(
          'Please click "Connect Google Workspace" to grant Slides, Tasks, and Calendar permissions.',
          'يرجى الضغط على «ربط مساحة عمل جوجل» لمنح أذونات العروض والمهام والتقويم.',
        ),
        'info',
      );
      return;
    }
    showToast(`${fallbackMsg}: ${msg.slice(0, 140)}`, 'error');
  };

  const handleConnect = async () => {
    try {
      const token = await connectGoogleDrive();
      if (token) {
        setNeedsReconnect(false);
        showToast(
          t(
            'Google Workspace connected (Slides, Calendar & Tasks ready).',
            'تم ربط مساحة عمل جوجل بنجاح (العروض والتقويم والمهام جاهزة).',
          ),
          'success',
        );
      }
    } catch (err) {
      handleApiError(err, t('Could not connect Google Workspace', 'تعذر ربط مساحة عمل جوجل'));
    }
  };

  // Load read-only Workspace data for the active tab whenever token is available
  const refreshSlides = async (token: string) => {
    setLoadingSlides(true);
    try {
      const decks = await listRecentPresentations(token, 6);
      setRecentDecks(decks);
      setNeedsReconnect(false);
    } catch (err) {
      handleApiError(err, t('Unable to load Google Slides', 'تعذر تحميل عروض جوجل'));
    } finally {
      setLoadingSlides(false);
    }
  };

  const refreshCalendar = async (token: string) => {
    setLoadingCalendar(true);
    try {
      const events = await listUpcomingCalendarEvents(token, 10);
      setCalendarEvents(events);
      setNeedsReconnect(false);
    } catch (err) {
      handleApiError(err, t('Unable to load Google Calendar', 'تعذر تحميل تقويم جوجل'));
    } finally {
      setLoadingCalendar(false);
    }
  };

  const refreshTasks = async (token: string, preferredListId?: string) => {
    setLoadingTasks(true);
    try {
      const lists = await listGoogleTaskLists(token);
      setTaskLists(lists);
      const targetId =
        preferredListId ||
        selectedListId ||
        lists.find((l) => l.title.toLowerCase().includes('witnesses'))?.id ||
        lists[0]?.id ||
        '';
      setSelectedListId(targetId);
      if (targetId) {
        const listItems = await listGoogleTasks(token, targetId);
        setTasks(listItems);
      } else {
        setTasks([]);
      }
      setNeedsReconnect(false);
    } catch (err) {
      handleApiError(err, t('Unable to load Google Tasks', 'تعذر تحميل مهام جوجل'));
    } finally {
      setLoadingTasks(false);
    }
  };

  useEffect(() => {
    if (!driveAccessToken || needsReconnect) return;
    if (activeTab === 'slides') void refreshSlides(driveAccessToken);
    if (activeTab === 'calendar') void refreshCalendar(driveAccessToken);
    if (activeTab === 'tasks') void refreshTasks(driveAccessToken);
  }, [driveAccessToken, activeTab, needsReconnect]);

  const executeConfirmedAction = async () => {
    if (!pendingAction) return;
    setActionBusy(true);
    try {
      let token = driveAccessToken;
      if (!token) {
        token = await connectGoogleDrive();
      }
      if (!token) {
        showToast(
          t('Please sign in with Google first to continue.', 'يرجى تسجيل الدخول بحساب جوجل أولاً.'),
          'info',
        );
        return;
      }
      await pendingAction.run(token);
      setPendingAction(null);
    } catch (err) {
      handleApiError(err, t('Workspace action failed', 'تعذر تنفيذ العملية'));
    } finally {
      setActionBusy(false);
    }
  };

  /* -------------------- SLIDES DECK BUILDERS -------------------- */
  const buildAdminGalaDeckSpec = (): SlideDeckSpec => {
    const winners = submissions.filter(
      (s) =>
        s.judgingStage === 'winner_1st' ||
        s.judgingStage === 'winner_2nd' ||
        s.judgingStage === 'winner_3rd' ||
        s.judgingStage === 'finalist_top5',
    );
    const winnerBullets =
      winners.length > 0
        ? winners.slice(0, 8).map((w) => {
            const schoolName = NEWTON_SCHOOLS.find((s) => s.code === w.campusCode)?.name || w.campusCode;
            const stageLabel =
              w.judgingStage === 'winner_1st'
                ? '1st Place (Gold)'
                : w.judgingStage === 'winner_2nd'
                  ? '2nd Place (Silver)'
                  : w.judgingStage === 'winner_3rd'
                    ? '3rd Place (Bronze)'
                    : 'Finalist';
            return `${stageLabel} · ${w.pupilName} (${schoolName}) — ${w.projectTitle || w.questId}`;
          })
        : [
            'Categories 1–2 (Key Stage 1 · Years 1–2): Graphic Design & Presentation Laureates',
            'Categories 3–5 (Key Stage 2 · Years 3–6): Graphic Design, Presentation & Programming',
            'Categories 6–7 (Key Stage 3 · Years 7–9): Presentation & Programming',
            'Categories 8–9 (Key Stage 4 · Years 10–11): Presentation & Programming',
          ];

    return {
      title: 'The Witnesses 2027 — Grand Finale & Awards Gala Deck',
      slides: [
        {
          kicker: 'The 5th Annual Computing Competition · 2026–2027',
          heading: 'The Witnesses: A Digital Journey Through Heritage',
          bullets: [
            'Grand Finale & Awards Gala · Thursday, 29 April 2027 · 09:00–11:00 AM',
            'Venue: Newton International Academy Lusail Auditorium',
            'Hosted by Newton International School West Bay across all 10 Newton Group Schools in Qatar',
          ],
          darkTheme: true,
        },
        {
          kicker: '01 · Three Cultural Witnesses',
          heading: 'Connecting Qatar National Vision 2030 with Computing Excellence',
          bullets: LANDMARKS.map((l) => `${l.name} (${l.code}) — ${l.subtitle}`),
        },
        {
          kicker: '02 · Competition Scale & Statutory Prize Purse',
          heading: '54 Heritage Quests · 9 Categories · QAR 10,800 in Fnac Awards',
          bullets: [
            '1st Place across Categories 1–9: 9 × QAR 600 Fnac Qatar Gift Vouchers',
            '2nd Place across Categories 1–9: 9 × QAR 400 Fnac Qatar Gift Vouchers',
            '3rd Place across Categories 1–9: 9 × QAR 200 Fnac Qatar Gift Vouchers',
            `Active portal submissions tracked: ${submissions.length} across all 10 Newton Group campuses`,
          ],
        },
        {
          kicker: '03 · Stage Honours & Laureate Highlights',
          heading: 'Celebrating Our 5th Annual Student Champions',
          bullets: winnerBullets,
          darkTheme: true,
        },
        {
          kicker: '04 · Closing & Acknowledgements',
          heading: 'Thank You to All 10 Newton Group Campuses, Families & Judges',
          bullets: [
            'In honour of our founders, the late Dr. Jabr Al Noaimi and CEO Mrs. Afaf Al Ma’adeed',
            'Special appreciation to Computing Coordinators, cross-campus moderators, and supporting parents',
            'Official Competition Desk: computingcompetition@newtonschools.sch.qa',
          ],
        },
      ],
    };
  };

  const buildCampusBriefingDeckSpec = (): SlideDeckSpec => ({
    title: 'The Witnesses 2027 — Campus Launch & Teacher Briefing Deck',
    slides: [
      {
        kicker: 'Campus Launch Assembly · Years 1–11',
        heading: 'Welcome to The Witnesses: 5th Annual Computing Competition',
        bullets: [
          'Open to all Years 1–11 pupils across all 10 Newton Group Schools in Qatar',
          'Software-agnostic: Graphic Design, Presentation, and Programming tracks',
          'Solo or Teams of up to 3 Pupils · Digital Parity via Qatar Digital Library',
        ],
        darkTheme: true,
      },
      {
        kicker: 'Step-by-Step Student Journey',
        heading: 'Four Clear Steps from Registration to the Grand Finale',
        bullets: [
          '1. Register in the Student Hub & request your Official Witness ID Card',
          '2. Explore QNL, NMoQ, or QNT with family (or online via Qatar Digital Library)',
          '3. Build your original digital artefact & complete the 15-mark Reflection Logbook',
          '4. Submit before 8 April 2027 (23:59 GMT+3) for cross-campus judging',
        ],
      },
      {
        kicker: '100-Mark Assessment Rubric & Responsible AI',
        heading: 'How Projects Are Moderated & Judged',
        bullets: [
          'Technical Mastery & Coding (35) · Heritage & Field Research (25)',
          'Design, Creativity & Usability (25) · Integrity, Originality & Logbook (15)',
          'Transparent AI disclosure required in the Reflection Logbook — pupils lead their own work',
        ],
      },
    ],
  });

  const buildStudentStarterDeckSpec = (): SlideDeckSpec => {
    const pupilName = studentProfile?.pupilName || 'Newton Student Witness';
    const schoolFullName = studentSchool?.name || 'Newton Group School';
    const questTitle = studentQuest?.title || 'Qatar Heritage Digital Quest';
    const questId = studentProfile?.questId || 'Quest';
    const witnessLandmark = LANDMARKS.find((l) => l.code === studentQuest?.witness);
    const catLabel = studentCategory
      ? `Category ${studentCategory.num} · ${studentCategory.name} (${studentCategory.ks})`
      : 'The Witnesses 2027';

    return {
      title: `${studentProfile?.campusCode || 'NEWTON'}_${studentProfile?.keyStage || 'KS'}_${questId}_${pupilName.replace(/\s+/g, '_')}_Deck`,
      slides: [
        {
          kicker: `The Witnesses 2027 · ${catLabel}`,
          heading: questTitle,
          bullets: [
            `Student Witness: ${pupilName} (${studentProfile?.yearGroup || ''})`,
            `School: ${schoolFullName}`,
            `Witness ID: ${studentProfile?.witnessSerial || 'WIT-2027'} · Quest Code: ${questId}`,
          ],
          darkTheme: true,
        },
        {
          kicker: `01 · Cultural Witness — ${witnessLandmark?.code || 'Qatar Heritage'}`,
          heading: witnessLandmark?.name || 'My Chosen Qatari Cultural Landmark',
          bullets: [
            `Landmark Focus: ${witnessLandmark?.subtitle || 'Heritage research and digital storytelling'}`,
            'Add 2–3 primary observations from your family visit or Qatar Digital Library research here.',
            'Insert your own field sketches, zero-flash photographs, or cited archival images.',
          ],
        },
        {
          kicker: '02 · Design & Digital Creation Process',
          heading: 'How I Built My Heritage Artefact',
          bullets: [
            'Software & tools used in my project (replace with your chosen tools)',
            'Key design, layout, interactivity, or coding decisions that bring Qatar’s heritage to life',
            'One challenge I faced and how I solved or debugged it',
          ],
        },
        {
          kicker: '03 · Reflection Logbook, Sources & AI Transparency (15 Marks)',
          heading: 'Bibliography & Responsible AI Statement',
          bullets: [
            'Primary Cultural Sources: list QNL / NMoQ / QNT gallery notes or Qatar Digital Library links',
            'Responsible AI Disclosure: paste your verified AI Transparency Statement from the Student Hub',
            'Personal Reflection: what preserving Qatar’s heritage digitally means to me',
          ],
          darkTheme: true,
        },
      ],
    };
  };

  /* -------------------- CONFIRMATION WRAPPERS -------------------- */
  const requestCreateDeck = (spec: SlideDeckSpec, label: string) => {
    setPendingAction({
      title: t(`Create Google Slides Deck?`, `إنشاء عرض جوجل سلايدز؟`),
      description: t(
        `This will create a new branded ${spec.slides.length}-slide presentation titled "${spec.title}" in your Google Slides account.`,
        `سيتم إنشاء عرض تقديمي جديد مكون من ${spec.slides.length} شرائح باسم «${spec.title}» في حسابك على Google Slides.`,
      ),
      items: spec.slides.map((s, i) => `Slide ${i + 1}: ${s.heading}`),
      confirmLabel: t(`Create ${label}`, `إنشاء العرض`),
      run: async (token) => {
        const created = await createBrandedSlideDeck(token, spec);
        setLastCreatedDeck(created);
        showToast(
          t(`Google Slides deck created (${created.slideCount} slides).`, `تم إنشاء عرض جوجل سلايدز بنجاح (${created.slideCount} شرائح).`),
          'success',
        );
        await refreshSlides(token);
      },
    });
  };

  const requestSyncOfficialCalendar = () => {
    setPendingAction({
      title: t('Add Competition Milestones to Google Calendar?', 'إضافة مواعيد المسابقة إلى تقويم جوجل؟'),
      description: t(
        'This will add the 3 official 2027 competition milestones (with Doha Asia/Qatar timing and 24-hour reminders) to your primary Google Calendar.',
        'سيتم إضافة المواعيد الرسمية الثلاثة للمسابقة (بتوقيت الدوحة مع تذكير قبل 24 ساعة) إلى تقويم جوجل الرئيسي الخاص بك.',
      ),
      items: OFFICIAL_COMPETITION_CALENDAR_EVENTS.map((e) => `${e.summary} (${e.startDateTime.slice(0, 10)})`),
      confirmLabel: t('Add 3 Events to Calendar', 'إضافة 3 مواعيد للتقويم'),
      run: async (token) => {
        for (const ev of OFFICIAL_COMPETITION_CALENDAR_EVENTS) {
          await createCalendarEvent(token, ev);
        }
        showToast(
          t('3 official competition dates added to your Google Calendar.', 'تمت إضافة المواعيد الرسمية إلى تقويم جوجل بنجاح.'),
          'success',
        );
        await refreshCalendar(token);
      },
    });
  };

  const requestScheduleFamilyVisit = () => {
    const landmarkInfo = LANDMARK_LOCATIONS[visitLandmark];
    const [hh, mm] = visitStartTime.split(':').map((v) => Number(v) || 0);
    const endHour = String(Math.min(22, hh + 2)).padStart(2, '0');
    const endMin = String(mm).padStart(2, '0');
    const startIso = `${visitDate}T${visitStartTime}:00+03:00`;
    const endIso = `${visitDate}T${endHour}:${endMin}:00+03:00`;

    const ev: CreateCalendarEventInput = {
      summary: `The Witnesses Family Heritage Visit — ${landmarkInfo.name}`,
      description:
        'Parent-supervised heritage visit for The 5th Annual Computing Competition. Remember to bring the Witness ID lanyard, Field Guide & Reflection Logbook, and parent Qatar ID (QID). Zero-flash photography in galleries.',
      location: `${landmarkInfo.name}, ${landmarkInfo.address}`,
      startDateTime: startIso,
      endDateTime: endIso,
    };

    setPendingAction({
      title: t('Schedule Heritage Visit in Google Calendar?', 'جدولة الزيارة العائلية في تقويم جوجل؟'),
      description: t(
        `This will add a 2-hour family visit event at ${landmarkInfo.name} on ${visitDate} at ${visitStartTime} (Doha time) to your Google Calendar.`,
        `سيتم إضافة موعد زيارة عائلية لمدة ساعتين إلى ${landmarkInfo.name} يوم ${visitDate} الساعة ${visitStartTime} في تقويم جوجل.`,
      ),
      items: [ev.summary, `Location: ${ev.location}`, `Date & Time: ${visitDate} · ${visitStartTime}–${endHour}:${endMin} GMT+3`],
      confirmLabel: t('Add Visit to Calendar', 'إضافة الزيارة للتقويم'),
      run: async (token) => {
        await createCalendarEvent(token, ev);
        showToast(
          t(`Heritage visit to ${landmarkInfo.name} added to Google Calendar.`, `تمت إضافة زيارة ${landmarkInfo.name} إلى تقويم جوجل.`),
          'success',
        );
        await refreshCalendar(token);
      },
    });
  };

  const requestAddCustomCalendarEvent = () => {
    const cleanTitle = customEventTitle.trim();
    if (cleanTitle.length < 3) {
      showToast(t('Enter an event title (at least 3 characters).', 'أدخل عنوان الحدث أولاً.'), 'info');
      return;
    }
    const [hh, mm] = visitStartTime.split(':').map((v) => Number(v) || 0);
    const endHour = String(Math.min(22, hh + 1)).padStart(2, '0');
    const endMin = String(mm).padStart(2, '0');
    const ev: CreateCalendarEventInput = {
      summary: cleanTitle,
      description: 'Scheduled via The Witnesses: 5th Annual Computing Competition portal.',
      location: customEventLocation.trim() || 'Doha, Qatar',
      startDateTime: `${visitDate}T${visitStartTime}:00+03:00`,
      endDateTime: `${visitDate}T${endHour}:${endMin}:00+03:00`,
    };

    setPendingAction({
      title: t('Create Google Calendar Event?', 'إنشاء حدث في تقويم جوجل؟'),
      description: t(
        `Add "${ev.summary}" on ${visitDate} at ${visitStartTime} to your primary Google Calendar?`,
        `هل تريد إضافة «${ev.summary}» يوم ${visitDate} الساعة ${visitStartTime} إلى تقويم جوجل؟`,
      ),
      items: [ev.summary, `Location: ${ev.location}`],
      confirmLabel: t('Create Event', 'إنشاء الحدث'),
      run: async (token) => {
        await createCalendarEvent(token, ev);
        setCustomEventTitle('');
        showToast(t('Event created in Google Calendar.', 'تم إنشاء الحدث في تقويم جوجل.'), 'success');
        await refreshCalendar(token);
      },
    });
  };

  const requestDeleteCalendarEvent = (ev: CalendarEventItem) => {
    setPendingAction({
      title: t('Delete Google Calendar Event?', 'حذف الحدث من تقويم جوجل؟'),
      description: t(
        `Are you sure you want to permanently remove "${ev.summary}" from your Google Calendar? This cannot be undone.`,
        `هل أنت متأكد من حذف «${ev.summary}» نهائياً من تقويم جوجل؟ لا يمكن التراجع عن هذا الإجراء.`,
      ),
      items: [`${ev.summary} (${formatEventTime(ev)})`],
      confirmLabel: t('Delete Event', 'حذف الحدث'),
      tone: 'danger',
      run: async (token) => {
        await deleteCalendarEvent(token, ev.id);
        showToast(t('Event deleted from Google Calendar.', 'تم حذف الحدث من تقويم جوجل.'), 'success');
        await refreshCalendar(token);
      },
    });
  };

  const requestSyncPresetTasks = () => {
    let listTitle = 'The Witnesses 2027 — Competition';
    let itemsToCreate: Array<{ title: string; notes: string }> = [];

    if (mode === 'admin') {
      listTitle = 'The Witnesses 2027 — Host Checklist';
      itemsToCreate = DEFAULT_HOST_TASKS.map((ht) => ({
        title: `[${ht.campusCode} ${ht.code}] ${ht.text}`,
        notes: 'Official 5th Annual Computing Competition Host Operations Checklist.',
      }));
    } else if (mode === 'student' && studentQuest) {
      listTitle = `The Witnesses 2027 — ${studentQuest.id}`;
      const roadmap = getQuestRoadmap(studentQuest);
      itemsToCreate = roadmap.steps.map((st, idx) => ({
        title: `Step ${idx + 1}: ${st.title}`,
        notes: st.detail,
      }));
    } else {
      listTitle = 'The Witnesses 2027 — Family Visit';
      itemsToCreate = VISIT_CHECKLIST_PRESET;
    }

    setPendingAction({
      title: t('Sync Checklist to Google Tasks?', 'مزامنة القائمة مع مهام جوجل؟'),
      description: t(
        `This will find or create the Google Tasks list "${listTitle}" and add ${itemsToCreate.length} structured task(s) to your Google Tasks account.`,
        `سيتم إنشاء أو تحديث قائمة مهام جوجل «${listTitle}» وإضافة ${itemsToCreate.length} مهمة منظمة إلى حسابك.`,
      ),
      items: itemsToCreate.map((i) => i.title),
      confirmLabel: t(`Sync ${itemsToCreate.length} Tasks`, `مزامنة ${itemsToCreate.length} مهام`),
      run: async (token) => {
        const list = await ensureGoogleTaskList(token, listTitle);
        for (const item of itemsToCreate) {
          await createGoogleTask(token, list.id, item);
        }
        showToast(
          t(`${itemsToCreate.length} tasks synced to "${list.title}" in Google Tasks.`, `تمت مزامنة ${itemsToCreate.length} مهام إلى مهام جوجل.`),
          'success',
        );
        await refreshTasks(token, list.id);
      },
    });
  };

  const requestAddCustomTask = () => {
    const cleanTitle = newTaskTitle.trim();
    if (cleanTitle.length < 2) {
      showToast(t('Enter a task title first.', 'أدخل عنوان المهمة أولاً.'), 'info');
      return;
    }
    const targetList = taskLists.find((l) => l.id === selectedListId);
    setPendingAction({
      title: t('Add Task to Google Tasks?', 'إضافة مهمة إلى مهام جوجل؟'),
      description: t(
        `Add "${cleanTitle}" to ${targetList ? `your "${targetList.title}" list` : 'your Witnesses Google Tasks list'}?`,
        `هل تريد إضافة «${cleanTitle}» إلى قائمة مهام جوجل الخاصة بك؟`,
      ),
      items: [cleanTitle, ...(newTaskNotes.trim() ? [`Notes: ${newTaskNotes.trim()}`] : [])],
      confirmLabel: t('Add Task', 'إضافة المهمة'),
      run: async (token) => {
        const listId =
          selectedListId || (await ensureGoogleTaskList(token)).id;
        await createGoogleTask(token, listId, {
          title: cleanTitle,
          notes: newTaskNotes.trim(),
        });
        setNewTaskTitle('');
        setNewTaskNotes('');
        showToast(t('Task added to Google Tasks.', 'تمت إضافة المهمة إلى مهام جوجل.'), 'success');
        await refreshTasks(token, listId);
      },
    });
  };

  const requestToggleTask = (task: GoogleTaskItem) => {
    if (!selectedListId) return;
    const markingComplete = task.status !== 'completed';
    setPendingAction({
      title: markingComplete
        ? t('Mark Google Task Completed?', 'تحديد المهمة كمكتملة؟')
        : t('Reopen Google Task?', 'إعادة فتح المهمة؟'),
      description: markingComplete
        ? t(`Mark "${task.title}" as completed in Google Tasks?`, `تحديد «${task.title}» كمكتملة في مهام جوجل؟`)
        : t(`Move "${task.title}" back to active in Google Tasks?`, `إعادة «${task.title}» إلى المهام النشطة في مهام جوجل؟`),
      confirmLabel: markingComplete ? t('Mark Completed', 'تحديد كمكتملة') : t('Reopen Task', 'إعادة فتح'),
      run: async (token) => {
        await toggleGoogleTaskStatus(token, selectedListId, task);
        showToast(t('Google Task updated.', 'تم تحديث حالة المهمة في جوجل.'), 'success');
        await refreshTasks(token, selectedListId);
      },
    });
  };

  const requestDeleteTask = (task: GoogleTaskItem) => {
    if (!selectedListId) return;
    setPendingAction({
      title: t('Delete Google Task?', 'حذف المهمة من مهام جوجل؟'),
      description: t(
        `Are you sure you want to permanently delete "${task.title}" from Google Tasks? This cannot be undone.`,
        `هل أنت متأكد من حذف «${task.title}» نهائياً من مهام جوجل؟ لا يمكن التراجع عن هذا الإجراء.`,
      ),
      confirmLabel: t('Delete Task', 'حذف المهمة'),
      tone: 'danger',
      run: async (token) => {
        await deleteGoogleTask(token, selectedListId, task.id);
        showToast(t('Task deleted from Google Tasks.', 'تم حذف المهمة من مهام جوجل.'), 'success');
        await refreshTasks(token, selectedListId);
      },
    });
  };

  const isConnected = driveConnected && Boolean(driveAccessToken) && !needsReconnect;

  const headingByMode =
    mode === 'admin'
      ? {
          kicker: t('Google Workspace Productivity Suite · Slides · Calendar · Tasks', 'أدوات مساحة عمل جوجل · العروض · التقويم · المهام'),
          title: t('Ceremony Slides, Competition Calendar & Host Tasks', 'عروض الحفل الختامي وتقويم المسابقة ومهام الاستضافة'),
          desc: t(
            'Generate branded Google Slides decks, sync 2027 competition dates to Google Calendar, and track host school checklists directly inside Google Tasks.',
            'أنشئ عروض Google Slides الرسمية، وزامن مواعيد مسابقة 2027 في تقويم جوجل، وتابع قوائم المهام مباشرة عبر مهام جوجل.',
          ),
        }
      : mode === 'student'
        ? {
            kicker: t('Google Workspace Toolkit · Slides · Calendar · Tasks', 'أدوات جوجل للطالب · العروض · التقويم · المهام'),
            title: t('Create Your Quest Slides, Reminders & Task List', 'إنشاء عرض مهمتك وتذكيرات التقويم وقائمة مهامك'),
            desc: t(
              'Start a Newton-formatted Google Slides starter deck for your quest, add deadline reminders to Google Calendar, or sync your 5-Step Quest Roadmap to Google Tasks.',
              'ابدأ عرض Google Slides جاهز لمهمتك، وأضف تذكيرات المواعيد إلى تقويم جوجل، أو زامن خطوات مهمتك الخمس مع مهام جوجل.',
            ),
          }
        : {
            kicker: t('Google Calendar & Google Tasks · Family Visit Sync', 'تقويم جوجل ومهام جوجل · مزامنة الزيارة العائلية'),
            title: t('Sync Your Family Heritage Visit & Checklist to Google', 'زامن موعد زيارتك العائلية وقائمة التجهيز مع جوجل'),
            desc: t(
              'Schedule your QNL, NMoQ, or QNT heritage visit directly in Google Calendar, add the 29 April 2027 Grand Finale Gala, or export the 72-Hour Visit Checklist into Google Tasks.',
              'جدوِل زيارتك إلى المكتبة أو المتحف أو المسرح مباشرة في تقويم جوجل، أو أضف الحفل الختامي أو صدّر قائمة الـ 72 ساعة إلى مهام جوجل.',
            ),
          };

  const visibleTabs: Array<{ id: WorkspaceTab; label: string; icon: typeof Presentation }> =
    mode === 'visit'
      ? [
          { id: 'calendar', label: t('Google Calendar', 'تقويم جوجل'), icon: Calendar },
          { id: 'tasks', label: t('Google Tasks', 'مهام جوجل'), icon: ListTodo },
        ]
      : [
          { id: 'slides', label: t('Google Slides', 'عروض جوجل'), icon: Presentation },
          { id: 'calendar', label: t('Google Calendar', 'تقويم جوجل'), icon: Calendar },
          { id: 'tasks', label: t('Google Tasks', 'مهام جوجل'), icon: ListTodo },
        ];

  return (
    <section className="no-print bg-white border border-slate-200 rounded-2xl overflow-hidden">
      {/* Header Band */}
      <div className="bg-[#0F1D3A] text-white px-6 py-5 border-b-2 border-[#C99A2E] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#EAD7A4]">
            {headingByMode.kicker}
          </p>
          <h2 className="font-serif text-xl font-bold text-white">{headingByMode.title}</h2>
          <p className="text-xs text-slate-300 leading-relaxed">{headingByMode.desc}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {!isConnected ? (
            <GoogleSignInButton
              label={
                needsReconnect
                  ? t('Reconnect Google Workspace', 'إعادة ربط حساب جوجل')
                  : t('Sign in with Google', 'تسجيل الدخول بحساب جوجل')
              }
              disabled={signingIn}
              onClick={() => void handleConnect()}
            />
          ) : (
            <button
              type="button"
              onClick={() => void handleConnect()}
              disabled={signingIn}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#EAD7A4] border border-white/25 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{t('Refresh Google Permissions', 'تحديث أذونات جوجل')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="px-6 pt-4 border-b border-slate-200 bg-[#F8FAFC] flex items-center gap-2 overflow-x-auto">
        {visibleTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'border-[#C99A2E] text-[#0F1D3A] bg-white rounded-t-lg'
                  : 'border-transparent text-slate-600 hover:text-[#0F1D3A]'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#A87B0A]' : 'text-slate-400'}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Body */}
      <div className="p-6 space-y-5">
        {!isConnected && (
          <div className="bg-[#FAF6EC] border border-[#C99A2E]/45 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-bold text-[#0F1D3A]">
                {t(
                  'Connect your Google Account to use Slides, Calendar & Tasks',
                  'اربط حسابك في جوجل لاستخدام العروض التقديمية والتقويم والمهام',
                )}
              </p>
              <p className="text-xs text-slate-600 leading-relaxed">
                {t(
                  'Your Google access token is kept strictly in memory for this session only, and every change asks for your explicit confirmation first.',
                  'يُحفظ رمز الدخول في الذاكرة المؤقتة فقط خلال هذه الجلسة، ويُطلب تأكيدك الصريح قبل أي إنشاء أو تعديل أو حذف.',
                )}
              </p>
            </div>
            <GoogleSignInButton
              label={t('Sign in with Google', 'تسجيل الدخول بحساب جوجل')}
              disabled={signingIn}
              onClick={() => void handleConnect()}
              className="shrink-0"
            />
          </div>
        )}

        {/* ==================== TAB 1: GOOGLE SLIDES ==================== */}
        {activeTab === 'slides' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {mode === 'admin' ? (
                <>
                  <div className="border border-slate-200 rounded-xl p-5 bg-[#FCFBF7] flex flex-col justify-between gap-4">
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#A87B0A]">
                        {t('5-Slide Branded Ceremony Deck', 'عرض الحفل الختامي (5 شرائح)')}
                      </p>
                      <h3 className="font-serif text-lg font-bold text-[#0F1D3A]">
                        {t('Grand Finale & Awards Gala Deck', 'عرض الحفل الختامي وتوزيع الجوائز')}
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {t(
                          'Auto-populates Navy & Gold Newton slides with live competition stats, 3 Cultural Witnesses, QAR 10,800 Fnac awards, and current finalists/winners.',
                          'يُنشئ عرضاً رسمياً بألوان نيوتن متضمناً إحصاءات المسابقة والمعالم الثلاثة وجوائز فناك وأسماء الفائزين.',
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        requestCreateDeck(buildAdminGalaDeckSpec(), t('Gala Slides Deck', 'عرض الحفل'))
                      }
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] transition-colors cursor-pointer"
                    >
                      <Presentation className="w-4 h-4 text-[#EAD7A4]" />
                      <span>{t('Generate Gala Deck in Google Slides', 'إنشاء عرض الحفل في Google Slides')}</span>
                    </button>
                  </div>

                  <div className="border border-slate-200 rounded-xl p-5 bg-white flex flex-col justify-between gap-4">
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#A87B0A]">
                        {t('3-Slide School Assembly Deck', 'عرض الإطلاق والتوجيه (3 شرائح)')}
                      </p>
                      <h3 className="font-serif text-lg font-bold text-[#0F1D3A]">
                        {t('Campus Launch & Teacher Briefing Deck', 'عرض إطلاق المسابقة وتوجيه الفروع')}
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {t(
                          'Ready-to-present assembly slides covering registration, the 4-step student journey, 100-mark rubric, and Responsible AI policy.',
                          'شرائح جاهزة للعرض المدرسي تشرح التسجيل وخطوات المشاركة الأربع ومعايير التحكيم وسياسة الذكاء الاصطناعي.',
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        requestCreateDeck(buildCampusBriefingDeckSpec(), t('Briefing Deck', 'عرض التوجيه'))
                      }
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-[#FAF6EC] hover:border-[#C99A2E]/60 transition-colors cursor-pointer"
                    >
                      <Presentation className="w-4 h-4 text-[#A87B0A]" />
                      <span>{t('Generate Campus Briefing Deck', 'إنشاء عرض التوجيه المدرسي')}</span>
                    </button>
                  </div>
                </>
              ) : (
                <div className="md:col-span-2 border border-[#C99A2E]/45 rounded-xl p-5 bg-[#FAF6EC]/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1.5 max-w-2xl">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8C6508]">
                      {t('Pre-Structured 4-Slide Quest Starter', 'قالب عرض جاهز من 4 شرائح لمهمتك')}
                    </p>
                    <h3 className="font-serif text-lg font-bold text-[#0F1D3A]">
                      {t('Create My Heritage Quest Google Slides Deck', 'إنشاء عرض مهمتي التراثية على Google Slides')}
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {t(
                        'Automatically builds a 4-slide Newton Heritage presentation with your full name, school, Witness ID, Cultural Landmark slide, Design Process slide, and 15-mark Bibliography & AI Transparency slide.',
                        'يُنشئ تلقائياً عرضاً من 4 شرائح يحمل اسمك ومدرستك ورقم بطاقة الشاهد وشريحة المعلم الثقافي وشريحة المصادر والشفافية.',
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      requestCreateDeck(
                        buildStudentStarterDeckSpec(),
                        t('Quest Starter Deck', 'عرض المهمة'),
                      )
                    }
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] transition-colors shrink-0 cursor-pointer"
                  >
                    <Presentation className="w-4 h-4 text-[#EAD7A4]" />
                    <span>{t('Create Starter Deck', 'إنشاء العرض التقديمي')}</span>
                  </button>
                </div>
              )}
            </div>

            {lastCreatedDeck && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-emerald-950">
                  <p className="font-semibold">
                    {t('Ready in Google Slides:', 'جاهز في Google Slides:')} {lastCreatedDeck.title}
                  </p>
                  <p className="text-emerald-800 mt-0.5">
                    {lastCreatedDeck.slideCount} {t('slides formatted in Newton Heritage Navy & Gold', 'شرائح منسقة بهوية نيوتن الرسمية')}
                  </p>
                </div>
                <a
                  href={lastCreatedDeck.webViewLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900"
                >
                  <span>{t('Open in Google Slides', 'فتح في Google Slides')}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}

            {isConnected && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#0F1D3A]">
                    {t('Your Recent Google Slides Decks', 'أحدث عروض Google Slides الخاصة بك')}
                  </h4>
                  <button
                    type="button"
                    disabled={loadingSlides}
                    onClick={() => driveAccessToken && void refreshSlides(driveAccessToken)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#8C6508] hover:text-[#0F1D3A] cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingSlides ? 'animate-spin' : ''}`} />
                    <span>{t('Refresh', 'تحديث')}</span>
                  </button>
                </div>

                {recentDecks.length === 0 ? (
                  <p className="text-xs text-slate-500 bg-[#F8FAFC] border border-slate-200 rounded-lg p-4">
                    {loadingSlides
                      ? t('Loading your Google Slides presentations...', 'جارٍ تحميل عروضك التقديمية...')
                      : t('No recent presentations found yet. Generate a deck above to get started.', 'لا توجد عروض حديثة بعد. أنشئ عرضاً جديداً أعلاه للبدء.')}
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {recentDecks.map((deck) => (
                      <a
                        key={deck.id}
                        href={deck.webViewLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-3.5 rounded-xl border border-slate-200 hover:border-[#C99A2E] hover:bg-[#FCFBF7] transition-colors flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#0F1D3A] truncate" title={deck.name}>
                            {deck.name}
                          </p>
                          {deck.modifiedTime && (
                            <p className="text-[11px] text-slate-500 mt-1 font-mono">
                              {new Date(deck.modifiedTime).toLocaleDateString('en-GB', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </p>
                          )}
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-[#A87B0A] shrink-0 mt-0.5" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 2: GOOGLE CALENDAR ==================== */}
        {activeTab === 'calendar' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left: One-click Official Dates Sync */}
              <div className="lg:col-span-5 border border-[#C99A2E]/45 rounded-xl p-5 bg-[#FAF6EC]/65 flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8C6508]">
                    {t('2027 Official Milestones', 'المواعيد الرسمية لعام 2027')}
                  </p>
                  <h3 className="font-serif text-lg font-bold text-[#0F1D3A]">
                    {t('Sync Competition Dates to Google Calendar', 'مزامنة مواعيد المسابقة في تقويم جوجل')}
                  </h3>
                  <ul className="space-y-2 text-xs text-slate-700 pt-1">
                    {OFFICIAL_COMPETITION_CALENDAR_EVENTS.map((ev) => (
                      <li key={ev.summary} className="flex items-start gap-2">
                        <Calendar className="w-3.5 h-3.5 text-[#A87B0A] shrink-0 mt-0.5" />
                        <span>
                          <strong className="text-[#0F1D3A]">{ev.startDateTime.slice(0, 10)}:</strong>{' '}
                          {ev.summary.replace('The Witnesses 2027 — ', '')}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={requestSyncOfficialCalendar}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] transition-colors cursor-pointer"
                >
                  <Calendar className="w-4 h-4 text-[#EAD7A4]" />
                  <span>{t('Add All 3 Official Dates', 'إضافة المواعيد الثلاثة للتقويم')}</span>
                </button>
              </div>

              {/* Right: Schedule Family Landmark Visit OR Custom Admin Event */}
              <div className="lg:col-span-7 border border-slate-200 rounded-xl p-5 bg-white space-y-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#A87B0A]">
                    {mode === 'admin'
                      ? t('Schedule Competition Event', 'جدولة فعالية أو بروفة')
                      : t('Family Heritage Fieldwork', 'زيارة المعالم التراثية')}
                  </p>
                  <h3 className="font-serif text-lg font-bold text-[#0F1D3A]">
                    {mode === 'admin'
                      ? t('Add Judging or Rehearsal Event to Calendar', 'إضافة اجتماع تحكيم أو بروفة إلى التقويم')
                      : t('Schedule a QNL, NMoQ, or QNT Visit', 'جدولة زيارة إلى المكتبة أو المتحف أو المسرح')}
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {mode === 'admin' ? (
                    <div className="sm:col-span-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                          {t('Event Title *', 'عنوان الحدث *')}
                        </label>
                        <input
                          type="text"
                          value={customEventTitle}
                          onChange={(e) => setCustomEventTitle(e.target.value)}
                          placeholder={t('e.g. Cross-Campus Judging Moderation', 'مثال: اجتماع لجنة التحكيم')}
                          className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                          {t('Location', 'الموقع')}
                        </label>
                        <input
                          type="text"
                          value={customEventLocation}
                          onChange={(e) => setCustomEventLocation(e.target.value)}
                          className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        {t('Cultural Witness', 'المعلم الثقافي')}
                      </label>
                      <select
                        value={visitLandmark}
                        onChange={(e) => setVisitLandmark(e.target.value as WitnessCode)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="QNL">Qatar National Library (QNL)</option>
                        <option value="NMoQ">National Museum of Qatar (NMoQ)</option>
                        <option value="QNT">Qatar National Theatre (QNT)</option>
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                      {t('Date', 'التاريخ')}
                    </label>
                    <input
                      type="date"
                      value={visitDate}
                      onChange={(e) => setVisitDate(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                      {t('Start Time (Doha)', 'وقت البدء (الدوحة)')}
                    </label>
                    <input
                      type="time"
                      value={visitStartTime}
                      onChange={(e) => setVisitStartTime(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={
                      mode === 'admin' ? requestAddCustomCalendarEvent : requestScheduleFamilyVisit
                    }
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0F1D3A] bg-[#FAF6EC] border border-[#C99A2E]/60 rounded-lg hover:bg-[#F3E9CE] transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#8C6508]" />
                    <span>
                      {mode === 'admin'
                        ? t('Create Calendar Event', 'إضافة الحدث للتقويم')
                        : t('Add Family Visit to Calendar', 'جدولة الزيارة في التقويم')}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {isConnected && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#0F1D3A]">
                    {t('Your Upcoming Google Calendar Events', 'أحداثك القادمة في تقويم جوجل')}
                  </h4>
                  <button
                    type="button"
                    disabled={loadingCalendar}
                    onClick={() => driveAccessToken && void refreshCalendar(driveAccessToken)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#8C6508] hover:text-[#0F1D3A] cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingCalendar ? 'animate-spin' : ''}`} />
                    <span>{t('Refresh', 'تحديث')}</span>
                  </button>
                </div>

                {calendarEvents.length === 0 ? (
                  <p className="text-xs text-slate-500 bg-[#F8FAFC] border border-slate-200 rounded-lg p-4">
                    {loadingCalendar
                      ? t('Loading upcoming events...', 'جارٍ تحميل الأحداث القادمة...')
                      : t('No upcoming events returned from your primary Google Calendar.', 'لا توجد أحداث قادمة حالياً في تقويم جوجل.')}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden bg-white">
                    {calendarEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#0F1D3A] truncate">{ev.summary}</p>
                          <p className="text-[11px] text-slate-500 mt-0.5 font-mono">
                            {formatEventTime(ev)}
                            {ev.location ? ` · ${ev.location}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {ev.htmlLink && (
                            <a
                              href={ev.htmlLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#8C6508] hover:text-[#0F1D3A] p-1"
                              title={t('Open in Google Calendar', 'فتح في تقويم جوجل')}
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => requestDeleteCalendarEvent(ev)}
                            className="text-slate-400 hover:text-red-700 p-1 cursor-pointer"
                            title={t('Delete event', 'حذف الحدث')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 3: GOOGLE TASKS ==================== */}
        {activeTab === 'tasks' && (
          <div className="space-y-5">
            <div className="bg-[#FAF6EC]/70 border border-[#C99A2E]/45 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8C6508]">
                  {mode === 'admin'
                    ? t('Host School Operations Sync', 'مزامنة مهام الاستضافة')
                    : mode === 'student'
                      ? t('5-Step Quest Roadmap Sync', 'مزامنة خارطة خطوات المهمة')
                      : t('72-Hour Family Visit Checklist Sync', 'مزامنة قائمة الـ 72 ساعة')}
                </p>
                <h3 className="font-serif text-lg font-bold text-[#0F1D3A]">
                  {mode === 'admin'
                    ? t('Export NIS-WESTBAY & NIA-LUSAIL Host Checklist to Google Tasks', 'تصدير قائمة مهام الاستضافة إلى مهام جوجل')
                    : mode === 'student'
                      ? t('Send My 5-Step Quest Roadmap to Google Tasks', 'إرسال خطوات مهمتي الخمس إلى مهام جوجل')
                      : t('Export 72-Hour Family Visit Checklist to Google Tasks', 'تصدير قائمة تجهيز الزيارة إلى مهام جوجل')}
                </h3>
                <p className="text-xs text-slate-600">
                  {t(
                    'Creates a dedicated Witnesses task list in Google Tasks so you can tick off milestones on phone or desktop.',
                    'يُنشئ قائمة مهام مخصصة في تطبيق Google Tasks لتتمكن من متابعة الإنجاز من الهاتف أو الحاسوب.',
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={requestSyncPresetTasks}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] transition-colors shrink-0 cursor-pointer"
              >
                <CheckSquare className="w-4 h-4 text-[#EAD7A4]" />
                <span>{t('Sync Checklist to Google Tasks', 'مزامنة مع مهام جوجل')}</span>
              </button>
            </div>

            {isConnected && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-semibold text-[#0F1D3A]">
                      {t('Task List:', 'قائمة المهام:')}
                    </label>
                    <select
                      value={selectedListId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setSelectedListId(nextId);
                        if (driveAccessToken && nextId) {
                          void refreshTasks(driveAccessToken, nextId);
                        }
                      }}
                      className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white"
                    >
                      {taskLists.map((list) => (
                        <option key={list.id} value={list.id}>
                          {list.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    disabled={loadingTasks}
                    onClick={() => driveAccessToken && void refreshTasks(driveAccessToken)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#8C6508] hover:text-[#0F1D3A] cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingTasks ? 'animate-spin' : ''}`} />
                    <span>{t('Refresh', 'تحديث')}</span>
                  </button>
                </div>

                {/* Add New Task Row */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <input
                    type="text"
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    placeholder={t('New Google Task title...', 'عنوان مهمة جديدة...')}
                    className="sm:col-span-5 px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    value={newTaskNotes}
                    onChange={(e) => setNewTaskNotes(e.target.value)}
                    placeholder={t('Optional notes...', 'ملاحظات اختيارية...')}
                    className="sm:col-span-5 px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={requestAddCustomTask}
                    className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#EAD7A4]" />
                    <span>{t('Add', 'إضافة')}</span>
                  </button>
                </div>

                {tasks.length === 0 ? (
                  <p className="text-xs text-slate-500 bg-[#F8FAFC] border border-slate-200 rounded-lg p-4">
                    {loadingTasks
                      ? t('Loading tasks from Google Tasks...', 'جارٍ تحميل المهام من جوجل...')
                      : t('No tasks in this list yet. Use the sync button or add a task above.', 'لا توجد مهام في هذه القائمة بعد.')}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden bg-white">
                    {tasks.map((task) => {
                      const done = task.status === 'completed';
                      return (
                        <div
                          key={task.id}
                          className="px-4 py-3 flex items-start justify-between gap-3 text-xs"
                        >
                          <button
                            type="button"
                            onClick={() => requestToggleTask(task)}
                            className="flex items-start gap-3 text-start flex-1 min-w-0 cursor-pointer"
                          >
                            <span
                              className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                done
                                  ? 'bg-[#0F1D3A] border-[#0F1D3A] text-[#EAD7A4]'
                                  : 'border-slate-300 bg-white text-transparent'
                              }`}
                            >
                              <Check className="w-3 h-3" />
                            </span>
                            <span className="min-w-0">
                              <span
                                className={`block font-semibold ${
                                  done ? 'line-through text-slate-400' : 'text-[#0F1D3A]'
                                }`}
                              >
                                {task.title}
                              </span>
                              {task.notes && (
                                <span className="block text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                                  {task.notes}
                                </span>
                              )}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => requestDeleteTask(task)}
                            className="text-slate-400 hover:text-red-700 p-1 shrink-0 cursor-pointer"
                            title={t('Delete task', 'حذف المهمة')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Mandatory Explicit User Confirmation Dialog for all Workspace Mutations */}
      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={pendingAction?.title || ''}
        description={pendingAction?.description || ''}
        items={pendingAction?.items}
        confirmLabel={pendingAction?.confirmLabel || t('Confirm', 'تأكيد')}
        cancelLabel={t('Cancel', 'إلغاء')}
        tone={pendingAction?.tone || 'primary'}
        busy={actionBusy}
        onConfirm={() => void executeConfirmedAction()}
        onCancel={() => {
          if (!actionBusy) setPendingAction(null);
        }}
      />
    </section>
  );
}
