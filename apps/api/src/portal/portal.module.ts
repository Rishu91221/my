import { ClientMeetingsController } from './client-meetings.controller';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ProjectsModule } from '../projects/projects.module';
import { SalesModule } from '../sales/sales.module';
import { ClientAccountsController } from './client-accounts.controller';
import { ClientExtrasController } from './client-extras.controller';
import { ClientExtrasService } from './client-extras.service';
import { SupportModule } from '../support/support.module';
import { LifecycleModule } from '../lifecycle/lifecycle.module';
import { ClientAuthService } from './client-auth.service';
import { ClientGuard } from './client.guard';
import { PortalController } from './portal.controller';
import { PortalService } from './portal.service';
import { ClientNotificationsController } from './client-notifications.controller';
import { ClientNotificationsService } from './client-notifications.service';
import { ClientCompanyController } from './client-company.controller';
import { ClientCompanyService } from './client-company.service';
import { ClientGrantsService } from './client-grants.service';

@Module({
  imports: [AuthModule, SalesModule, ProjectsModule, SupportModule, LifecycleModule],
  controllers: [PortalController, ClientAccountsController, ClientExtrasController, ClientNotificationsController, ClientCompanyController, ClientMeetingsController],
  providers: [ClientAuthService, ClientGuard, PortalService, ClientExtrasService, ClientNotificationsService, ClientCompanyService, ClientGrantsService],
})
export class PortalModule {}
