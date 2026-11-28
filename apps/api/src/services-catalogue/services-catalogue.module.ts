import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AdminCatalogueController, CatalogueController } from './catalogue.controller';
import { CatalogueService } from './catalogue.service';

@Module({
  imports: [AuthModule],
  controllers: [CatalogueController, AdminCatalogueController],
  providers: [CatalogueService],
})
export class ServicesCatalogueModule {}
