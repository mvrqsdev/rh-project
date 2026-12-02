// Valores que sobrevivem a `JSON.stringify` → `JSON.parse` sem mudar.
// `Date`, `undefined`, classes e funções ficam de fora de propósito.
export type JsonPrimitive = string | number | boolean | null;

export type JsonValue =
  JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

export type JsonObject = { [key: string]: JsonValue };
