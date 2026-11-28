/**
 * Live latency budget watch. The latency interceptor feeds every request in. Every EVALUATE_EVERY requests,
 * counted across all instances, the route-class p95s are checked and a breach is sent to the Telegram alert
 * channel. The alert cooldown is claimed through the store, so each class alerts at most once per cooldown
 * even when several instances see the same breach.
 */
import {
  BUDGET_ALERT_COOLDOWN_MS,
  budgetAlertMessage,
  classifyRoute,
  evaluateBudget,
  isEvaluationTick,
  ROUTE_CLASSES,
  type BudgetResult,
  type RouteClass,
} from './latency-budget.rules';

export const SAMPLE_CAP = 500;

/** Where samples, the request counter and alert claims are kept. Redis when shared, memory otherwise. */
export interface SampleStore {
  push(cls: RouteClass, ms: number): Promise<void>;
  read(cls: RouteClass): Promise<number[]>;
  /** Increments the shared request counter and returns its new value. */
  tick(): Promise<number>;
  /** True for exactly one caller per class per cooldown. */
  claimAlert(cls: RouteClass, cooldownMs: number, now: number): Promise<boolean>;
}

export class MemorySampleStore implements SampleStore {
  private readonly samples = new Map<RouteClass, number[]>(ROUTE_CLASSES.map((c) => [c, []]));
  private readonly lastAlert = new Map<RouteClass, number>(ROUTE_CLASSES.map((c) => [c, Number.NEGATIVE_INFINITY]));
  private count = 0;

  async push(cls: RouteClass, ms: number): Promise<void> {
    const list = this.samples.get(cls) as number[];
    list.push(ms);
    if (list.length > SAMPLE_CAP) list.splice(0, list.length - SAMPLE_CAP);
  }

  async read(cls: RouteClass): Promise<number[]> {
    return [...(this.samples.get(cls) as number[])];
  }

  async tick(): Promise<number> {
    this.count += 1;
    return this.count;
  }

  async claimAlert(cls: RouteClass, cooldownMs: number, now: number): Promise<boolean> {
    const last = this.lastAlert.get(cls) as number;
    if (now - last < cooldownMs) return false;
    this.lastAlert.set(cls, now);
    return true;
  }
}

export class BudgetWatch {
  constructor(
    private readonly store: SampleStore = new MemorySampleStore(),
    private readonly send: (text: string) => Promise<void> = sendTelegram,
  ) {}

  /** Records one request. Never throws: a store failure must not affect the request that was timed. */
  async observe(method: string, routeTemplate: string, ms: number, now: number = Date.now()): Promise<void> {
    if (!Number.isFinite(ms) || ms < 0) return;
    try {
      await this.store.push(classifyRoute(method, routeTemplate), ms);
      const count = await this.store.tick();
      if (isEvaluationTick(count)) await this.evaluate(now);
    } catch {
      // The watch is advisory. A failure here is dropped rather than raised into the request path.
    }
  }

  async results(): Promise<BudgetResult[]> {
    return Promise.all(ROUTE_CLASSES.map(async (c) => evaluateBudget(c, await this.store.read(c))));
  }

  async evaluate(now: number = Date.now()): Promise<void> {
    for (const result of await this.results()) {
      const message = budgetAlertMessage(result);
      if (message === null) continue;
      if (!(await this.store.claimAlert(result.routeClass, BUDGET_ALERT_COOLDOWN_MS, now))) continue;
      await this.send(message);
    }
  }
}

export async function sendTelegram(text: string): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) return;
  try {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text }),
      signal: AbortSignal.timeout(5_000),
    });
  } catch {
    // A failed alert must not affect the request that triggered the check.
  }
}
