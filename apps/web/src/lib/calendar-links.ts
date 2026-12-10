/**
 * "Add to calendar" links for interview emails. Each opens the calendar's own
 * new-event page filled in, so the candidate saves it with one click.
 */
export interface CalendarEvent {
  title: string;
  start: Date;
  durationMinutes: number;
  details?: string;
  location?: string;
}

export interface CalendarLinks {
  google: string;
  outlook: string;
  outlookPersonal: string;
}

/** 2026-12-13T07:00:00.000Z → 20261213T070000Z, the form Google Calendar reads */
function googleStamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

export function buildCalendarLinks(event: CalendarEvent): CalendarLinks {
  const end = new Date(event.start.getTime() + event.durationMinutes * 60 * 1000);

  const google = new URLSearchParams({
    action: "TEMPLATE",
    text: event.title,
    dates: `${googleStamp(event.start)}/${googleStamp(end)}`,
    ...(event.details ? { details: event.details } : {}),
    ...(event.location ? { location: event.location } : {}),
  });

  // Outlook takes ISO times; work/school accounts use office.com, personal ones outlook.live.com
  const outlook = new URLSearchParams({
    path: "/calendar/action/compose",
    rru: "addevent",
    subject: event.title,
    startdt: event.start.toISOString(),
    enddt: end.toISOString(),
    ...(event.details ? { body: event.details } : {}),
    ...(event.location ? { location: event.location } : {}),
  });

  return {
    google: `https://calendar.google.com/calendar/render?${google.toString()}`,
    outlook: `https://outlook.office.com/calendar/0/deeplink/compose?${outlook.toString()}`,
    outlookPersonal: `https://outlook.live.com/calendar/0/deeplink/compose?${outlook.toString()}`,
  };
}
