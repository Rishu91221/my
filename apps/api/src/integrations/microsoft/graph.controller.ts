import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../../auth/admin.guard';
import { GraphService } from './graph.service';

@Controller('admin/integrations/microsoft')
@UseGuards(AdminGuard)
export class GraphController {
  constructor(private readonly graph: GraphService) {}

  @Get('busy')
  busy(@Query('user') user = '', @Query('from') from = '', @Query('to') to = '') {
    return this.graph.busy(user, new Date(from), new Date(to));
  }
}
