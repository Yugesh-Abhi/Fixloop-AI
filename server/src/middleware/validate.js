import { AppError } from '../utils/appError.js';

/**
 * Validates req[source] ('body' | 'query' | 'params') against a Zod schema
 * and stores parsed output in req.validated[source] (and updates req[source] for body/params).
 */
export function validate(schema, source = 'body') {
  return (req, _res, next) => {
    const result = schema.safeParse(req[source]);

    if (!result.success) {
      const issues = result.error.issues.map((issue) => ({
        path: issue.path.join('.') || source,
        message: issue.message,
      }));
      return next(
        new AppError(400, 'VALIDATION_ERROR', 'Request validation failed.', issues)
      );
    }

    req.validated = req.validated || {};
    req.validated[source] = result.data;

    if (source === 'body' || source === 'params') {
      req[source] = result.data;
    }

    return next();
  };
}
