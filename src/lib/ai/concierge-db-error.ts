export function conciergeDatabaseErrorMessage(error: unknown, fallback: string): string {
  const code =
    error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
      ? error.code
      : '';
  const message = error instanceof Error ? error.message.toLowerCase() : '';

  if (code === 'P2021' || message.includes('does not exist in the current database')) {
    return 'Concierge database tables are missing. Apply the pending Prisma migration before saving.';
  }
  if (
    code === 'P1001' ||
    code === 'P1002' ||
    message.includes("can't reach database server") ||
    message.includes('database connection timed out')
  ) {
    return 'Postgres is unavailable. Check the DATABASE_URL and Supabase connection.';
  }
  return fallback;
}
