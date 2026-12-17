import { z } from 'zod';

export const retainResolutionParamsSchema = z.object({
  resolutionId: z.string().uuid('Resolution ID must be a valid UUID.'),
});