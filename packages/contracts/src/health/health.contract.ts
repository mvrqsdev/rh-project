import { z } from 'zod';

// GET /health
export const healthResponseSchema = z.object({
  success: z.literal(true),
  /** Hora do servidor, ISO 8601 (UTC). */
  date: z.iso.datetime(),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
