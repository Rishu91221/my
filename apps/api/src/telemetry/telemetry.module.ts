import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { LatencyInterceptor } from './latency.interceptor';
import { LatencyStore } from './latency.store';
import { TelemetryAdminController, VitalsPublicController } from './telemetry.controller';
import { TelemetryService } from './telemetry.service';

@Module({
  controllers: [VitalsPublicController, TelemetryAdminController],
  providers: [
    LatencyStore,
    TelemetryService,
    // Global: every request in the API is timed.
    { provide: APP_INTERCEPTOR, useClass: LatencyInterceptor },
  ],
  exports: [TelemetryService],
})
export class TelemetryModule {}
