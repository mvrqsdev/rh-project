// Fixture do preset `nest`: `no-floating-promises` só funciona com
// type-checking, então ela prova que o projectService está ativo.
async function save(): Promise<void> {}

export function handler(): void {
  save();
}
