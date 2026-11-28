import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, gt } from 'drizzle-orm';
import { randomBytes } from 'crypto';
import { AuditService } from '../common/audit.service';
import { decryptField, encryptField } from '../common/crypto';
import { ConfigToken } from '../config.token';
import type { Env } from '../config';
import { DB, Db } from '../db/db.module';
import { chatMessages, chatSessions } from '../db/schema';
import { validateChatMessage } from './chat.rules';

@Injectable()
export class ChatService {
  constructor(@Inject(DB) private readonly db: Db, @Inject(ConfigToken) private readonly env: Env, private readonly audit: AuditService) {}

  private open(tenantId: string, token: string) {
    return this.db
      .select()
      .from(chatSessions)
      .where(and(eq(chatSessions.tenantId, tenantId), eq(chatSessions.token, token)))
      .limit(1);
  }

  async createSession(tenantId: string) {
    const token = randomBytes(24).toString('hex');
    const [row] = await this.db.insert(chatSessions).values({ tenantId, token }).returning({ token: chatSessions.token });
    return { token: row.token };
  }

  /** A visitor's message. Refused once the conversation has been closed by the team. */
  async visitorSend(tenantId: string, token: string, raw: unknown) {
    const body = validateChatMessage(raw);
    if (!body.ok) throw new BadRequestException(body.problems.join('. '));
    return this.db.transaction(async (tx) => {
      const [session] = await tx
        .select()
        .from(chatSessions)
        .where(and(eq(chatSessions.tenantId, tenantId), eq(chatSessions.token, token)))
        .limit(1)
        .for('update');
      if (!session) throw new NotFoundException('This chat was not found');
      if (session.status === 'closed') throw new ConflictException('This chat has ended. Start a new one to keep talking.');
      const now = new Date();
      const [msg] = await tx
        .insert(chatMessages)
        .values({ tenantId, sessionId: session.id, author: 'visitor', bodyEnc: encryptField(body.value, this.env.AES_SECRET_KEY), createdAt: now })
        .returning({ id: chatMessages.id });
      await tx.update(chatSessions).set({ lastMessageAt: now }).where(eq(chatSessions.id, session.id));
      return { id: msg.id };
    });
  }

  /** Messages after a given id, oldest first. The visitor's browser asks again with the last id it has. */
  async visitorList(tenantId: string, token: string, after: number) {
    const [session] = await this.open(tenantId, token);
    if (!session) throw new NotFoundException('This chat was not found');
    const rows = await this.db
      .select()
      .from(chatMessages)
      .where(and(eq(chatMessages.sessionId, session.id), gt(chatMessages.id, after)))
      .orderBy(asc(chatMessages.id))
      .limit(100);
    return {
      status: session.status,
      messages: rows.map((r) => ({
        id: r.id,
        author: r.author,
        body: decryptField(r.bodyEnc, this.env.AES_SECRET_KEY),
        createdAt: r.createdAt,
      })),
    };
  }

  async adminList(tenantId: string, status: string | null) {
    const where = status
      ? and(eq(chatSessions.tenantId, tenantId), eq(chatSessions.status, status))
      : eq(chatSessions.tenantId, tenantId);
    return this.db.select().from(chatSessions).where(where).orderBy(desc(chatSessions.lastMessageAt)).limit(100);
  }

  async adminMessages(tenantId: string, id: number) {
    const [session] = await this.db
      .select()
      .from(chatSessions)
      .where(and(eq(chatSessions.tenantId, tenantId), eq(chatSessions.id, id)))
      .limit(1);
    if (!session) throw new NotFoundException('Chat not found');
    const rows = await this.db
      .select()
      .from(chatMessages)
      .where(eq(chatMessages.sessionId, id))
      .orderBy(asc(chatMessages.id))
      .limit(500);
    return {
      session,
      messages: rows.map((r) => ({ id: r.id, author: r.author, body: decryptField(r.bodyEnc, this.env.AES_SECRET_KEY), createdAt: r.createdAt })),
    };
  }

  async agentReply(tenantId: string, actor: string, ip: string | null, id: number, raw: unknown) {
    const body = validateChatMessage(raw);
    if (!body.ok) throw new BadRequestException(body.problems.join('. '));
    return this.db.transaction(async (tx) => {
      const [session] = await tx
        .select()
        .from(chatSessions)
        .where(and(eq(chatSessions.tenantId, tenantId), eq(chatSessions.id, id)))
        .limit(1)
        .for('update');
      if (!session) throw new NotFoundException('Chat not found');
      if (session.status === 'closed') throw new ConflictException('This chat is closed');
      const now = new Date();
      const [msg] = await tx
        .insert(chatMessages)
        .values({ tenantId, sessionId: id, author: 'agent', bodyEnc: encryptField(body.value, this.env.AES_SECRET_KEY), createdAt: now })
        .returning({ id: chatMessages.id });
      await tx.update(chatSessions).set({ lastMessageAt: now, handledBy: session.handledBy ?? actor }).where(eq(chatSessions.id, id));
      await this.audit.record(actor, 'chat.reply', ip, tx, { before: {}, after: { sessionId: id } }, tenantId);
      return { id: msg.id };
    });
  }

  async close(tenantId: string, actor: string, ip: string | null, id: number) {
    return this.db.transaction(async (tx) => {
      const [session] = await tx
        .select()
        .from(chatSessions)
        .where(and(eq(chatSessions.tenantId, tenantId), eq(chatSessions.id, id)))
        .limit(1)
        .for('update');
      if (!session) throw new NotFoundException('Chat not found');
      if (session.status === 'closed') return session;
      const now = new Date();
      const [row] = await tx
        .update(chatSessions)
        .set({ status: 'closed', closedAt: now, handledBy: session.handledBy ?? actor })
        .where(eq(chatSessions.id, id))
        .returning();
      await this.audit.record(actor, 'chat.close', ip, tx, { before: { status: session.status }, after: { status: 'closed' } }, tenantId);
      return row;
    });
  }
}
