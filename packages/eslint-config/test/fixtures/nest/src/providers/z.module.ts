import { Module } from '@nestjs/common';
import { ProvidedService } from './a.service';

@Module({ providers: [ProvidedService] })
export class ProvidersModule {}
