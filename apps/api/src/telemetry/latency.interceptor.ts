import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable } from 'rxjs';
import { LatencyStore } from './latency.store';
import { budgetWatch } from './budget-watch.instance';

/**
 * Times every HTTP request from arrival to the response finishing, including error responses, which
 * is when the client actually waited. Recorded under the route template, so /v1/admin/cms/home and
 * /v1/admin/cms/about share one row.
 */
@Injectable()
export class LatencyInterceptor implements NestInterceptor {
  constructor(private readonly store: LatencyStore) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (ctx.getType() !== 'http') return next.handle();
    const req = ctx.switchToHttp().getRequest<Request & { route?: { path?: string } }>();
    const res = ctx.switchToHttp().getResponse<Response>();
    const started = process.hrtime.bigint();
    res.once('finish', () => {
      const ms = Number(process.hrtime.bigint() - started) / 1e6;
      const template = typeof req.route?.path === 'string' ? req.route.path : 'unmatched';
      this.store.record(`${req.method} ${template}`, ms);
      void budgetWatch.observe(req.method, template, ms);
    });
    return next.handle();
  }
}
