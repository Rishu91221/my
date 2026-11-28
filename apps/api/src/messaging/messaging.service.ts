import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, gt, inArray, lt, sql } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { DB, Db } from '../db/db.module';
import {
  channelMembers,
  channelMessages,
  channels,
  directMessages,
  meetingAttendees,
  internalMeetings,
  notifications,
  notificationPreferences,
  projectMessages,
  projects,
  users,
} from '../db/schema';
import {
  canCancelMeeting,
  excerpt,
  findConflicts,
  FEED_LIMIT,
  fullPreferences,
  FeedItem,
  MAX_MEETING_MINUTES,
  MeetingPlan,
  newestFirst,
  NOTIFICATION_KINDS,
  planMeeting,
  spanOf,
  threadKeyFor,
  meetingCreateSchema,
  preferenceMap,
  shouldNotify,
} from './messaging.rules';
import { mentionRecipients } from './mentions.rules';
import type { z } from 'zod';
import { lockWritableProject } from '../projects/project-lock';

const MEETING_LOOKBACK_DAYS = 30;
const DAY_MS = 86_400_000;

type MeetingInput = z.infer<typeof meetingCreateSchema>;

/** Every method takes the tenant first. Each query on these tables filters on it, and inserts record it. */
@Injectable()
export class MessagingService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService) {}

  /* ---------------- Internal direct messages ---------------- */

  /** The signed-in admin and the other admins in the same tenant, for pickers. Usernames only. */
  async directory(tenantId: string, me: string) {
    const rows = await this.db
      .select({ username: users.username })
      .from(users)
      .where(eq(users.tenantId, tenantId))
      .orderBy(asc(users.username))
      .limit(500);
    return { me, admins: rows.map((r) => r.username).filter((u) => u !== me) };
  }

  async sendDirect(tenantId: string, actor: string, ip: string, to: string, body: string) {
    if (to === actor) throw new BadRequestException('You cannot message yourself');
    return this.db.transaction(async (tx) => {
      const [target] = await tx
        .select({ username: users.username })
        .from(users)
        .where(and(eq(users.tenantId, tenantId), eq(users.username, to)))
        .limit(1);
      if (!target) throw new NotFoundException('No admin has that username');
      const [row] = await tx
        .insert(directMessages)
        .values({ tenantId, senderUsername: actor, recipientUsername: to, threadKey: threadKeyFor(actor, to), body })
        .returning();
      await this.audit.record(actor, `messaging.direct.send:${row.id}:to=${to}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  /** Received messages, newest first, with the count still unread. */
  async inbox(tenantId: string, me: string) {
    const [items, [unread]] = await Promise.all([
      this.db
        .select()
        .from(directMessages)
        .where(and(eq(directMessages.tenantId, tenantId), eq(directMessages.recipientUsername, me)))
        .orderBy(desc(directMessages.id))
        .limit(50),
      this.db
        .select({ n: sql<number>`count(*)::int` })
        .from(directMessages)
        .where(and(eq(directMessages.tenantId, tenantId), eq(directMessages.recipientUsername, me), sql`${directMessages.readAt} is null`)),
    ]);
    return { unreadCount: unread?.n ?? 0, items };
  }

  /** Both directions between the signed-in admin and one other admin, oldest first. */
  async thread(tenantId: string, me: string, other: string) {
    if (other === me) throw new BadRequestException('Choose another admin');
    return this.db
      .select()
      .from(directMessages)
      .where(and(eq(directMessages.tenantId, tenantId), eq(directMessages.threadKey, threadKeyFor(me, other))))
      .orderBy(asc(directMessages.id))
      .limit(200);
  }

  /** Only the recipient can mark a message read. The first read time is kept. */
  async markRead(tenantId: string, me: string, ip: string, id: number) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(directMessages)
        .set({ readAt: sql`coalesce(${directMessages.readAt}, now())` })
        .where(and(eq(directMessages.id, id), eq(directMessages.tenantId, tenantId), eq(directMessages.recipientUsername, me)))
        .returning({ id: directMessages.id, readAt: directMessages.readAt });
      if (!row) throw new NotFoundException('Message not found');
      await this.audit.record(me, `messaging.direct.read:${id}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  /* ---------------- Team channels ---------------- */

  async listChannels(tenantId: string, me: string) {
    const [all, mine, counts] = await Promise.all([
      this.db.select().from(channels).where(eq(channels.tenantId, tenantId)).orderBy(asc(channels.slug)).limit(200),
      this.db
        .select({ channelId: channelMembers.channelId })
        .from(channelMembers)
        .where(and(eq(channelMembers.tenantId, tenantId), eq(channelMembers.username, me))),
      this.db
        .select({ channelId: channelMembers.channelId, n: sql<number>`count(*)::int` })
        .from(channelMembers)
        .where(eq(channelMembers.tenantId, tenantId))
        .groupBy(channelMembers.channelId),
    ]);
    const joined = new Set(mine.map((m) => m.channelId));
    const size = new Map(counts.map((c) => [c.channelId, c.n] as const));
    return all.map((c) => ({ ...c, isMember: joined.has(c.id), memberCount: size.get(c.id) ?? 0 }));
  }

  async createChannel(tenantId: string, actor: string, ip: string, input: { slug: string; name: string; description?: string }) {
    return this.db.transaction(async (tx) => {
      const [dup] = await tx
        .select({ id: channels.id })
        .from(channels)
        .where(and(eq(channels.tenantId, tenantId), eq(channels.slug, input.slug)))
        .limit(1);
      if (dup) throw new ConflictException('A channel with this slug already exists');
      const [row] = await tx
        .insert(channels)
        .values({ tenantId, slug: input.slug, name: input.name, description: input.description ?? '', createdBy: actor })
        .returning();
      await tx.insert(channelMembers).values({ tenantId, channelId: row.id, username: actor });
      await this.audit.record(actor, `messaging.channel.create:${row.id}:${row.slug}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  async joinChannel(tenantId: string, actor: string, ip: string, channelId: number) {
    return this.db.transaction(async (tx) => {
      await this.requireChannel(tx, tenantId, channelId);
      const [added] = await tx
        .insert(channelMembers)
        .values({ tenantId, channelId, username: actor })
        .onConflictDoNothing()
        .returning({ id: channelMembers.id });
      if (added) await this.audit.record(actor, `messaging.channel.join:${channelId}`, ip, tx, undefined, tenantId);
      return { channelId, isMember: true };
    });
  }

  async leaveChannel(tenantId: string, actor: string, ip: string, channelId: number) {
    return this.db.transaction(async (tx) => {
      await this.requireChannel(tx, tenantId, channelId);
      const [gone] = await tx
        .delete(channelMembers)
        .where(and(eq(channelMembers.tenantId, tenantId), eq(channelMembers.channelId, channelId), eq(channelMembers.username, actor)))
        .returning({ id: channelMembers.id });
      if (!gone) throw new ForbiddenException('You are not a member of this channel');
      await this.audit.record(actor, `messaging.channel.leave:${channelId}`, ip, tx, undefined, tenantId);
      return { channelId, isMember: false };
    });
  }

  /** Members only. Newest 100, shown oldest first. */
  async channelMessages(tenantId: string, me: string, channelId: number) {
    await this.requireMember(this.db, tenantId, me, channelId);
    const rows = await this.db
      .select()
      .from(channelMessages)
      .where(and(eq(channelMessages.tenantId, tenantId), eq(channelMessages.channelId, channelId)))
      .orderBy(desc(channelMessages.id))
      .limit(100);
    return rows.reverse();
  }

  async postChannelMessage(tenantId: string, actor: string, ip: string, channelId: number, body: string) {
    return this.db.transaction(async (tx) => {
      await this.requireMember(tx, tenantId, actor, channelId);
      const [row] = await tx
        .insert(channelMessages)
        .values({ tenantId, channelId, authorUsername: actor, body })
        .returning();
      await this.audit.record(actor, `messaging.channel.post:${channelId}:${row.id}`, ip, tx, undefined, tenantId);
      await this.notifyMentions(tx, tenantId, actor, body, { label: `channel ${channelId}`, link: '/admin/dashboard/chat' });
      return row;
    });
  }

  /**
   * Sends a mention alert to each @mentioned staff member, except the author, when their in-app mention
   * preference is on. Runs inside the same transaction as the post, so a rolled-back post sends nothing.
   */
  private async notifyMentions(executor: Db, tenantId: string, author: string, body: string, where: { label: string; link: string }) {
    const people = await executor
      .select({ username: users.username })
      .from(users)
      .where(eq(users.tenantId, tenantId))
      .limit(500);
    const recipients = mentionRecipients(author, body, people.map((p) => p.username));
    const allowed: string[] = [];
    for (const recipient of recipients) {
      const prefs = await this.getPreferencesWith(executor, recipient);
      const mention = prefs.find((p) => p.kind === 'mention');
      if (shouldNotify(preferenceMap(mention ? [{ kind: mention.kind, inApp: mention.inApp, email: mention.email }] : []), 'mention', 'in_app')) {
        allowed.push(recipient);
      }
    }
    if (allowed.length === 0) return;
    await executor.insert(notifications).values(
      allowed.map((recipient) => ({
        tenantId,
        recipient,
        title: `${author} mentioned you in ${where.label}`,
        body: JSON.stringify({ link: where.link, excerpt: excerpt(body) }),
      })),
    );
  }

  /* ---------------- Project conversations (staff side) ---------------- */

  /** Uses project_messages, the same thread the client sees in the portal. Staff posts carry the admin username. */
  async projectConversation(tenantId: string, projectId: number) {
    await this.requireProject(this.db, tenantId, projectId);
    return this.db
      .select()
      .from(projectMessages)
      .where(and(eq(projectMessages.tenantId, tenantId), eq(projectMessages.projectId, projectId)))
      .orderBy(asc(projectMessages.id))
      .limit(300);
  }

  async postProjectMessage(tenantId: string, actor: string, ip: string, projectId: number, body: string) {
    return this.db.transaction(async (tx) => {
      await this.requireProject(tx, tenantId, projectId);
      await lockWritableProject(tx, projectId);
      const [row] = await tx
        .insert(projectMessages)
        .values({ tenantId, projectId, authorType: 'admin', authorName: actor, body })
        .returning();
      await this.audit.record(actor, `messaging.project.post:${projectId}:${row.id}`, ip, tx, undefined, tenantId);
      await this.notifyMentions(tx, tenantId, actor, body, { label: `project ${projectId}`, link: `/admin/dashboard/projects/${projectId}` });
      return row;
    });
  }

  /** Messages and meetings for one project in one list, newest first. */
  async projectHistory(tenantId: string, projectId: number) {
    await this.requireProject(this.db, tenantId, projectId);
    const [msgs, mtgs] = await Promise.all([
      this.db
        .select()
        .from(projectMessages)
        .where(and(eq(projectMessages.tenantId, tenantId), eq(projectMessages.projectId, projectId)))
        .orderBy(desc(projectMessages.id))
        .limit(200),
      this.db
        .select()
        .from(internalMeetings)
        .where(and(eq(internalMeetings.tenantId, tenantId), eq(internalMeetings.projectId, projectId)))
        .orderBy(desc(internalMeetings.id))
        .limit(100),
    ]);
    const items: FeedItem[] = [
      ...msgs.map((m) => ({
        kind: 'project_message' as const,
        id: `project_message:${m.id}`,
        at: m.createdAt.toISOString(),
        title: `${m.authorType === 'client' ? 'Client' : 'Staff'}: ${m.authorName}`,
        detail: excerpt(m.body),
      })),
      ...mtgs.map((m) => ({
        kind: 'meeting' as const,
        id: `meeting:${m.id}`,
        at: m.createdAt.toISOString(),
        title: `${m.status === 'cancelled' ? 'Cancelled meeting' : 'Meeting'}: ${m.title}`,
        detail: m.startsAt.toISOString(),
      })),
    ];
    return newestFirst(items, 200);
  }

  /* ---------------- Meetings ---------------- */

  /** Meetings the admin organizes or is invited to, from the last 30 days on, each with its attendee list. */
  async listMeetings(tenantId: string, me: string) {
    const since = new Date(Date.now() - MEETING_LOOKBACK_DAYS * DAY_MS);
    const mine = await this.db
      .select({ id: meetingAttendees.meetingId })
      .from(meetingAttendees)
      .where(and(eq(meetingAttendees.tenantId, tenantId), eq(meetingAttendees.username, me)));
    const ids = mine.map((m) => m.id);
    if (ids.length === 0) return [];
    const rows = await this.db
      .select()
      .from(internalMeetings)
      .where(and(eq(internalMeetings.tenantId, tenantId), inArray(internalMeetings.id, ids), gt(internalMeetings.startsAt, since)))
      .orderBy(asc(internalMeetings.startsAt))
      .limit(200);
    if (rows.length === 0) return [];
    const people = await this.db
      .select()
      .from(meetingAttendees)
      .where(and(eq(meetingAttendees.tenantId, tenantId), inArray(meetingAttendees.meetingId, rows.map((r) => r.id))));
    return rows.map((r) => ({ ...r, attendees: people.filter((p) => p.meetingId === r.id).map((p) => p.username).sort() }));
  }

  async createMeeting(tenantId: string, actor: string, ip: string, input: MeetingInput) {
    const plan = planMeeting(input, actor, Date.now());
    if (!plan.ok) throw new BadRequestException(plan.error);
    const meeting = plan.value;

    return this.db.transaction(async (tx) => {
      // Serialises meeting creation so two requests cannot both pass the overlap check.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${'messaging.meetings:' + tenantId}))`);
      await this.requireUsers(tx, tenantId, meeting.participants);
      if (meeting.projectId !== null) await this.requireProject(tx, tenantId, meeting.projectId);
      await this.assertNoOverlap(tx, tenantId, meeting);

      const [row] = await tx
        .insert(internalMeetings)
        .values({
          tenantId,
          title: meeting.title,
          organizerUsername: actor,
          startsAt: new Date(meeting.startMs),
          durationMinutes: meeting.durationMinutes,
          projectId: meeting.projectId,
          videoUrl: meeting.videoUrl,
        })
        .returning();
      await tx.insert(meetingAttendees).values(meeting.participants.map((username) => ({ tenantId, meetingId: row.id, username })));
      await this.audit.record(actor, `messaging.meeting.create:${row.id}:attendees=${meeting.participants.length}`, ip, tx, undefined, tenantId);
      return { ...row, attendees: [...meeting.participants].sort() };
    });
  }

  /** Cancels instead of deleting, so the record and its invitees stay visible. Only the organizer may cancel. */
  async cancelMeeting(tenantId: string, actor: string, ip: string, id: number) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(internalMeetings)
        .where(and(eq(internalMeetings.tenantId, tenantId), eq(internalMeetings.id, id)))
        .limit(1);
      if (!row) throw new NotFoundException('Meeting not found');
      if (!canCancelMeeting(row.organizerUsername, actor)) throw new ForbiddenException('Only the organizer can cancel this meeting');
      if (row.status === 'cancelled') return row;
      const [updated] = await tx
        .update(internalMeetings)
        .set({ status: 'cancelled', cancelledAt: new Date() })
        .where(and(eq(internalMeetings.tenantId, tenantId), eq(internalMeetings.id, id)))
        .returning();
      await this.audit.record(actor, `messaging.meeting.cancel:${id}`, ip, tx, undefined, tenantId);
      return updated;
    });
  }

  /* ---------------- Activity feed ---------------- */

  /** Last 50 items across messages, channel posts, meetings and notifications the admin can see, newest first. */
  async activityFeed(tenantId: string, me: string): Promise<FeedItem[]> {
    const [direct, posts, mine, alerts] = await Promise.all([
      this.db
        .select()
        .from(directMessages)
        .where(and(eq(directMessages.tenantId, tenantId), sql`(${directMessages.senderUsername} = ${me} or ${directMessages.recipientUsername} = ${me})`))
        .orderBy(desc(directMessages.id))
        .limit(FEED_LIMIT),
      this.db
        .select({ id: channelMessages.id, channelId: channelMessages.channelId, author: channelMessages.authorUsername, body: channelMessages.body, createdAt: channelMessages.createdAt, name: channels.name })
        .from(channelMessages)
        .innerJoin(channelMembers, and(eq(channelMembers.channelId, channelMessages.channelId), eq(channelMembers.username, me), eq(channelMembers.tenantId, tenantId)))
        .innerJoin(channels, and(eq(channels.id, channelMessages.channelId), eq(channels.tenantId, tenantId)))
        .where(eq(channelMessages.tenantId, tenantId))
        .orderBy(desc(channelMessages.id))
        .limit(FEED_LIMIT),
      this.db
        .select({ id: internalMeetings.id, title: internalMeetings.title, status: internalMeetings.status, startsAt: internalMeetings.startsAt, createdAt: internalMeetings.createdAt })
        .from(internalMeetings)
        .innerJoin(meetingAttendees, and(eq(meetingAttendees.meetingId, internalMeetings.id), eq(meetingAttendees.tenantId, tenantId)))
        .where(and(eq(internalMeetings.tenantId, tenantId), eq(meetingAttendees.username, me)))
        .orderBy(desc(internalMeetings.id))
        .limit(FEED_LIMIT),
      this.db
        .select({ id: notifications.id, title: notifications.title, body: notifications.body, createdAt: notifications.createdAt })
        .from(notifications)
        .where(and(eq(notifications.tenantId, tenantId), eq(notifications.recipient, me)))
        .orderBy(desc(notifications.id))
        .limit(FEED_LIMIT),
    ]);

    const items: FeedItem[] = [
      ...direct.map((m) => ({
        kind: 'message' as const,
        id: `message:${m.id}`,
        at: m.createdAt.toISOString(),
        title: m.senderUsername === me ? `You wrote to ${m.recipientUsername}` : `Message from ${m.senderUsername}`,
        detail: excerpt(m.body),
      })),
      ...posts.map((p) => ({
        kind: 'channel' as const,
        id: `channel:${p.id}`,
        at: p.createdAt.toISOString(),
        title: `${p.author} in ${p.name}`,
        detail: excerpt(p.body),
      })),
      ...mine.map((m) => ({
        kind: 'meeting' as const,
        id: `meeting:${m.id}`,
        at: m.createdAt.toISOString(),
        title: `${m.status === 'cancelled' ? 'Cancelled: ' : 'Meeting: '}${m.title}`,
        detail: m.startsAt.toISOString(),
      })),
      ...alerts.map((n) => ({
        kind: 'notification' as const,
        id: `notification:${n.id}`,
        at: n.createdAt.toISOString(),
        title: n.title,
        detail: n.body ? excerpt(n.body) : null,
      })),
    ];
    return newestFirst(items, FEED_LIMIT);
  }

  /* ---------------- Notification preferences ---------------- */

  async getPreferences(me: string) {
    return this.getPreferencesWith(this.db, me);
  }

  async setPreferences(me: string, ip: string, prefs: Array<{ kind: (typeof NOTIFICATION_KINDS)[number]; inApp: boolean; email: boolean }>) {
    return this.db.transaction(async (tx) => {
      for (const p of prefs) {
        await tx
          .insert(notificationPreferences)
          .values({ username: me, kind: p.kind, inApp: p.inApp, email: p.email })
          .onConflictDoUpdate({
            target: [notificationPreferences.username, notificationPreferences.kind],
            set: { inApp: p.inApp, email: p.email, updatedAt: new Date() },
          });
      }
      await this.audit.record(me, `messaging.preferences.update:${prefs.map((p) => p.kind).join(',')}`, ip, tx);
      return this.getPreferencesWith(tx, me);
    });
  }

  private async getPreferencesWith(executor: Db, me: string) {
    const rows = await executor
      .select({ kind: notificationPreferences.kind, inApp: notificationPreferences.inApp, email: notificationPreferences.email })
      .from(notificationPreferences)
      .where(eq(notificationPreferences.username, me));
    return fullPreferences(rows);
  }

  /* ---------------- Private helpers ---------------- */

  private async requireChannel(executor: Db, tenantId: string, channelId: number) {
    const [row] = await executor
      .select({ id: channels.id })
      .from(channels)
      .where(and(eq(channels.tenantId, tenantId), eq(channels.id, channelId)))
      .limit(1);
    if (!row) throw new NotFoundException('Channel not found');
    return row;
  }

  private async requireMember(executor: Db, tenantId: string, username: string, channelId: number) {
    await this.requireChannel(executor, tenantId, channelId);
    const [row] = await executor
      .select({ id: channelMembers.id })
      .from(channelMembers)
      .where(and(eq(channelMembers.tenantId, tenantId), eq(channelMembers.channelId, channelId), eq(channelMembers.username, username)))
      .limit(1);
    if (!row) throw new ForbiddenException('Join this channel to read or post');
  }

  private async requireProject(executor: Db, tenantId: string, projectId: number) {
    const [row] = await executor
      .select({ id: projects.id })
      .from(projects)
      .where(and(eq(projects.tenantId, tenantId), eq(projects.id, projectId)))
      .limit(1);
    if (!row) throw new NotFoundException('Project not found');
    return row;
  }

  private async requireUsers(executor: Db, tenantId: string, usernames: string[]) {
    const found = await executor
      .select({ username: users.username })
      .from(users)
      .where(and(eq(users.tenantId, tenantId), inArray(users.username, usernames)));
    const known = new Set(found.map((u) => u.username));
    const unknown = usernames.filter((u) => !known.has(u));
    if (unknown.length) throw new BadRequestException(`Unknown admin: ${unknown.join(', ')}`);
  }

  /** Looks at scheduled meetings that could overlap, for the people invited, and refuses if any of them is busy. */
  private async assertNoOverlap(executor: Db, tenantId: string, meeting: MeetingPlan) {
    const slot = spanOf(meeting.startMs, meeting.durationMinutes);
    // A meeting can run at most MAX_MEETING_MINUTES, so any clash starts within that slot before this one.
    const earliest = new Date(slot.start - MAX_MEETING_MINUTES * 60_000);
    const rows = await executor
      .select({ username: meetingAttendees.username, startsAt: internalMeetings.startsAt, durationMinutes: internalMeetings.durationMinutes })
      .from(internalMeetings)
      .innerJoin(meetingAttendees, and(eq(meetingAttendees.meetingId, internalMeetings.id), eq(meetingAttendees.tenantId, tenantId)))
      .where(
        and(
          eq(internalMeetings.tenantId, tenantId),
          eq(internalMeetings.status, 'scheduled'),
          gt(internalMeetings.startsAt, earliest),
          lt(internalMeetings.startsAt, new Date(slot.end)),
          inArray(meetingAttendees.username, meeting.participants),
        ),
      );
    const busy = rows.map((r) => ({ username: r.username, ...spanOf(r.startsAt.getTime(), r.durationMinutes) }));
    const clashes = findConflicts(slot, busy, meeting.participants);
    if (clashes.length) throw new ConflictException(`Overlaps another meeting for: ${clashes.join(', ')}`);
  }
}
