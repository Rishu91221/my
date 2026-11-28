import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { acceptRequestId, logLine, pathOnly } from './monitoring.rules';

/**
 * Gives every request an id (kept if the client sent a safe one), returns it in X-Request-Id, and writes one
 * JSON line when the response finishes. The line carries method, path, status and duration, never the body.
 */
export function requestContext(req: Request & { requestId?: string }, res: Response, next: NextFunction): void {
  const id = acceptRequestId(req.headers['x-request-id'] as string | undefined, () => randomUUID());
  req.requestId = id;
  res.setHeader('X-Request-Id', id);
  const started = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - started) / 1e6;
    console.log(
      logLine(
        { level: 'info', requestId: id, method: req.method, path: pathOnly(req.originalUrl ?? req.url), status: res.statusCode, durationMs: Math.round(durationMs) },
        new Date(),
      ),
    );
  });
  next();
}
