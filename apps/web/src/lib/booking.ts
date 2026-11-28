/**
 * Pure booking rules for the public consultation form (blueprint section 5).
 * They mirror apps/api/src/consultations/consultations.rules.ts so the form only offers
 * slots the server accepts. The server still makes the final decision.
 *
 * Times are India Standard Time (UTC+05:30, no daylight saving). Slots are 30 minutes,
 * Monday to Friday, starting between 10:00 and 17:30, at least 4 hours and at most 30 days ahead.
 */

export const IST_OFFSET_MINUTES = 330;
const SLOT_MINUTES = 30;
const DAY_START = 10 * 60;
const LAST_START = 18 * 60 - SLOT_MINUTES;
const MIN_NOTICE_MS = 4 * 60 * 60 * 1000;
const MAX_AHEAD_MS = 30 * 24 * 60 * 60 * 1000;

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export interface BookingSlot {
  /** ISO 8601 with the India offset, exactly as the API expects, e.g. 2026-12-01T10:30:00+05:30. */
  startsAt: string;
  /** India calendar date as YYYY-MM-DD, used to group slots by day. */
  dateKey: string;
  /** 24-hour start time in India time, e.g. 14:30. */
  time: string;
  /** Day label, e.g. "Mon 30 Nov 2026". */
  dayLabel: string;
}

export interface IstDate {
  year: number;
  month: number;
  day: number;
  weekday: number;
  minuteOfDay: number;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Wall-clock fields in India time. Uses UTC getters on a shifted copy, so the browser time zone never matters. */
export function toIst(instant: Date): IstDate {
  const s = new Date(instant.getTime() + IST_OFFSET_MINUTES * 60_000);
  return {
    year: s.getUTCFullYear(),
    month: s.getUTCMonth(),
    day: s.getUTCDate(),
    weekday: s.getUTCDay(),
    minuteOfDay: s.getUTCHours() * 60 + s.getUTCMinutes(),
  };
}

/** The instant at which the India clock shows the given civil date and minute of day. */
export function istInstant(year: number, month: number, day: number, minuteOfDay: number): Date {
  return new Date(Date.UTC(year, month, day, 0, minuteOfDay) - IST_OFFSET_MINUTES * 60_000);
}

/** Formats an instant as an ISO string written in India time with an explicit +05:30 offset. */
export function formatIsoWithIstOffset(instant: Date): string {
  const s = new Date(instant.getTime() + IST_OFFSET_MINUTES * 60_000);
  return `${s.getUTCFullYear()}-${pad(s.getUTCMonth() + 1)}-${pad(s.getUTCDate())}T${pad(s.getUTCHours())}:${pad(s.getUTCMinutes())}:00+05:30`;
}

/** Every bookable slot from `now` onward, in order. Pure: pass `now` in so it is deterministic. */
export function buildSlots(now: Date): BookingSlot[] {
  const today = toIst(now);
  const slots: BookingSlot[] = [];
  // 31 calendar days covers the 30-day limit, plus the day the window starts on.
  for (let k = 0; k <= 31; k++) {
    const civil = new Date(Date.UTC(today.year, today.month, today.day + k));
    const weekday = civil.getUTCDay();
    if (weekday === 0 || weekday === 6) continue;
    const year = civil.getUTCFullYear();
    const month = civil.getUTCMonth();
    const day = civil.getUTCDate();
    for (let minute = DAY_START; minute <= LAST_START; minute += SLOT_MINUTES) {
      const instant = istInstant(year, month, day, minute);
      const delta = instant.getTime() - now.getTime();
      if (delta < MIN_NOTICE_MS || delta > MAX_AHEAD_MS) continue;
      slots.push({
        startsAt: formatIsoWithIstOffset(instant),
        dateKey: `${year}-${pad(month + 1)}-${pad(day)}`,
        time: `${pad(Math.floor(minute / 60))}:${pad(minute % 60)}`,
        dayLabel: `${WEEKDAYS[weekday]} ${day} ${MONTHS[month]} ${year}`,
      });
    }
  }
  return slots;
}

export interface SlotDay {
  dateKey: string;
  label: string;
  slots: BookingSlot[];
}

/** Groups slots by India calendar day, keeping order. */
export function groupByDay(slots: BookingSlot[]): SlotDay[] {
  const days: SlotDay[] = [];
  for (const slot of slots) {
    const last = days[days.length - 1];
    if (last && last.dateKey === slot.dateKey) {
      last.slots.push(slot);
    } else {
      days.push({ dateKey: slot.dateKey, label: slot.dayLabel, slots: [slot] });
    }
  }
  return days;
}

/** Shows a stored instant in India time for staff screens, e.g. "Mon 30 Nov 2026, 14:00". */
export function formatIst(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const ist = toIst(d);
  const weekday = new Date(Date.UTC(ist.year, ist.month, ist.day)).getUTCDay();
  return `${WEEKDAYS[weekday]} ${ist.day} ${MONTHS[ist.month]} ${ist.year}, ${pad(Math.floor(ist.minuteOfDay / 60))}:${pad(ist.minuteOfDay % 60)} IST`;
}

export interface BookingFormValues {
  name: string;
  email: string;
  phone: string;
  topic: string;
}

/** Same limits as the API schema. Returns the first problem, or null when the form is valid. */
export function validateBookingForm(v: BookingFormValues): string | null {
  const name = v.name.trim();
  if (name.length < 2 || name.length > 100) return 'Enter your name (2 to 100 characters).';
  const email = v.email.trim();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Enter a valid email address.';
  const phone = v.phone.trim();
  if (phone.length < 10 || phone.length > 15) return 'Enter a phone number (10 to 15 characters).';
  const topic = v.topic.trim();
  if (topic.length < 3 || topic.length > 300) return 'Tell us what you would like to discuss (3 to 300 characters).';
  return null;
}
