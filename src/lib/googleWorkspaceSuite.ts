/**
 * Client-side Google Workspace API helpers for Google Slides, Google Tasks,
 * and Google Calendar — tailored for "The Witnesses: The 5th Annual Computing Competition".
 *
 * Uses the in-memory OAuth access token obtained via Firebase Auth (GoogleAuthProvider).
 * All mutating or destructive operations MUST be confirmed by the user in UI before calling.
 */

export interface SlideDeckSpec {
  title: string;
  subtitle?: string;
  slides: Array<{
    kicker: string;
    heading: string;
    bullets: string[];
    footerNote?: string;
    darkTheme?: boolean;
  }>;
}

export interface CreatedSlideDeck {
  presentationId: string;
  title: string;
  webViewLink: string;
  slideCount: number;
}

export interface RecentSlideDeck {
  id: string;
  name: string;
  webViewLink: string;
  modifiedTime?: string;
}

export interface CalendarEventItem {
  id: string;
  summary: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  start: { dateTime?: string; date?: string; timeZone?: string };
  end: { dateTime?: string; date?: string; timeZone?: string };
}

export interface CreateCalendarEventInput {
  summary: string;
  description: string;
  location: string;
  startDateTime: string; // ISO-8601 e.g. 2027-04-29T09:00:00+03:00
  endDateTime: string;
  timeZone?: string;
}

export interface GoogleTaskListItem {
  id: string;
  title: string;
  updated?: string;
}

export interface GoogleTaskItem {
  id: string;
  title: string;
  notes?: string;
  status: 'needsAction' | 'completed';
  due?: string;
  updated?: string;
}

const DOHA_TZ = 'Asia/Qatar';

// Newton Heritage Navy & Warm Museum Gold in Slides RGB (0..1)
const NAVY_RGB = { red: 0.059, green: 0.114, blue: 0.227 }; // #0F1D3A
const GOLD_RGB = { red: 0.788, green: 0.604, blue: 0.18 }; // #C99A2E
const SOFT_GOLD_RGB = { red: 0.918, green: 0.843, blue: 0.643 }; // #EAD7A4
const IVORY_RGB = { red: 0.988, green: 0.98, blue: 0.957 }; // #FCFBF4
const WHITE_RGB = { red: 1, green: 1, blue: 1 };
const SLATE_RGB = { red: 0.278, green: 0.333, blue: 0.412 }; // #475569
const LIGHT_SLATE_RGB = { red: 0.82, green: 0.855, blue: 0.902 };

async function workspaceJsonFetch<T>(
  url: string,
  accessToken: string,
  init: RequestInit = {},
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
  });

  if (res.status === 401 || res.status === 403) {
    const errBody = await res.text().catch(() => '');
    throw new Error(
      `GOOGLE_AUTH_SCOPE_ERROR (${res.status}): Please reconnect Google Workspace to grant Slides, Tasks, and Calendar permissions. ${errBody}`,
    );
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Google Workspace API error (${res.status}): ${errText || res.statusText}`);
  }

  if (res.status === 204) {
    return {} as T;
  }

  const text = await res.text();
  return (text ? JSON.parse(text) : {}) as T;
}

/* ============================================================================
 * 1. GOOGLE SLIDES API (slides.googleapis.com/v1)
 * ========================================================================== */

/**
 * Lists recent Google Slides presentations accessible in the user's Google Drive.
 */
export async function listRecentPresentations(
  accessToken: string,
  pageSize = 8,
): Promise<RecentSlideDeck[]> {
  const q = encodeURIComponent(
    "mimeType='application/vnd.google-apps.presentation' and trashed=false",
  );
  const fields = encodeURIComponent('files(id,name,webViewLink,modifiedTime)');
  const url = `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime%20desc&pageSize=${pageSize}&fields=${fields}`;
  const data = await workspaceJsonFetch<{ files?: RecentSlideDeck[] }>(url, accessToken);
  return data.files ?? [];
}

/**
 * Creates a branded Newton Heritage Navy & Gold Google Slides presentation
 * using Slides API v1 create + batchUpdate.
 */
export async function createBrandedSlideDeck(
  accessToken: string,
  spec: SlideDeckSpec,
): Promise<CreatedSlideDeck> {
  // 1. Create empty presentation
  const created = await workspaceJsonFetch<{
    presentationId: string;
    title: string;
    slides?: Array<{ objectId: string }>;
  }>('https://slides.googleapis.com/v1/presentations', accessToken, {
    method: 'POST',
    body: JSON.stringify({ title: spec.title }),
  });

  const presentationId = created.presentationId;
  const defaultSlideId = created.slides?.[0]?.objectId;

  const requests: Record<string, unknown>[] = [];

  // Delete initial blank placeholder slide once we create our structured slides
  spec.slides.forEach((slide, idx) => {
    const slideId = `witness_slide_${idx}_${Date.now().toString(36)}`;
    const barId = `${slideId}_bar`;
    const kickerId = `${slideId}_kicker`;
    const titleId = `${slideId}_title`;
    const bodyId = `${slideId}_body`;
    const footerId = `${slideId}_footer`;
    const isDark = Boolean(slide.darkTheme);

    // Create BLANK slide
    requests.push({
      createSlide: {
        objectId: slideId,
        insertionIndex: idx,
        slideLayoutReference: { predefinedLayout: 'BLANK' },
      },
    });

    // Slide background color
    requests.push({
      updatePageProperties: {
        objectId: slideId,
        pageProperties: {
          pageBackgroundFill: {
            solidFill: {
              color: { rgbColor: isDark ? NAVY_RGB : IVORY_RGB },
            },
          },
        },
        fields: 'pageBackgroundFill.solidFill.color',
      },
    });

    // Top gold ceremonial accent bar
    requests.push({
      createShape: {
        objectId: barId,
        shapeType: 'RECTANGLE',
        elementProperties: {
          pageObjectId: slideId,
          size: {
            width: { magnitude: 720, unit: 'PT' },
            height: { magnitude: 6, unit: 'PT' },
          },
          transform: {
            scaleX: 1,
            scaleY: 1,
            translateX: 0,
            translateY: 0,
            unit: 'PT',
          },
        },
      },
    });
    requests.push({
      updateShapeProperties: {
        objectId: barId,
        shapeProperties: {
          shapeBackgroundFill: { solidFill: { color: { rgbColor: GOLD_RGB } } },
          outline: { propertyState: 'NOT_RENDERED' },
        },
        fields: 'shapeBackgroundFill.solidFill.color,outline.propertyState',
      },
    });

    // Kicker text box
    requests.push({
      createShape: {
        objectId: kickerId,
        shapeType: 'TEXT_BOX',
        elementProperties: {
          pageObjectId: slideId,
          size: {
            width: { magnitude: 620, unit: 'PT' },
            height: { magnitude: 24, unit: 'PT' },
          },
          transform: { scaleX: 1, scaleY: 1, translateX: 50, translateY: 34, unit: 'PT' },
        },
      },
    });
    requests.push({
      insertText: { objectId: kickerId, insertionIndex: 0, text: slide.kicker.toUpperCase() },
    });
    requests.push({
      updateTextStyle: {
        objectId: kickerId,
        style: {
          fontFamily: 'Montserrat',
          fontSize: { magnitude: 10, unit: 'PT' },
          bold: true,
          foregroundColor: { opaqueColor: { rgbColor: isDark ? SOFT_GOLD_RGB : GOLD_RGB } },
        },
        fields: 'fontFamily,fontSize,bold,foregroundColor',
      },
    });

    // Main heading text box
    requests.push({
      createShape: {
        objectId: titleId,
        shapeType: 'TEXT_BOX',
        elementProperties: {
          pageObjectId: slideId,
          size: {
            width: { magnitude: 620, unit: 'PT' },
            height: { magnitude: idx === 0 ? 86 : 64, unit: 'PT' },
          },
          transform: {
            scaleX: 1,
            scaleY: 1,
            translateX: 50,
            translateY: idx === 0 ? 78 : 62,
            unit: 'PT',
          },
        },
      },
    });
    requests.push({
      insertText: { objectId: titleId, insertionIndex: 0, text: slide.heading },
    });
    requests.push({
      updateTextStyle: {
        objectId: titleId,
        style: {
          fontFamily: 'Georgia',
          fontSize: { magnitude: idx === 0 ? 32 : 24, unit: 'PT' },
          bold: true,
          foregroundColor: { opaqueColor: { rgbColor: isDark ? WHITE_RGB : NAVY_RGB } },
        },
        fields: 'fontFamily,fontSize,bold,foregroundColor',
      },
    });

    // Body bullets text box
    if (slide.bullets.length > 0) {
      const bodyText = slide.bullets.map((b) => `•  ${b}`).join('\n');
      requests.push({
        createShape: {
          objectId: bodyId,
          shapeType: 'TEXT_BOX',
          elementProperties: {
            pageObjectId: slideId,
            size: {
              width: { magnitude: 620, unit: 'PT' },
              height: { magnitude: idx === 0 ? 150 : 210, unit: 'PT' },
            },
            transform: {
              scaleX: 1,
              scaleY: 1,
              translateX: 50,
              translateY: idx === 0 ? 182 : 136,
              unit: 'PT',
            },
          },
        },
      });
      requests.push({
        insertText: { objectId: bodyId, insertionIndex: 0, text: bodyText },
      });
      requests.push({
        updateTextStyle: {
          objectId: bodyId,
          style: {
            fontFamily: 'Inter',
            fontSize: { magnitude: idx === 0 ? 15 : 14, unit: 'PT' },
            foregroundColor: {
              opaqueColor: { rgbColor: isDark ? LIGHT_SLATE_RGB : SLATE_RGB },
            },
          },
          fields: 'fontFamily,fontSize,foregroundColor',
        },
      });
      requests.push({
        updateParagraphStyle: {
          objectId: bodyId,
          style: {
            lineSpacing: 138,
            spaceBelow: { magnitude: 8, unit: 'PT' },
          },
          fields: 'lineSpacing,spaceBelow',
        },
      });
    }

    // Footer text box
    const footerText =
      slide.footerNote ||
      'The Witnesses: The 5th Annual Computing Competition · Hosted by Newton International School West Bay';
    requests.push({
      createShape: {
        objectId: footerId,
        shapeType: 'TEXT_BOX',
        elementProperties: {
          pageObjectId: slideId,
          size: {
            width: { magnitude: 620, unit: 'PT' },
            height: { magnitude: 22, unit: 'PT' },
          },
          transform: { scaleX: 1, scaleY: 1, translateX: 50, translateY: 368, unit: 'PT' },
        },
      },
    });
    requests.push({
      insertText: { objectId: footerId, insertionIndex: 0, text: footerText },
    });
    requests.push({
      updateTextStyle: {
        objectId: footerId,
        style: {
          fontFamily: 'Inter',
          fontSize: { magnitude: 9, unit: 'PT' },
          foregroundColor: {
            opaqueColor: { rgbColor: isDark ? SOFT_GOLD_RGB : SLATE_RGB },
          },
        },
        fields: 'fontFamily,fontSize,foregroundColor',
      },
    });
  });

  if (defaultSlideId) {
    requests.push({ deleteObject: { objectId: defaultSlideId } });
  }

  await workspaceJsonFetch(
    `https://slides.googleapis.com/v1/presentations/${encodeURIComponent(presentationId)}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ requests }),
    },
  );

  return {
    presentationId,
    title: spec.title,
    webViewLink: `https://docs.google.com/presentation/d/${presentationId}/edit`,
    slideCount: spec.slides.length,
  };
}

/* ============================================================================
 * 2. GOOGLE CALENDAR API (calendar.googleapis.com/calendar/v3)
 * ========================================================================== */

/**
 * Lists upcoming events from the user's primary Google Calendar.
 */
export async function listUpcomingCalendarEvents(
  accessToken: string,
  maxResults = 12,
): Promise<CalendarEventItem[]> {
  const timeMin = encodeURIComponent(new Date().toISOString());
  const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${timeMin}&singleEvents=true&orderBy=startTime&maxResults=${maxResults}`;
  const data = await workspaceJsonFetch<{ items?: CalendarEventItem[] }>(url, accessToken);
  return data.items ?? [];
}

/**
 * Creates a real event on the user's primary Google Calendar.
 */
export async function createCalendarEvent(
  accessToken: string,
  input: CreateCalendarEventInput,
): Promise<CalendarEventItem> {
  const tz = input.timeZone || DOHA_TZ;
  return workspaceJsonFetch<CalendarEventItem>(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        summary: input.summary,
        description: input.description,
        location: input.location,
        start: { dateTime: input.startDateTime, timeZone: tz },
        end: { dateTime: input.endDateTime, timeZone: tz },
        reminders: {
          useDefault: false,
          overrides: [
            { method: 'popup', minutes: 1440 }, // 24 hours before
            { method: 'popup', minutes: 60 },   // 1 hour before
          ],
        },
      }),
    },
  );
}

/**
 * Permanently deletes an event from the user's primary Google Calendar.
 */
export async function deleteCalendarEvent(
  accessToken: string,
  eventId: string,
): Promise<void> {
  await workspaceJsonFetch<void>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
    accessToken,
    { method: 'DELETE' },
  );
}

/* ============================================================================
 * 3. GOOGLE TASKS API (tasks.googleapis.com/tasks/v1)
 * ========================================================================== */

export const DEFAULT_WITNESSES_TASKLIST_TITLE = 'The Witnesses 2027 — Competition';

/**
 * Lists all Google Task lists owned by the signed-in user.
 */
export async function listGoogleTaskLists(
  accessToken: string,
): Promise<GoogleTaskListItem[]> {
  const data = await workspaceJsonFetch<{ items?: GoogleTaskListItem[] }>(
    'https://tasks.googleapis.com/tasks/v1/users/@me/lists?maxResults=30',
    accessToken,
  );
  return data.items ?? [];
}

/**
 * Finds or creates a dedicated Google Task list by title.
 */
export async function ensureGoogleTaskList(
  accessToken: string,
  listTitle = DEFAULT_WITNESSES_TASKLIST_TITLE,
): Promise<GoogleTaskListItem> {
  const lists = await listGoogleTaskLists(accessToken);
  const existing = lists.find(
    (l) => l.title.trim().toLowerCase() === listTitle.trim().toLowerCase(),
  );
  if (existing) return existing;

  return workspaceJsonFetch<GoogleTaskListItem>(
    'https://tasks.googleapis.com/tasks/v1/users/@me/lists',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ title: listTitle }),
    },
  );
}

/**
 * Lists tasks inside a specific Google Task list.
 */
export async function listGoogleTasks(
  accessToken: string,
  taskListId: string,
): Promise<GoogleTaskItem[]> {
  const url = `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(taskListId)}/tasks?showCompleted=true&showHidden=true&maxResults=50`;
  const data = await workspaceJsonFetch<{ items?: GoogleTaskItem[] }>(url, accessToken);
  return data.items ?? [];
}

/**
 * Creates a task inside a specific Google Task list.
 */
export async function createGoogleTask(
  accessToken: string,
  taskListId: string,
  input: { title: string; notes?: string; dueIso?: string },
): Promise<GoogleTaskItem> {
  const payload: Record<string, string> = {
    title: input.title.trim(),
  };
  if (input.notes?.trim()) payload.notes = input.notes.trim();
  if (input.dueIso) payload.due = input.dueIso;

  return workspaceJsonFetch<GoogleTaskItem>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(taskListId)}/tasks`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

/**
 * Toggles a Google Task between 'needsAction' and 'completed'.
 */
export async function toggleGoogleTaskStatus(
  accessToken: string,
  taskListId: string,
  task: GoogleTaskItem,
): Promise<GoogleTaskItem> {
  const nextStatus: 'needsAction' | 'completed' =
    task.status === 'completed' ? 'needsAction' : 'completed';
  return workspaceJsonFetch<GoogleTaskItem>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(taskListId)}/tasks/${encodeURIComponent(task.id)}`,
    accessToken,
    {
      method: 'PATCH',
      body: JSON.stringify({
        status: nextStatus,
        completed: nextStatus === 'completed' ? new Date().toISOString() : null,
      }),
    },
  );
}

/**
 * Deletes a task from a Google Task list.
 */
export async function deleteGoogleTask(
  accessToken: string,
  taskListId: string,
  taskId: string,
): Promise<void> {
  await workspaceJsonFetch<void>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(taskListId)}/tasks/${encodeURIComponent(taskId)}`,
    accessToken,
    { method: 'DELETE' },
  );
}

/* ============================================================================
 * 4. COMPETITION-SPECIFIC PRESET BUILDERS
 * ========================================================================== */

export const OFFICIAL_COMPETITION_CALENDAR_EVENTS: CreateCalendarEventInput[] = [
  {
    summary: 'The Witnesses 2027 — Official Competition Launch',
    description:
      'Launch of The 5th Annual Computing Competition across all 10 Newton Group Schools in Qatar. Student Hub registration and 54 Heritage Quests open.',
    location: 'All 10 Newton Group Schools, Doha, Qatar',
    startDateTime: '2027-01-12T08:00:00+03:00',
    endDateTime: '2027-01-12T10:00:00+03:00',
  },
  {
    summary: 'The Witnesses 2027 — Project Submission Freeze Deadline',
    description:
      'Final deadline (23:59 GMT+3) for uploading digital artefacts, Reflection Logbooks (15 marks), and Programming walkthrough videos (Cats 5, 7, 9).',
    location: 'Online via The Witnesses Student Hub',
    startDateTime: '2027-04-08T22:00:00+03:00',
    endDateTime: '2027-04-08T23:59:00+03:00',
  },
  {
    summary: 'The Witnesses 2027 — Grand Finale & Awards Gala',
    description:
      'The 5th Annual Computing Competition Grand Finale & Awards Ceremony. 27 Fnac Qatar Gift Vouchers (QAR 10,800), Certificates of Excellence, and Engraved Crystal Shields. Doors open at 08:30 AM.',
    location: 'Newton International Academy Lusail Auditorium, Lusail, Qatar',
    startDateTime: '2027-04-29T09:00:00+03:00',
    endDateTime: '2027-04-29T11:00:00+03:00',
  },
];
