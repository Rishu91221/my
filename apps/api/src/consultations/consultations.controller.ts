import { Body, Controller, Get, Ip, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard';
import { idParam } from '../common/validate';
import { ConsultationsService } from './consultations.service';

/** Public booking endpoint. Unauthenticated, protected by rate limit and Turnstile. */
@Controller('public/consultations')
export class ConsultationsPublicController {
  constructor(private readonly consultations: ConsultationsService) {}

  @Post()
  book(@Body() body: unknown, @Ip() ip: string) {
    return this.consultations.book(body, ip);
  }
}

@Controller('admin/consultations')
@UseGuards(AdminGuard)
export class ConsultationsAdminController {
  constructor(private readonly consultations: ConsultationsService) {}

  @Get()
  list() {
    return this.consultations.list();
  }

  @Patch(':id/status')
  setStatus(@Param('id') id: string, @Body() body: unknown) {
    return this.consultations.setStatus(idParam(id), body);
  }
}
