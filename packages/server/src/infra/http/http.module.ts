import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ControllersModule } from './controllers/controllers.module';
import { ConcurrentUpdateErrorFilter } from './filters/concurrent-update-error.filter';

@Module({
  imports: [ControllersModule],
  providers: [{ provide: APP_FILTER, useClass: ConcurrentUpdateErrorFilter }],
})
export class HttpModule {}
