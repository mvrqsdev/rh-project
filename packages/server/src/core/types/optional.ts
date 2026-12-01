/**
 * Torna opcionais só as chaves `K` de `T`. Útil no `create` das entidades,
 * para campos com valor padrão (ex.: `createdAt`).
 *
 * @example
 * Optional<{ id: string; name: string; createdAt: Date }, 'createdAt'>
 * // { id: string; name: string; createdAt?: Date }
 */
export type Optional<T, K extends keyof T> = Pick<Partial<T>, K> & Omit<T, K>;
