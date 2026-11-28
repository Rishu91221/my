import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { SeoReportController } from './seo-report.controller';

@Module({ imports: [AuthModule], controllers: [SeoReportController] })
export class SeoReportModule {}
