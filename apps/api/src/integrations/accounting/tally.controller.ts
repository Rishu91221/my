import { Controller, Get, Param, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { AdminGuard } from '../../auth/admin.guard';
import { idParam } from '../../common/validate';
import { TallyService } from './tally.service';

@Controller('admin/integrations/tally')
@UseGuards(AdminGuard)
export class TallyController {
  constructor(private readonly tally: TallyService) {}

  @Get('invoices/:id')
  async invoice(@Param('id') id: string, @Res({ passthrough: true }) res: Response) {
    const out = await this.tally.invoiceXml(idParam(id));
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${out.filename}"`);
    return out.xml;
  }
}
