/**
 * Customer retention and department performance (blueprint section 11). Pure rules.
 *
 * A client is a contact that has paid at least one invoice in a window. Net paid is payments minus refunds.
 * Retention compares the clients who paid in the previous window with those who paid in the current one.
 */

/** contactId -> net paid in minor units, for one window. Only clients with a positive net are counted. */
export type NetPaidByClient = Map<number, number>;

export type RetentionSummary = {
  previousClients: number;
  currentClients: number;
  retainedClients: number;
  churnedClients: number;
  newClients: number;
  retentionPct: number | null;
  currentRevenueMinor: number;
  repeatRevenueMinor: number;
  repeatRevenueSharePct: number | null;
};

const pct = (part: number, whole: number): number | null =>
  whole > 0 ? Math.round((part / whole) * 1000) / 10 : null;

export function retentionSummary(previous: NetPaidByClient, current: NetPaidByClient): RetentionSummary {
  const prevIds = new Set([...previous].filter(([, v]) => v > 0).map(([k]) => k));
  const currIds = new Set([...current].filter(([, v]) => v > 0).map(([k]) => k));

  let retained = 0;
  for (const id of prevIds) if (currIds.has(id)) retained += 1;

  let currentRevenue = 0;
  let repeatRevenue = 0;
  for (const [id, value] of current) {
    if (value <= 0) continue;
    currentRevenue += value;
    if (prevIds.has(id)) repeatRevenue += value;
  }

  return {
    previousClients: prevIds.size,
    currentClients: currIds.size,
    retainedClients: retained,
    churnedClients: prevIds.size - retained,
    newClients: currIds.size - retained,
    retentionPct: pct(retained, prevIds.size),
    currentRevenueMinor: currentRevenue,
    repeatRevenueMinor: repeatRevenue,
    repeatRevenueSharePct: pct(repeatRevenue, currentRevenue),
  };
}

export type DepartmentInput = {
  departmentId: number;
  name: string;
  headcount: number;
  /** Logged minutes in the window, from time entries of the department's employees. */
  minutes: number;
  /** Distinct projects the department logged time to in the window. */
  projects: number;
  /** Completed tasks with a due date, assigned to someone in the department. */
  doneWithDue: number;
  /** Of those, the tasks completed on or before the due date. */
  doneOnTime: number;
};

export type DepartmentRow = {
  departmentId: number;
  name: string;
  headcount: number;
  loggedHours: number;
  projects: number;
  hoursPerHead: number | null;
  onTimeDeliveryPct: number | null;
};

export function departmentRows(inputs: DepartmentInput[]): DepartmentRow[] {
  return inputs
    .map((d) => {
      const hours = Math.round((d.minutes / 60) * 10) / 10;
      return {
        departmentId: d.departmentId,
        name: d.name,
        headcount: d.headcount,
        loggedHours: hours,
        projects: d.projects,
        hoursPerHead: d.headcount > 0 ? Math.round((hours / d.headcount) * 10) / 10 : null,
        onTimeDeliveryPct: pct(d.doneOnTime, d.doneWithDue),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Window boundaries: the current window is the last `days` days up to now, the previous one is the `days` before it. */
export function windowsFor(now: Date, days: number) {
  const ms = days * 24 * 60 * 60 * 1000;
  const currStart = new Date(now.getTime() - ms);
  const prevStart = new Date(now.getTime() - 2 * ms);
  return { prevStart, currStart, now };
}
