import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { formatErrorAlert, logLine, pathOnly, shouldAlert } from './monitoring.rules';
import { reportError } from './error-tracker';

let lastAlertAt = 0;

/**
 * Every error passes through here. It logs one JSON line, returns a generic message for server errors so
 * internal details never reach the browser, and sends a Telegram alert for 5xx errors at most once per cooldown.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly log = new Logger('Errors');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request & { requestId?: string }>();
    const res = ctx.getResponse<Response>();
    const status = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const requestId = req.requestId ?? 'unknown';
    const err = exception instanceof Error ? exception : new Error(String(exception));
    const path = pathOnly(req.originalUrl ?? req.url ?? '');

    if (status >= 500) {
      console.error(logLine({ level: 'error', requestId, status, method: req.method, path, error: err.name, message: err.message.slice(0, 300) }, new Date()));
      void this.alert({ status, method: req.method, path, requestId, name: err.name, message: err.message });
      void reportError(err, { requestId, method: req.method, path, status });
    } else {
      console.log(logLine({ level: 'warn', requestId, status, method: req.method, path }, new Date()));
    }

    const message = status >= 500 ? 'Something went wrong. Please try again.' : exception instanceof HttpException ? exception.message : 'Request failed';
    if (!res.headersSent) res.status(status).json({ statusCode: status, message, requestId });
  }

  private async alert(input: Parameters<typeof formatErrorAlert>[0]): Promise<void> {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    const chat = process.env.TELEGRAM_CHAT_ID;
    const now = Date.now();
    if (!token || !chat || !shouldAlert(lastAlertAt, now)) return;
    lastAlertAt = now;
    try {
      await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chat, text: formatErrorAlert(input), parse_mode: 'HTML' }),
        signal: AbortSignal.timeout(5_000),
      });
    } catch {
      // The error is already logged; a failed alert must not raise a second error.
    }
  }
}
