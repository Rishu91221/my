import { NextFunction, Request, Response } from 'express';
import { csrfDecision } from './csrf.rules';

/** Refuses state-changing requests that carry a session cookie from a non-allowed origin. */
export function csrfGuard(allowedOrigins: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const header = (name: string): string | undefined => {
      const v = req.headers[name];
      return Array.isArray(v) ? v[0] : v;
    };
    const decision = csrfDecision({
      method: req.method,
      cookieHeader: header('cookie'),
      origin: header('origin'),
      secFetchSite: header('sec-fetch-site'),
      allowedOrigins,
    });
    if (!decision.allowed) {
      res.status(403).json({ statusCode: 403, message: 'Cross-site request refused' });
      return;
    }
    next();
  };
}
