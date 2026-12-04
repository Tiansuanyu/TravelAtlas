import type { AtlasEvent } from '../catalog';

export type EventWindow = 'today' | 'trip' | 'next3days' | 'endingSoon' | { from: string; to: string };

const dayMs = 24 * 60 * 60 * 1000;

function seoulMidnight(date: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN;
  const midnight = Date.parse(date + 'T00:00:00+09:00');
  return Number.isFinite(midnight) && new Date(midnight + 9 * 3600_000).toISOString().slice(0, 10) === date
    ? midnight
    : NaN;
}

export function eventsIn(
  events: AtlasEvent[],
  w: EventWindow,
  now: Date,
  tz: 'Asia/Seoul',
  trip?: { start: string; end: string },
): AtlasEvent[] {
  if (!Number.isFinite(now.getTime())) return [];
  const today = seoulMidnight(new Intl.DateTimeFormat('sv-SE', { timeZone: tz, dateStyle: 'short' }).format(now));
  let from = today;
  let to = today + dayMs;
  if (typeof w === 'object' || w === 'trip') {
    const range = typeof w === 'object' ? w : trip && { from: trip.start, to: trip.end };
    if (!range) return [];
    from = seoulMidnight(range.from);
    to = seoulMidnight(range.to) + dayMs;
  } else if (w === 'next3days' || w === 'endingSoon') {
    to = today + 3 * dayMs;
    if (w === 'endingSoon') from = now.getTime();
  }
  if (!(from < to)) return [];

  return events.filter((event) => {
    if (event.status === 'cancelled') return false;
    const exceptions = (event.exceptions ?? []).map(({ date }) => seoulMidnight(date)).sort((a, b) => a - b);
    let lastEnd = -Infinity;
    let overlaps = false;
    for (const session of event.sessions) {
      const start = Date.parse(session.start);
      let end = Date.parse(session.end);
      if (!(start < end)) continue;
      // An exception suppresses only the part of a session on that Seoul calendar day.
      for (const day of [...exceptions].reverse()) {
        if (day < end && end <= day + dayMs) end = day;
      }
      if (end <= start) continue;
      lastEnd = Math.max(lastEnd, end);
      let candidate = Math.max(from, start);
      const limit = Math.min(to, end);
      for (const day of exceptions) {
        if (day <= candidate && candidate < day + dayMs) candidate = day + dayMs;
      }
      overlaps ||= candidate < limit;
    }
    return overlaps && (w !== 'endingSoon' || lastEnd <= to);
  });
}
