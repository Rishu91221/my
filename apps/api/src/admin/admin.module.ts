import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AdminController } from './admin.controller';
import { AdminUsersController } from './admin-users.controller';
import { AdminUsersService } from './admin-users.service';
import { PermissionsController } from './permissions.controller';
import { PermissionsService } from './permissions.service';
import { ClientGrantsService } from '../portal/client-grants.service';

@Module({
  imports: [AuthModule],
  controllers: [AdminController, AdminUsersController, PermissionsController],
  providers: [AdminUsersService, PermissionsService, ClientGrantsService],
})
export class AdminModule {}
