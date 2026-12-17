import { z } from 'zod';

export const ORGANIZATION_SELECT_FIELDS =
  'id, name, slug, hindsight_bank_id, provisioning_status, provisioning_error, provisioned_at, created_by, created_at, updated_at';

export const createOrganizationSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Organization name must be at least 2 characters.')
      .max(80, 'Organization name cannot exceed 80 characters.'),
    slug: z
      .string()
      .trim()
      .min(2, 'Slug must be at least 2 characters.')
      .max(80, 'Slug cannot exceed 80 characters.')
      .regex(
        /^[a-z0-9-]+$/,
        'Slug must contain only lowercase letters, numbers, and hyphens.'
      ),
  })
  .strict();
