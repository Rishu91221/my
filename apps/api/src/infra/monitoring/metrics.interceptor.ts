import { CallHandler, ExecutionContext, HttpException, Injectable, NestInterceptor } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';
import { MetricsRegistry, routeLabel } from './metrics.rules';

/** Times every request and records it. Recording never changes the response. */
@Injectable()
export class MetricsInterceptor implements NestInterceptor {
  constructor(private readonly registry: MetricsRegistry) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<Request & { route?: { path?: string } }>();
    const res = http.getResponse<Response>();
    const start = process.hrtime.bigint();
    const route = routeLabel(req.route?.path ?? req.path ?? '/');
    const seconds = () => Number(process.hrtime.bigint() - start) / 1e9;

    return next.handle().pipe(
      tap({
        next: () => this.registry.record(req.method, route, res.statusCode, seconds()),
        error: (err: unknown) => {
          const status = err instanceof HttpException ? err.getStatus() : 500;
          this.registry.record(req.method, route, status, seconds());
        },
      }),
    );
  }
}
