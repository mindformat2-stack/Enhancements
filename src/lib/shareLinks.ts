import type { CategoryName, KeyStage, WitnessCode } from '../data/competitionData';
import type { GalaHubTab, PortalView } from '../types/portal';

export interface ShareLinkParams {
  view?: PortalView;
  tab?: GalaHubTab;
  ks?: KeyStage | 'ALL';
  skill?: CategoryName | 'ALL';
  landmark?: WitnessCode | 'ALL';
  quest?: string;
  mode?: 'signin' | 'signup';
}

const VALID_VIEWS: PortalView[] = [
  'hub',
  'student',
  'quests',
  'gala',
  'parents',
  'resources',
  'faculty',
  'admin',
  'teacher',
  'judge',
];

const VALID_KS: KeyStage[] = ['KS1', 'KS2', 'KS3', 'KS4'];
const VALID_SKILLS: CategoryName[] = ['Graphic Design', 'Presentation', 'Programming'];
const VALID_LANDMARKS: WitnessCode[] = ['QNL', 'NMoQ', 'QNT'];
const VALID_GALA_TABS: GalaHubTab[] = ['visit', 'programme', 'showcase'];

/**
 * Builds a clean, shareable direct URL for emails, WhatsApp, and Google Classroom.
 */
export function buildShareUrl(params: ShareLinkParams): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';

  if (params.view && params.view !== 'hub') {
    url.searchParams.set('view', params.view);
  }
  if (params.view === 'gala' && params.tab && params.tab !== 'visit') {
    url.searchParams.set('tab', params.tab);
  }
  if (params.view === 'quests') {
    if (params.ks && params.ks !== 'ALL') url.searchParams.set('ks', params.ks);
    if (params.skill && params.skill !== 'ALL') url.searchParams.set('skill', params.skill);
    if (params.landmark && params.landmark !== 'ALL') url.searchParams.set('landmark', params.landmark);
    if (params.quest) url.searchParams.set('quest', params.quest);
  }
  if (params.view === 'student' && params.mode) {
    url.searchParams.set('auth', params.mode);
  }
  return url.toString();
}

/**
 * Updates the browser address bar silently without creating noisy history entries
 * or clobbering active password-reset query links.
 */
export function syncPortalUrl(params: ShareLinkParams): void {
  const current = new URLSearchParams(window.location.search);
  if (current.get('mode') === 'resetPassword' || current.get('mode') === 'vaultReset') {
    return;
  }
  const nextUrl = buildShareUrl(params);
  if (nextUrl !== window.location.href) {
    window.history.replaceState({}, '', nextUrl);
  }
}

/**
 * Parses deep-link query params on initial page load.
 */
export function parsePortalUrl(): {
  view: PortalView;
  galaTab: GalaHubTab;
  ks: KeyStage | 'ALL';
  skill: CategoryName | 'ALL';
  landmark: WitnessCode | 'ALL';
  questId: string | null;
  studentAuthMode: 'signin' | 'signup';
} {
  const params = new URLSearchParams(window.location.search);
  const rawView = params.get('view') as PortalView | null;
  const view: PortalView = rawView && VALID_VIEWS.includes(rawView) ? rawView : 'hub';

  const rawTab = params.get('tab') as GalaHubTab | null;
  const galaTab: GalaHubTab = rawTab && VALID_GALA_TABS.includes(rawTab) ? rawTab : 'visit';

  const rawKs = params.get('ks') as KeyStage | null;
  const ks: KeyStage | 'ALL' = rawKs && VALID_KS.includes(rawKs) ? rawKs : 'ALL';

  const rawSkill = params.get('skill') as CategoryName | null;
  const skill: CategoryName | 'ALL' = rawSkill && VALID_SKILLS.includes(rawSkill) ? rawSkill : 'ALL';

  const rawLandmark = params.get('landmark') as WitnessCode | null;
  const landmark: WitnessCode | 'ALL' =
    rawLandmark && VALID_LANDMARKS.includes(rawLandmark) ? rawLandmark : 'ALL';

  const rawQuest = params.get('quest')?.trim() || null;
  const rawAuth = params.get('auth');
  const studentAuthMode: 'signin' | 'signup' = rawAuth === 'signin' ? 'signin' : 'signup';

  return { view, galaTab, ks, skill, landmark, questId: rawQuest, studentAuthMode };
}
