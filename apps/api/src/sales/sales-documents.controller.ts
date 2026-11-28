import { Controller, Get, Ip, Param, Query, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AdminGuard } from '../auth/admin.guard';
import { AuditService } from '../common/audit.service';
import { idParam } from '../common/validate';
import { SalesDocumentsService } from './sales-documents.service';

function safeFileName(number: string): string {
  return number.replace(/[^A-Za-z0-9._-]/g, '-');
}

function sendPdf(res: Response, buffer: Buffer, fileName: string): void {
  res.set({
    'Content-Type': 'application/pdf',
    'Content-Disposition': `attachment; filename="${fileName}.pdf"`,
    'Content-Length': String(buffer.length),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.send(buffer);
}

@Controller('admin/sales')
@UseGuards(AdminGuard)
export class SalesDocumentsController {
  constructor(private readonly docs: SalesDocumentsService, private readonly audit: AuditService) {}

  @Get('quotes/:id/pdf')
  async quotePdf(@Param('id') id: string, @Req() req: Request & { adminUser?: string }, @Ip() ip: string, @Res() res: Response) {
    const n = idParam(id);
    const { buffer, number } = await this.docs.quoteDocument(n);
    await this.audit.record(req.adminUser as string, `pdf.quote:${n}`, ip);
    sendPdf(res, buffer, safeFileName(number));
  }

  @Get('quotes/:id/proposal.pdf')
  async proposalPdf(
    @Param('id') id: string,
    @Query('template') template: string,
    @Req() req: Request & { adminUser?: string },
    @Ip() ip: string,
    @Res() res: Response,
  ) {
    const quoteId = idParam(id);
    const templateId = idParam(template ?? '');
    const { buffer, number } = await this.docs.proposalDocument(quoteId, templateId);
    await this.audit.record(req.adminUser as string, `pdf.proposal:${quoteId}:${templateId}`, ip);
    sendPdf(res, buffer, safeFileName(`Proposal-${number}`));
  }

  @Get('invoices/:id/pdf')
  async invoicePdf(@Param('id') id: string, @Req() req: Request & { adminUser?: string }, @Ip() ip: string, @Res() res: Response) {
    const n = idParam(id);
    const { buffer, number } = await this.docs.invoiceDocument(n);
    await this.audit.record(req.adminUser as string, `pdf.invoice:${n}`, ip);
    sendPdf(res, buffer, safeFileName(number));
  }
}
