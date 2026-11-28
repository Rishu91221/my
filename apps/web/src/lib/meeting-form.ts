/** Turns a comma-separated list into a clean array. Invalid addresses are left for the server to refuse. */
export function splitAttendees(text: string): string[] {
  return text.split(',').map((s) => s.trim()).filter(Boolean);
}

/** The label shown for a meeting's calendar state. `justSaved` changes the wording right after saving. */
export function calendarLabel(state: 'none' | 'pending' | 'synced' | 'failed', justSaved: boolean): string {
  if (justSaved) return state === 'none' ? 'Meeting saved' : 'Saved. Calendar event being added';
  switch (state) {
    case 'synced':
      return 'In calendar';
    case 'pending':
      return 'Calendar pending';
    case 'failed':
      return 'Calendar failed';
    default:
      return 'Not in calendar';
  }
}

/** Converts an ISO time to the value a datetime-local input expects, in the viewer's own time zone. */
export function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
