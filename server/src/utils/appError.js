/**
 * Application HTTP error with structured code and status.
 */
export class AppError extends Error {
  constructor(statusCode, code, message, details = undefined) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    if (details !== undefined) {
      this.details = details;
    }
  }
}

/**
 * Normalizes PostgreSQL / PostgREST errors into safe client-facing AppErrors
 * without exposing raw SQL or internal schema details.
 */
export function mapDatabaseError(error, fallbackMessage = 'Database operation failed.') {
  if (!error) {
    return new AppError(500, 'DATABASE_ERROR', fallbackMessage);
  }

  if (error instanceof AppError) {
    return error;
  }

  const code = error.code || '';
  const message = error.message || fallbackMessage;

  if (code === '42501') {
    return new AppError(403, 'FORBIDDEN', 'You do not have permission to perform this action.');
  }

  if (code === '23505') {
    return new AppError(409, 'CONFLICT', 'A conflicting record already exists.');
  }

  if (code === '23503') {
    if (message.includes('assigned_to')) {
      return new AppError(
        400,
        'INVALID_ASSIGNEE',
        'Assigned user must be a member of this organization.'
      );
    }
    return new AppError(400, 'INVALID_REFERENCE', 'Referenced entity does not exist in this organization.');
  }

  if (code === '23514' || code === '22P02') {
    return new AppError(400, 'CONSTRAINT_VIOLATION', 'Submitted data violates field constraints.');
  }

  if (code === 'P0001') {
    return new AppError(400, 'VALIDATION_ERROR', message);
  }

  return new AppError(500, 'DATABASE_ERROR', fallbackMessage);
}
