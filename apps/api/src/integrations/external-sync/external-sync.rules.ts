/**
 * External CRM and project-tool sync (blueprint section 21). Pure rules: which providers exist, what each one needs
 * on the server, when a record must be pushed, how the retry state changes, how our stages map to vendor stages,
 * and how errors are cleaned before they are stored. HTTP calls live in crm.connectors.ts and collab.connectors.ts.
 * Storage and scheduling live in external-sync.service.ts.
 */
import { createHash } from 'node:crypto';
import { fail, ok, Result } from '../common.rules';

export const CRM_PROVIDERS = ['hubspot', 'salesforce', 'zoho'] as const;
export const COLLAB_PROVIDERS = ['jira', 'asana', 'linear', 'trello'] as const;
export type CrmProvider = (typeof CRM_PROVIDERS)[number];
export type CollabProvider = (typeof COLLAB_PROVIDERS)[number];
export type SyncProvider = CrmProvider | CollabProvider;
export const SYNC_PROVIDERS: SyncProvider[] = [...CRM_PROVIDERS, ...COLLAB_PROVIDERS];

export type SyncEntity = 'contact' | 'deal' | 'task' | 'milestone';

export const PROVIDER_NAMES: Record<SyncProvider, string> = {
  hubspot: 'HubSpot',
  salesforce: 'Salesforce',
  zoho: 'Zoho CRM',
  jira: 'Jira',
  asana: 'Asana',
  linear: 'Linear',
  trello: 'Trello',
};

export function isSyncProvider(value: string): value is SyncProvider {
  return (SYNC_PROVIDERS as string[]).includes(value);
}

export function isCrm(provider: SyncProvider): provider is CrmProvider {
  return (CRM_PROVIDERS as readonly string[]).includes(provider);
}

/** What each provider writes: CRM providers take contacts and deals, collaboration tools take tasks and milestones. */
export function entitiesFor(provider: SyncProvider): SyncEntity[] {
  return isCrm(provider) ? ['contact', 'deal'] : ['task', 'milestone'];
}

/** Trello has no OAuth 2.0 flow (it uses OAuth 1.0a), so it connects with an API key and token from the server environment. */
export function usesOAuth(provider: SyncProvider): boolean {
  return provider !== 'trello';
}

/** Server settings needed besides the OAuth client pair. Names only, never values. */
export function requiredSettings(provider: SyncProvider): string[] {
  const oauth = usesOAuth(provider)
    ? [`OAUTH_${provider.toUpperCase()}_CLIENT_ID`, `OAUTH_${provider.toUpperCase()}_CLIENT_SECRET`, 'OAUTH_REDIRECT_URI']
    : [];
  switch (provider) {
    case 'salesforce':
      return [...oauth, 'SALESFORCE_INSTANCE_URL'];
    case 'jira':
      return [...oauth, 'JIRA_CLOUD_ID'];
    case 'trello':
      return ['TRELLO_API_KEY', 'TRELLO_TOKEN'];
    default:
      return oauth;
  }
}

/** Settings that are optional with a default. Zoho's API domain depends on the data centre the account lives in. */
export function optionalSettings(provider: SyncProvider): string[] {
  return provider === 'zoho' ? ['ZOHO_API_DOMAIN'] : [];
}

/**
 * The board, project or list a collaboration tool writes into. Chosen by an administrator and stored with the sync
 * state, not in the environment, so it can change without a redeploy. CRM providers need no target.
 */
export type TargetKind = 'projectKey' | 'projectGid' | 'teamId' | 'listId';
export function targetKind(provider: SyncProvider): TargetKind | null {
  switch (provider) {
    case 'jira':
      return 'projectKey';
    case 'asana':
      return 'projectGid';
    case 'linear':
      return 'teamId';
    case 'trello':
      return 'listId';
    default:
      return null;
  }
}

const JIRA_KEY = /^[A-Z][A-Z0-9_]{1,9}$/;
const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;

export function validateTarget(provider: SyncProvider, value: unknown): Result<string> {
  const kind = targetKind(provider);
  if (kind === null) return fail(`${PROVIDER_NAMES[provider]} does not use a target`);
  if (typeof value !== 'string') return fail('Target must be text');
  const v = value.trim();
  if (kind === 'projectKey') return JIRA_KEY.test(v) ? ok(v) : fail('A Jira project key is 2 to 10 capital letters or digits, starting with a letter');
  if (kind === 'projectGid' && !/^\d{1,20}$/.test(v)) return fail('An Asana project id is a number');
  if (!SAFE_ID.test(v)) return fail('The id may contain letters, digits, hyphens and underscores only');
  return ok(v);
}

/** Maximum attempts on one record before it waits for a change to the record. */
export const MAX_SYNC_ATTEMPTS = 5;
const MAX_DELAY_MS = 6 * 60 * 60 * 1000;

export function retryDelayMs(attempts: number): number {
  return Math.min(2 ** attempts * 60_000, MAX_DELAY_MS);
}

/** The stored state of one synced record. It lives in the jsonb payload of an integration_events row. */
export type RecordSyncState = {
  hash: string;
  externalId: string | null;
  attempts: number;
  state: 'synced' | 'retry' | 'failed';
  nextAttemptAt: string | null;
  lastError: string | null;
  syncedAt: string | null;
};

export function isRecordSyncState(value: unknown): value is RecordSyncState {
  if (value === null || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.hash === 'string' &&
    typeof v.attempts === 'number' &&
    (v.state === 'synced' || v.state === 'retry' || v.state === 'failed') &&
    (v.externalId === null || typeof v.externalId === 'string')
  );
}

/**
 * Whether a record should be sent now. A changed record is always sent. An unchanged record is sent again only
 * when its retry time has passed. A record that failed too often waits until it changes.
 */
export function shouldPush(prev: RecordSyncState | null, hash: string, now: Date): boolean {
  if (!prev) return true;
  if (prev.hash !== hash) return true;
  if (prev.state === 'retry') return prev.nextAttemptAt !== null && Date.parse(prev.nextAttemptAt) <= now.getTime();
  return false;
}

export type PushOutcome = { ok: true; externalId: string } | { ok: false; error: string };

export function nextSyncState(prev: RecordSyncState | null, hash: string, outcome: PushOutcome, now: Date): RecordSyncState {
  if (outcome.ok) {
    return { hash, externalId: outcome.externalId, attempts: 0, state: 'synced', nextAttemptAt: null, lastError: null, syncedAt: now.toISOString() };
  }
  // A record that changed starts a new count of attempts.
  const attempts = (prev && prev.hash === hash ? prev.attempts : 0) + 1;
  const exhausted = attempts >= MAX_SYNC_ATTEMPTS;
  return {
    hash,
    externalId: prev?.externalId ?? null,
    attempts,
    state: exhausted ? 'failed' : 'retry',
    nextAttemptAt: exhausted ? null : new Date(now.getTime() + retryDelayMs(attempts)).toISOString(),
    lastError: outcome.error,
    syncedAt: prev?.syncedAt ?? null,
  };
}

/** Stable hash of a payload, so the same data always gives the same hash regardless of key order. */
export function payloadHash(payload: Record<string, unknown>): string {
  const sorted = Object.keys(payload)
    .sort()
    .reduce<Record<string, unknown>>((acc, k) => {
      acc[k] = payload[k];
      return acc;
    }, {});
  return createHash('sha256').update(JSON.stringify(sorted)).digest('hex');
}

const MAX_ERROR_LENGTH = 300;

/**
 * Removes anything secret or personal from an error before it is stored or shown: bearer and token values, long
 * opaque strings, and email addresses. The result is short, so a vendor's error page is not stored either.
 */
export function sanitizeError(message: string): string {
  return message
    .replace(/(bearer|oauth-token|authorization|token|secret|key)(["'\s:=]+)\S+/gi, '$1$2[redacted]')
    .replace(/[A-Za-z0-9_-]{32,}/g, '[redacted]')
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_ERROR_LENGTH);
}

/** Splits a full name for systems that keep first and last names apart. A single word becomes the last name. */
export function splitName(full: string): { first: string; last: string } {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { first: '', last: parts[0] ?? '' };
  return { first: parts.slice(0, -1).join(' '), last: parts[parts.length - 1] };
}

export const DEAL_STAGES = ['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost'] as const;
export type DealStage = (typeof DEAL_STAGES)[number];

/**
 * Stage names for each CRM. These are the default stage names of each product's standard sales pipeline. An account
 * that renamed its stages must change them here, or the push fails with a clear vendor error.
 */
export const CRM_STAGE_NAMES: Record<CrmProvider, Record<DealStage, string>> = {
  hubspot: {
    new: 'appointmentscheduled',
    qualified: 'qualifiedtobuy',
    proposal: 'presentationscheduled',
    negotiation: 'contractsent',
    won: 'closedwon',
    lost: 'closedlost',
  },
  salesforce: {
    new: 'Prospecting',
    qualified: 'Qualification',
    proposal: 'Proposal/Price Quote',
    negotiation: 'Negotiation/Review',
    won: 'Closed Won',
    lost: 'Closed Lost',
  },
  zoho: {
    new: 'Qualification',
    qualified: 'Needs Analysis',
    proposal: 'Proposal/Price Quote',
    negotiation: 'Negotiation/Review',
    won: 'Closed Won',
    lost: 'Closed Lost',
  },
};

export function isDealStage(value: string): value is DealStage {
  return (DEAL_STAGES as readonly string[]).includes(value);
}

/** Close date for a deal: its closing date when it has one, otherwise thirty days ahead (Salesforce and Zoho require one). */
export function closeDateIso(closedAt: Date | null, now: Date): string {
  const d = closedAt ?? new Date(now.getTime() + 30 * 86_400_000);
  return d.toISOString().slice(0, 10);
}

export const TASK_STATUS_LABEL: Record<string, string> = {
  todo: 'To do',
  doing: 'In progress',
  blocked: 'Blocked',
  done: 'Done',
};

export type CollabItem =
  | {
      kind: 'task';
      localId: number;
      title: string;
      status: string;
      priority: string;
      dueDate: string | null;
      projectName: string;
      milestoneTitle: string | null;
    }
  | {
      kind: 'milestone';
      localId: number;
      title: string;
      status: string;
      dueDate: string | null;
      projectName: string;
    };

/** Title shown in the external tool. Milestones are marked so they are easy to tell apart from tasks. */
export function itemTitle(item: CollabItem): string {
  const base = item.kind === 'milestone' ? `Milestone: ${item.title}` : item.title;
  return base.slice(0, 250);
}

/** Plain-text description. It names the source and the local reference, so the record can be traced back. */
export function itemDescription(item: CollabItem): string {
  const lines = [`Project: ${item.projectName}`, `Status: ${TASK_STATUS_LABEL[item.status] ?? item.status}`];
  if (item.kind === 'task') {
    lines.push(`Priority: ${item.priority}`);
    if (item.milestoneTitle) lines.push(`Milestone: ${item.milestoneTitle}`);
  }
  if (item.dueDate) lines.push(`Due: ${item.dueDate}`);
  lines.push(`Source: Nova Horizon ${item.kind} #${item.localId}`);
  return lines.join('\n');
}

export const SYNC_RECORD_PREFIX = 'sync:';

/** Row ids in integration_events. Each name is unique per provider, so they never clash with inbound webhook rows. */
export const syncIds = {
  record: (p: SyncProvider, e: SyncEntity, localId: number) => `${SYNC_RECORD_PREFIX}${p}:${e}:${localId}`,
  cursor: (p: SyncProvider, e: SyncEntity) => `${SYNC_RECORD_PREFIX}${p}:cursor:${e}`,
  config: (p: SyncProvider) => `${SYNC_RECORD_PREFIX}${p}:config`,
  run: (p: SyncProvider) => `${SYNC_RECORD_PREFIX}${p}:run`,
};

/** Records a batch handles per entity per tick. A small batch keeps each tick short and each vendor's rate limit safe. */
export const SYNC_BATCH = 25;
