import { Controller, Get, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { MetricsRegistry, tokenMatches } from './metrics.rules';

/**
 * The metrics endpoint. It is off unless METRICS_TOKEN is set, and then it answers only a request that presents that token
 * as a bearer token. A scraper such as Grafana Agent or the platform's collector sends the token.
 */
@Controller('metrics')
export class MetricsController {
  constructor(private readonly registry: MetricsRegistry) {}

  @Get()
  scrape(@Req() req: Request, @Res() res: Response): void {
    const expected = process.env.METRICS_TOKEN;
    if (!expected) {
      res.status(404).end();
      return;
    }
    const header = req.headers.authorization ?? '';
    const given = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!tokenMatches(given, expected)) {
      res.status(401).end();
      return;
    }
    res.type('text/plain; version=0.0.4').send(this.registry.render());
  }
}
