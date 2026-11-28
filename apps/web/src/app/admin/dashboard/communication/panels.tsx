'use client';

import { useEffect, useId, useState, type FormEvent } from 'react';
import { adminApi, errorMessage } from '@/lib/admin-api';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import {
  canCancel, channelSlugProblem, charsLeft, feedKindLabel, formatWhen, localToIso, MESSAGE_LIMIT, meetingProblem,
  messageProblem, parseUsernames, PREFERENCE_LABELS, DURATION_OPTIONS, sortNewest, unreadLabel,
} from '@/lib/communication';
import {
  areaClass, fieldClass, ListSkeleton, Notice, panelClass, primaryButton, secondaryButton, sectionTitle, usePolled,
} from './shared';

export type Person = { me: string; admins: string[] };
export type DirectMessage = {
  id: number;
  senderUsername: string;
  recipientUsername: string;
  body: string;
  readAt: string | null;
  createdAt: string;
};
type Inbox = { unreadCount: number; items: DirectMessage[] };
type Channel = { id: number; slug: string; name: string; description: string; isMember: boolean; memberCount: number; createdBy: string };
type ChannelMessage = { id: number; authorUsername: string; body: string; createdAt: string };
export type Meeting = {
  id: number;
  title: string;
  organizerUsername: string;
  startsAt: string;
  durationMinutes: number;
  projectId: number | null;
  videoUrl: string | null;
  status: 'scheduled' | 'cancelled';
  attendees: string[];
};
export type FeedItem = { kind: string; id: string; at: string; title: string; detail: string | null };
type Pref = { kind: string; inApp: boolean; email: boolean };

/* ---------------- Messages ---------------- */

export function MessagesPanel({ me, admins }: { me: string; admins: string[] }) {
  const inbox = usePolled<Inbox>('/admin/messages/inbox');
  const [withUser, setWithUser] = useState<string | null>(null);
  const thread = usePolled<DirectMessage[]>(withUser ? `/admin/messages/thread/${encodeURIComponent(withUser)}` : null);
  const [readError, setReadError] = useState('');

  // Opening a thread marks the messages sent to me as read, then refreshes the inbox count.
  useEffect(() => {
    if (!thread.data) return;
    const unread = thread.data.filter((m) => m.recipientUsername === me && m.readAt === null);
    if (unread.length === 0) return;
    let live = true;
    (async () => {
      try {
        for (const m of unread) await adminApi(`/admin/messages/${m.id}/read`, { method: 'POST' });
        if (live) {
          setReadError('');
          inbox.reload();
          thread.reload();
        }
      } catch (err) {
        if (live) setReadError(errorMessage(err));
      }
    })();
    return () => {
      live = false;
    };
    // The reloads are stable enough for this effect; it should re-run only when the thread data changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thread.data, me]);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
      <section aria-labelledby="inbox-heading" className={`${panelClass} space-y-5`}>
        <div className="flex items-center justify-between gap-3">
          <h2 id="inbox-heading" className={sectionTitle}>Inbox</h2>
          {inbox.data && <span className="text-sm text-secondary">{unreadLabel(inbox.data.unreadCount)}</span>}
        </div>
        {inbox.error && !inbox.data && <ErrorState onRetry={inbox.reload} />}
        {inbox.error && inbox.data && <Notice tone="error">{inbox.error}</Notice>}
        {!inbox.data && !inbox.error && <ListSkeleton />}
        {inbox.data && inbox.data.items.length === 0 && (
          <EmptyState title="No messages yet" description="Messages from other admins appear here." />
        )}
        {inbox.data && inbox.data.items.length > 0 && (
          <ul className="divide-y divide-subtle rounded-2xl border border-subtle">
            {inbox.data.items.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => setWithUser(m.senderUsername)}
                  aria-current={withUser === m.senderUsername ? 'true' : undefined}
                  className="flex w-full min-w-0 flex-col gap-1 px-4 py-3 text-left hover:bg-base/60 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20"
                >
                  <span className="flex items-center justify-between gap-3">
                    <span className="truncate font-semibold text-primary">
                      {m.readAt === null && <span className="sr-only">Unread: </span>}
                      {m.senderUsername}
                    </span>
                    <span className="shrink-0 text-xs text-muted">{formatWhen(m.createdAt)}</span>
                  </span>
                  <span className="line-clamp-2 break-words text-sm text-secondary">{m.body}</span>
                  {m.readAt === null && <span aria-hidden="true" className="text-xs font-semibold text-brand">New</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
        <Composer key="new" me={me} admins={admins} onSent={(to) => { setWithUser(to); inbox.reload(); }} title="New message" />
      </section>

      <section aria-labelledby="thread-heading" className={`${panelClass} space-y-5`}>
        <h2 id="thread-heading" className={sectionTitle}>
          {withUser ? `Conversation with ${withUser}` : 'Conversation'}
        </h2>
        {readError && <Notice tone="error">Could not mark messages as read: {readError}</Notice>}
        {!withUser && <EmptyState title="Choose a message" description="Pick a message from the inbox, or start a new one." />}
        {withUser && thread.error && !thread.data && <ErrorState onRetry={thread.reload} />}
        {withUser && !thread.data && !thread.error && <ListSkeleton rows={2} />}
        {withUser && thread.data && thread.data.length === 0 && (
          <EmptyState title="No messages in this conversation" description="Send the first one below." />
        )}
        {withUser && thread.data && thread.data.length > 0 && (
          <ol aria-label={`Messages with ${withUser}`} className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
            {thread.data.map((m) => {
              const mine = m.senderUsername === me;
              return (
                <li key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[85%] min-w-0 rounded-2xl px-4 py-2 ${mine ? 'bg-brand/10' : 'bg-base/70 border border-subtle'}`}>
                    <p className="text-xs text-muted">
                      {mine ? 'You' : m.senderUsername} · {formatWhen(m.createdAt)}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap break-words text-[15px] text-primary">{m.body}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        {withUser && <Composer key={withUser} me={me} admins={admins} fixedTo={withUser} onSent={() => { thread.reload(); inbox.reload(); }} title="Reply" />}
      </section>
    </div>
  );
}

/** Message form. With `fixedTo` the recipient is shown, otherwise a list of admins is offered. Plain text only. */
function Composer({
  me, admins, fixedTo, onSent, title,
}: { me: string; admins: string[]; fixedTo?: string; onSent: (to: string) => void; title: string }) {
  const id = useId();
  const [to, setTo] = useState(fixedTo ?? '');
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const target = fixedTo ?? to;
  const left = charsLeft(body);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problem = messageProblem(body, target, me);
    if (problem) return setError(problem);
    setBusy(true);
    setError('');
    try {
      await adminApi('/admin/messages', { method: 'POST', body: { to: target, body: body.trim() } });
      setBody('');
      onSent(target);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-3 border-t border-subtle pt-5">
      <h3 className="text-base font-semibold text-primary">{title}</h3>
      {fixedTo ? (
        <p className="text-sm text-secondary">To: <span className="font-medium text-primary">{fixedTo}</span></p>
      ) : (
        <div className="space-y-2">
          <label htmlFor={`${id}-to`} className="block text-sm font-medium text-primary">Recipient</label>
          <select id={`${id}-to`} value={to} onChange={(e) => setTo(e.target.value)} className={fieldClass}>
            <option value="">Choose an admin</option>
            {admins.map((a) => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>
        </div>
      )}
      <div className="space-y-2">
        <label htmlFor={`${id}-body`} className="block text-sm font-medium text-primary">Message</label>
        <textarea
          id={`${id}-body`}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={3}
          maxLength={MESSAGE_LIMIT + 200}
          aria-describedby={`${id}-count`}
          className={areaClass}
        />
        <p id={`${id}-count`} className={`text-xs ${left < 0 ? 'text-red-600' : 'text-muted'}`} aria-live="polite">
          {left} characters left. Plain text only.
        </p>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      <button type="submit" disabled={busy} className={primaryButton}>{busy ? 'Sending' : 'Send'}</button>
    </form>
  );
}

/* ---------------- Channels ---------------- */

export function ChannelsPanel({ me }: { me: string }) {
  const channels = usePolled<Channel[]>('/admin/channels');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selected = channels.data?.find((c) => c.id === selectedId) ?? null;
  const messages = usePolled<ChannelMessage[]>(selected && selected.isMember ? `/admin/channels/${selected.id}/messages` : null);
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);

  async function act(path: string, method: 'POST', body?: unknown) {
    setBusy(true);
    setActionError('');
    try {
      await adminApi(path, { method, body });
      channels.reload();
      messages.reload();
      return true;
    } catch (err) {
      setActionError(errorMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
      <section aria-labelledby="channels-heading" className={`${panelClass} space-y-5`}>
        <h2 id="channels-heading" className={sectionTitle}>Team channels</h2>
        {channels.error && !channels.data && <ErrorState onRetry={channels.reload} />}
        {channels.error && channels.data && <Notice tone="error">{channels.error}</Notice>}
        {!channels.data && !channels.error && <ListSkeleton />}
        {channels.data && channels.data.length === 0 && (
          <EmptyState title="No channels yet" description="Create the first team channel below." />
        )}
        {channels.data && channels.data.length > 0 && (
          <ul className="space-y-2">
            {channels.data.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => { setSelectedId(c.id); setActionError(''); }}
                  aria-current={selectedId === c.id ? 'true' : undefined}
                  className="flex w-full min-w-0 items-center justify-between gap-3 rounded-xl border border-subtle bg-base/60 px-4 py-3 text-left hover:border-brand/50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-primary">{c.name}</span>
                    <span className="block truncate text-xs text-muted">#{c.slug} · {c.memberCount} members</span>
                  </span>
                  {c.isMember && <span className="shrink-0 rounded-full bg-brand/10 px-2 py-0.5 text-xs font-semibold text-brand">Joined</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
        <CreateChannel onCreated={(id) => { setSelectedId(id); channels.reload(); }} />
      </section>

      <section aria-labelledby="channel-detail-heading" className={`${panelClass} space-y-5`}>
        <h2 id="channel-detail-heading" className={sectionTitle}>{selected ? selected.name : 'Channel'}</h2>
        {actionError && <Notice tone="error">{actionError}</Notice>}
        {!selected && <EmptyState title="Choose a channel" description="Join a channel to read and post in it." />}
        {selected && (
          <>
            <div className="flex flex-wrap items-center gap-3">
              {selected.description && <p className="min-w-0 basis-full break-words text-sm text-secondary">{selected.description}</p>}
              {selected.isMember ? (
                <button type="button" disabled={busy} onClick={() => act(`/admin/channels/${selected.id}/leave`, 'POST')} className={secondaryButton}>
                  Leave channel
                </button>
              ) : (
                <button type="button" disabled={busy} onClick={() => act(`/admin/channels/${selected.id}/join`, 'POST')} className={primaryButton}>
                  Join channel
                </button>
              )}
            </div>
            {!selected.isMember && <p className="text-sm text-secondary">Join this channel to read its messages.</p>}
            {selected.isMember && messages.error && !messages.data && <ErrorState onRetry={messages.reload} />}
            {selected.isMember && !messages.data && !messages.error && <ListSkeleton rows={2} />}
            {selected.isMember && messages.data && messages.data.length === 0 && (
              <EmptyState title="No posts yet" description="Post the first message below." />
            )}
            {selected.isMember && messages.data && messages.data.length > 0 && (
              <ol aria-label={`Messages in ${selected.name}`} className="max-h-[360px] space-y-3 overflow-y-auto pr-1">
                {messages.data.map((m) => (
                  <li key={m.id} className="min-w-0 rounded-2xl border border-subtle bg-base/70 px-4 py-2">
                    <p className="text-xs text-muted">{m.authorUsername === me ? 'You' : m.authorUsername} · {formatWhen(m.createdAt)}</p>
                    <p className="mt-1 whitespace-pre-wrap break-words text-[15px] text-primary">{m.body}</p>
                  </li>
                ))}
              </ol>
            )}
            {selected.isMember && <PostToChannel channelId={selected.id} onPosted={() => messages.reload()} />}
          </>
        )}
      </section>
    </div>
  );
}

function CreateChannel({ onCreated }: { onCreated: (id: number) => void }) {
  const id = useId();
  const [slug, setSlug] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleanSlug = slug.trim();
    const problem = channelSlugProblem(cleanSlug) ?? (name.trim().length < 2 ? 'Give the channel a name of at least 2 characters' : null);
    if (problem) return setError(problem);
    setBusy(true);
    setError('');
    try {
      const created = await adminApi<{ id: number }>('/admin/channels', {
        method: 'POST',
        body: { slug: cleanSlug, name: name.trim(), description: description.trim() || undefined },
      });
      setSlug(''); setName(''); setDescription('');
      onCreated(created.id);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-3 border-t border-subtle pt-5">
      <h3 className="text-base font-semibold text-primary">New channel</h3>
      <div className="space-y-2">
        <label htmlFor={`${id}-slug`} className="block text-sm font-medium text-primary">Short name (slug)</label>
        <input id={`${id}-slug`} value={slug} onChange={(e) => setSlug(e.target.value)} className={fieldClass} placeholder="delivery-team" aria-describedby={`${id}-slug-help`} autoComplete="off" />
        <p id={`${id}-slug-help`} className="text-xs text-muted">Lowercase letters and digits, joined by dashes. Used in links.</p>
      </div>
      <div className="space-y-2">
        <label htmlFor={`${id}-name`} className="block text-sm font-medium text-primary">Name</label>
        <input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} className={fieldClass} />
      </div>
      <div className="space-y-2">
        <label htmlFor={`${id}-desc`} className="block text-sm font-medium text-primary">Description (optional)</label>
        <textarea id={`${id}-desc`} value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className={areaClass} />
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      <button type="submit" disabled={busy} className={primaryButton}>{busy ? 'Creating' : 'Create channel'}</button>
    </form>
  );
}

function PostToChannel({ channelId, onPosted }: { channelId: number; onPosted: () => void }) {
  const id = useId();
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const left = charsLeft(body);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (body.trim().length === 0) return setError('Write a message first');
    if (left < 0) return setError(`Use ${MESSAGE_LIMIT} characters or fewer`);
    setBusy(true);
    setError('');
    try {
      await adminApi(`/admin/channels/${channelId}/messages`, { method: 'POST', body: { body: body.trim() } });
      setBody('');
      onPosted();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-3 border-t border-subtle pt-5">
      <label htmlFor={`${id}-post`} className="block text-sm font-medium text-primary">Post to the channel</label>
      <textarea id={`${id}-post`} value={body} onChange={(e) => setBody(e.target.value)} rows={2} aria-describedby={`${id}-count`} className={areaClass} />
      <p id={`${id}-count`} className={`text-xs ${left < 0 ? 'text-red-600' : 'text-muted'}`} aria-live="polite">{left} characters left</p>
      {error && <Notice tone="error">{error}</Notice>}
      <button type="submit" disabled={busy} className={primaryButton}>{busy ? 'Posting' : 'Post'}</button>
    </form>
  );
}

/* ---------------- Meetings ---------------- */

export function MeetingsPanel({ me }: { me: string }) {
  const meetings = usePolled<Meeting[]>('/admin/internal-meetings');
  const [cancelError, setCancelError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  async function cancel(meeting: Meeting) {
    setBusyId(meeting.id);
    setCancelError('');
    try {
      await adminApi(`/admin/internal-meetings/${meeting.id}/cancel`, { method: 'POST' });
      meetings.reload();
    } catch (err) {
      setCancelError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <section aria-labelledby="schedule-heading" className={`${panelClass} space-y-5`}>
        <h2 id="schedule-heading" className={sectionTitle}>Schedule a meeting</h2>
        <ScheduleForm onCreated={() => meetings.reload()} />
      </section>

      <section aria-labelledby="meetings-heading" className={`${panelClass} space-y-5`}>
        <h2 id="meetings-heading" className={sectionTitle}>Upcoming meetings</h2>
        {cancelError && <Notice tone="error">{cancelError}</Notice>}
        {meetings.error && !meetings.data && <ErrorState onRetry={meetings.reload} />}
        {meetings.error && meetings.data && <Notice tone="error">{meetings.error}</Notice>}
        {!meetings.data && !meetings.error && <ListSkeleton />}
        {meetings.data && meetings.data.length === 0 && (
          <EmptyState title="No meetings" description="Meetings you organize or are invited to appear here." />
        )}
        {meetings.data && meetings.data.length > 0 && (
          <ul className="space-y-3">
            {meetings.data.map((m) => (
              <li key={m.id} className="min-w-0 rounded-2xl border border-subtle bg-base/60 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className={`min-w-0 break-words font-semibold ${m.status === 'cancelled' ? 'text-muted line-through' : 'text-primary'}`}>{m.title}</h3>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${m.status === 'cancelled' ? 'bg-subtle text-muted' : 'bg-brand/10 text-brand'}`}>
                    {m.status === 'cancelled' ? 'Cancelled' : 'Scheduled'}
                  </span>
                </div>
                <p className="mt-1 text-sm text-secondary">
                  {formatWhen(m.startsAt)} · {m.durationMinutes} min · organized by {m.organizerUsername === me ? 'you' : m.organizerUsername}
                </p>
                <p className="mt-1 break-words text-sm text-secondary">With: {m.attendees.filter((a) => a !== m.organizerUsername).join(', ') || 'no one else'}</p>
                {m.videoUrl && (
                  <p className="mt-2 break-all text-sm">
                    <a href={m.videoUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-link underline underline-offset-4">
                      Join link
                    </a>
                  </p>
                )}
                {canCancel(m, me) && (
                  <button type="button" disabled={busyId === m.id} onClick={() => cancel(m)} className={`${secondaryButton} mt-3`}>
                    {busyId === m.id ? 'Cancelling' : 'Cancel meeting'}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function ScheduleForm({ onCreated }: { onCreated: () => void }) {
  const id = useId();
  const blank = { title: '', startsAtLocal: '', durationMinutes: 60, attendees: '', projectId: '', videoUrl: '' };
  const [form, setForm] = useState(blank);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof blank>(key: K, value: (typeof blank)[K]) => setForm((f) => ({ ...f, [key]: value }));

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problem = meetingProblem(form, Date.now());
    if (problem) return setError(problem);
    const project = form.projectId.trim();
    const projectId = project ? Number(project) : undefined;
    if (projectId !== undefined && (!Number.isInteger(projectId) || projectId <= 0)) return setError('Project number must be a whole number above zero');
    setBusy(true);
    setError('');
    try {
      await adminApi('/admin/internal-meetings', {
        method: 'POST',
        body: {
          title: form.title.trim(),
          startsAt: localToIso(form.startsAtLocal),
          durationMinutes: Number(form.durationMinutes),
          attendees: parseUsernames(form.attendees),
          projectId,
          videoUrl: form.videoUrl.trim() || undefined,
        },
      });
      setForm(blank);
      onCreated();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="space-y-2">
        <label htmlFor={`${id}-title`} className="block text-sm font-medium text-primary">Title</label>
        <input id={`${id}-title`} value={form.title} onChange={(e) => set('title', e.target.value)} className={fieldClass} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <label htmlFor={`${id}-start`} className="block text-sm font-medium text-primary">Starts</label>
          <input id={`${id}-start`} type="datetime-local" value={form.startsAtLocal} onChange={(e) => set('startsAtLocal', e.target.value)} className={fieldClass} />
        </div>
        <div className="space-y-2">
          <label htmlFor={`${id}-dur`} className="block text-sm font-medium text-primary">Duration</label>
          <select id={`${id}-dur`} value={form.durationMinutes} onChange={(e) => set('durationMinutes', Number(e.target.value))} className={fieldClass}>
            {DURATION_OPTIONS.map((d) => (
              <option key={d} value={d}>{d} minutes</option>
            ))}
          </select>
        </div>
      </div>
      <div className="space-y-2">
        <label htmlFor={`${id}-people`} className="block text-sm font-medium text-primary">Attendees (admin usernames)</label>
        <textarea id={`${id}-people`} rows={2} value={form.attendees} onChange={(e) => set('attendees', e.target.value)} aria-describedby={`${id}-people-help`} className={areaClass} />
        <p id={`${id}-people-help`} className="text-xs text-muted">Separate with commas. Up to 20. You are always included.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <label htmlFor={`${id}-project`} className="block text-sm font-medium text-primary">Project number (optional)</label>
          <input id={`${id}-project`} inputMode="numeric" value={form.projectId} onChange={(e) => set('projectId', e.target.value)} className={fieldClass} />
        </div>
        <div className="space-y-2">
          <label htmlFor={`${id}-video`} className="block text-sm font-medium text-primary">Video link (optional)</label>
          <input id={`${id}-video`} type="url" inputMode="url" value={form.videoUrl} onChange={(e) => set('videoUrl', e.target.value)} placeholder="https://" className={fieldClass} />
        </div>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      <button type="submit" disabled={busy} className={primaryButton}>{busy ? 'Scheduling' : 'Schedule meeting'}</button>
    </form>
  );
}

/* ---------------- Activity ---------------- */

export function ActivityPanel() {
  const feed = usePolled<FeedItem[]>('/admin/activity-feed');
  const items = feed.data ? sortNewest(feed.data) : null;
  return (
    <section aria-labelledby="activity-heading" className={`${panelClass} space-y-5`}>
      <div>
        <h2 id="activity-heading" className={sectionTitle}>Your recent activity</h2>
        <p className="mt-1 text-sm text-secondary">Your last 50 messages, channel posts, meetings and notifications, newest first.</p>
      </div>
      {feed.error && !feed.data && <ErrorState onRetry={feed.reload} />}
      {feed.error && feed.data && <Notice tone="error">{feed.error}</Notice>}
      {!feed.data && !feed.error && <ListSkeleton rows={4} />}
      {items && items.length === 0 && <EmptyState title="Nothing yet" description="Activity appears here as you message, post and meet." />}
      {items && items.length > 0 && (
        <ol className="divide-y divide-subtle rounded-2xl border border-subtle">
          {items.map((item) => (
            <li key={item.id} className="min-w-0 px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                {feedKindLabel(item.kind)} · <time dateTime={item.at}>{formatWhen(item.at)}</time>
              </p>
              <p className="mt-1 break-words font-medium text-primary">{item.title}</p>
              {item.detail && <p className="mt-1 break-words text-sm text-secondary">{item.detail}</p>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/* ---------------- Preferences ---------------- */

export function PreferencesPanel() {
  const prefs = usePolled<Pref[]>('/admin/notification-preferences', false);
  const [draft, setDraft] = useState<Pref[] | null>(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  // Seed the draft once from the server. Later reloads must not overwrite what the admin is editing.
  useEffect(() => {
    if (prefs.data && draft === null) setDraft(prefs.data);
  }, [prefs.data, draft]);

  function toggle(kind: string, field: 'inApp' | 'email') {
    setSaved(false);
    setDraft((d) => (d ? d.map((p) => (p.kind === kind ? { ...p, [field]: !p[field] } : p)) : d));
  }

  async function save() {
    if (!draft) return;
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      const updated = await adminApi<Pref[]>('/admin/notification-preferences', {
        method: 'PUT',
        body: { preferences: draft.map((p) => ({ kind: p.kind, inApp: p.inApp, email: p.email })) },
      });
      setDraft(updated);
      setSaved(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="prefs-heading" className={`${panelClass} space-y-5`}>
      <div>
        <h2 id="prefs-heading" className={sectionTitle}>Notification preferences</h2>
        <p className="mt-1 text-sm text-secondary">
          Every alert is on until you switch it off. Email alerts are saved now and apply once email delivery for these alerts is switched on.
        </p>
      </div>
      {prefs.error && !draft && <ErrorState onRetry={prefs.reload} />}
      {!draft && !prefs.error && <ListSkeleton rows={5} />}
      {draft && (
        <form onSubmit={(e) => { e.preventDefault(); save(); }} className="space-y-4">
          {draft.map((p) => (
            <fieldset key={p.kind} className="min-w-0 rounded-2xl border border-subtle p-4">
              <legend className="px-1 text-sm font-semibold text-primary">{PREFERENCE_LABELS[p.kind] ?? p.kind}</legend>
              <div className="mt-2 flex flex-wrap gap-x-6 gap-y-3">
                <label className="flex min-h-11 items-center gap-3 text-[15px] text-primary">
                  <input type="checkbox" checked={p.inApp} onChange={() => toggle(p.kind, 'inApp')} className="h-5 w-5 accent-brand" />
                  In the app
                </label>
                <label className="flex min-h-11 items-center gap-3 text-[15px] text-primary">
                  <input type="checkbox" checked={p.email} onChange={() => toggle(p.kind, 'email')} className="h-5 w-5 accent-brand" />
                  By email
                </label>
              </div>
            </fieldset>
          ))}
          {error && <Notice tone="error">{error}</Notice>}
          {saved && <Notice tone="ok">Preferences saved.</Notice>}
          <button type="submit" disabled={busy} className={primaryButton}>{busy ? 'Saving' : 'Save preferences'}</button>
        </form>
      )}
    </section>
  );
}

