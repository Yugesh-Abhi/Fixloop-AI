
import { z } from 'zod';

export const runInvestigationParamsSchema = z.object({
  id: z.string().uuid('Incident ID must be a valid UUID.'),
});
