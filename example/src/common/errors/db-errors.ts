import { QueryFailedError } from 'typeorm';

/** PostgreSQL unique_violation (23505). */
export function isUniqueViolation(err: unknown): boolean {
  return err instanceof QueryFailedError && (err.driverError as { code?: string } | undefined)?.code === '23505';
}
