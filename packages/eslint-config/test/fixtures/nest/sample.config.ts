// Fixture do preset `nest`: arquivos *.config.ts ficam sem type-checking
// (bloco `rh/nest/untyped-files`). Com tipos, `JSON.parse` (retorna `any`)
// acusaria `no-unsafe-assignment` e `no-unsafe-member-access`. E se uma regra
// do plugin nestjs-typed rodar aqui, o ESLint quebra com
// "You have used a rule which requires type information".
const parsed = JSON.parse('{"value": 1}');

export default { value: parsed.value };
