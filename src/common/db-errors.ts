/** PostgreSQL unique_violation. TypeORM은 드라이버 에러를 한 번 감싸므로 양쪽을 본다. */
export function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; driverError?: { code?: string } };
  return e?.code === "23505" || e?.driverError?.code === "23505";
}
