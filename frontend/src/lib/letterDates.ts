/** The exact dates in a letter, and a calendar file for one of them. Plain rules for English, no AI. */
import { DAYS, isDay, MONTHS } from './clashes';

export interface LetterDate { line: number; day: string; /** HH:MM, or empty when no time was given. */ time: string; /** Set when the weekday does not fit the date. */ odd: string }

const MONTH = MONTHS.map((m) => `${m[0].toUpperCase()}${m.slice(1, 3)}(?:${m.slice(3)})?`).join('|');
const WEEKDAY = `(?:(${DAYS.map((d) => `[${d[0]}${d[0].toUpperCase()}]${d.slice(1)}`).join('|')}),?\\s+(?:the\\s+)?)?`;
const DATE = new RegExp(`${WEEKDAY}\\b(?:(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH})|(${MONTH})\\s+(\\d{1,2})(?:st|nd|rd|th)?)\\b(?:,?\\s+(\\d{4})\\b)?`, 'g');
const TIME = /\b(\d{1,2})(?:[:.](\d\d))?\s*([ap])\.?m\b|\b(\d{1,2}):(\d\d)\b/i;
const two = (n: number) => String(n).padStart(2, '0');
export const longDate = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(',', '');

export function datesIn(lines: string[], today: string): LetterDate[] {
  return lines.flatMap((text, line) => {
    const found = [...text.matchAll(DATE)].flatMap((m): LetterDate[] => {
      const [, weekday, d1, m1, m2, d2, year] = m;
      const rest = `${two(MONTHS.findIndex((x) => x.startsWith((m1 ?? m2).toLowerCase().slice(0, 3))) + 1)}-${two(Number(d1 ?? d2))}`;
      const now = Number(today.slice(0, 4));
      const day = (year ? [Number(year)] : [now, now + 1]).map((y) => `${y}-${rest}`).find((d) => isDay(d) && d >= today);
      // "Our letter of 20 December", read in January, is not about next December.
      if (day && !year && +new Date(day) - +new Date(today) > 300 * 86_400_000) return [];
      if (!day) return [];
      const real = DAYS[new Date(`${day}T00:00:00Z`).getUTCDay()];
      const name = (d: string) => `${d[0].toUpperCase()}${d.slice(1).toLowerCase()}`;
      return [{ line, day, time: '', odd: weekday && weekday.toLowerCase() !== real ? `${longDate(day).split(' ').slice(1).join(' ')} is a ${name(real)}, not a ${name(weekday)}. Ask before you go.` : '' }];
    });
    // A time belongs to the date only when there is one of each.
    const t = found.length === 1 && [...text.matchAll(new RegExp(TIME, 'gi'))].length === 1 ? TIME.exec(text) : null;
    const hour = t ? (t[3] ? (Number(t[1]) % 12) + (/p/i.test(t[3]) ? 12 : 0) : Number(t[4])) : 0;
    const minute = t?.[2] ?? t?.[5] ?? '00';
    return t && hour < 24 && Number(minute) < 60 ? [{ ...found[0], time: `${two(hour)}:${minute}` }] : found;
  });
}

/** Lines of a calendar file hold at most 75 bytes, and a long one goes on after a space. */
function fold(line: string): string {
  const out = [''];
  let size = 0;
  for (const c of line) {
    const n = new TextEncoder().encode(c).length;
    if (size + n > 74) { out.push(''); size = 0; }
    out[out.length - 1] += c; size += n;
  }
  return out.join('\r\n ');
}

export function calendarFile(d: LetterDate, title: string, id: string, now = new Date()): string {
  const day = d.day.replace(/-/g, '');
  const next = new Date(`${d.day}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const text = title.replace(/\s*\n\s*/g, ' ').replace(/([\\;,])/g, '\\$1');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TRACE//EN', 'BEGIN:VEVENT', `UID:${id}@trace`, `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, '')}`,
    ...(d.time ? [`DTSTART:${day}T${d.time.replace(':', '')}00`, 'DURATION:PT1H'] : [`DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${next.toISOString().slice(0, 10).replace(/-/g, '')}`]),
    `SUMMARY:${text}`, 'END:VEVENT', 'END:VCALENDAR', ''].map(fold).join('\r\n');
}
