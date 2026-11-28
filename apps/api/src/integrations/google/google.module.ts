import { Module } from '@nestjs/common';
import { AuthModule } from '../../auth/auth.module';
import { AuditService } from '../../common/audit.service';
import { GoogleAuthService } from './google-auth.service';
import { GoogleCalendarController } from './google-calendar.controller';
import { GoogleCalendarService } from './google-calendar.service';
import { GoogleReportsController } from './google-reports.controller';
import { GoogleReportsService } from './google-reports.service';

@Module({
  imports: [AuthModule],
  controllers: [GoogleReportsController, GoogleCalendarController],
  providers: [GoogleAuthService, GoogleReportsService, GoogleCalendarService, AuditService],
  exports: [GoogleReportsService, GoogleCalendarService],
})
export class GoogleModule {}
