// Fixture da regra `injectable-should-be-provided`: registrado em z.module.ts.
// O nome começa com "a" para o service vir antes do módulo na ordem do lint.
import { Injectable } from '@nestjs/common';

@Injectable()
export class ProvidedService {}
