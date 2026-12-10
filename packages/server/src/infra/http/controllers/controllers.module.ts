import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from '../../auth/auth.module';
import { EnvModule } from '../../env/env.module';
import { throttlingOptions } from '../throttling';
import { AuthController } from './auth/auth.controller';
import { HealthController } from './health/health.controller';

@Module({
  imports: [EnvModule, AuthModule, ThrottlerModule.forRoot(throttlingOptions)],
  controllers: [HealthController, AuthController],
})
export class ControllersModule {}
