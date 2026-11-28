import { connect as netConnect, Socket } from 'node:net';
import { connect as tlsConnect } from 'node:tls';
import { RedisConfig } from '../cache/cache.rules';
import { encodeCommand, parseReply, RespValue } from './resp.rules';

const TIMEOUT_MS = 2_000;

type Pending = { resolve: (v: RespValue) => void; reject: (e: Error) => void; timer: NodeJS.Timeout };

/**
 * A small Redis client over one connection. Commands are answered in order. A failed or timed-out
 * connection fails every waiting command, and the next command reconnects.
 */
export class RedisClient {
  private socket: Socket | null = null;
  private buffer: Buffer = Buffer.alloc(0);
  private pending: Pending[] = [];
  private connecting: Promise<void> | null = null;

  constructor(private readonly cfg: RedisConfig) {}

  async send(args: Array<string | number>): Promise<RespValue> {
    await this.ensureConnected();
    return this.rawSend(args);
  }

  close(): void {
    this.drop(new Error('Redis connection closed'));
  }

  private ensureConnected(): Promise<void> {
    if (this.socket && !this.socket.destroyed) return Promise.resolve();
    if (this.connecting) return this.connecting;
    this.connecting = new Promise<void>((resolve, reject) => {
      const onError = (e: Error) => {
        this.connecting = null;
        reject(e);
      };
      const socket = this.cfg.tls
        ? tlsConnect({ host: this.cfg.host, port: this.cfg.port, servername: this.cfg.host })
        : netConnect({ host: this.cfg.host, port: this.cfg.port });
      socket.setNoDelay(true);
      socket.once('error', onError);
      socket.once('connect', async () => {
        socket.removeListener('error', onError);
        this.socket = socket;
        this.buffer = Buffer.alloc(0);
        socket.on('data', (chunk: Buffer) => this.onData(chunk));
        socket.on('error', (e: Error) => this.drop(e));
        socket.on('close', () => this.drop(new Error('Redis connection closed')));
        try {
          if (this.cfg.password) await this.rawSend(['AUTH', this.cfg.password]);
          if (this.cfg.db) await this.rawSend(['SELECT', this.cfg.db]);
          this.connecting = null;
          resolve();
        } catch (e) {
          this.drop(e instanceof Error ? e : new Error('Redis handshake failed'));
          this.connecting = null;
          reject(e);
        }
      });
    });
    return this.connecting;
  }

  private rawSend(args: Array<string | number>): Promise<RespValue> {
    return new Promise<RespValue>((resolve, reject) => {
      if (!this.socket) return reject(new Error('Redis is not connected'));
      const timer = setTimeout(() => this.drop(new Error('Redis did not answer in time')), TIMEOUT_MS);
      this.pending.push({ resolve, reject, timer });
      this.socket.write(encodeCommand(args));
    });
  }

  private onData(chunk: Buffer): void {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    for (;;) {
      let parsed: ReturnType<typeof parseReply>;
      try {
        parsed = parseReply(this.buffer, 0);
      } catch (e) {
        this.drop(e instanceof Error ? e : new Error('Malformed Redis reply'));
        return;
      }
      if (!parsed) return;
      this.buffer = this.buffer.subarray(parsed.next);
      const head = this.pending.shift();
      if (!head) continue;
      clearTimeout(head.timer);
      const v = parsed.value;
      if (v !== null && typeof v === 'object' && !Array.isArray(v) && 'error' in v) head.reject(new Error(v.error));
      else head.resolve(v);
    }
  }

  private drop(err: Error): void {
    const socket = this.socket;
    this.socket = null;
    this.buffer = Buffer.alloc(0);
    for (const p of this.pending.splice(0)) {
      clearTimeout(p.timer);
      p.reject(err);
    }
    if (socket && !socket.destroyed) socket.destroy();
  }
}
