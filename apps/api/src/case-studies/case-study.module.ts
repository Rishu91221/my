import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CaseStudyAdminController, CaseStudyPublicController } from './case-study.controller';
import { CaseStudyService } from './case-study.service';

@Module({
  imports: [AuthModule],
  controllers: [CaseStudyAdminController, CaseStudyPublicController],
  providers: [CaseStudyService],
  exports: [CaseStudyService],
})
export class CaseStudyModule {}
