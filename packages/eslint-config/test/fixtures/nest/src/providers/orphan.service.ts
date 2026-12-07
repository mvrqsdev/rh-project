// Fixture da regra `injectable-should-be-provided`: nenhum módulo registra.
import { Injectable } from '@nestjs/common';

@Injectable()
export class OrphanService {}
