import { Module } from '@nestjs/common';
import { AuthModule } from '../../auth/auth.module';
import { TrackerController } from './tracker.controller';
import { TrackerService } from './tracker.service';

@Module({ imports: [AuthModule], controllers: [TrackerController], providers: [TrackerService] })
export class TrackersModule {}
