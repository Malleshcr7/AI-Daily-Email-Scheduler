export function getUserId(): string | null {
  return process.env.USER_ID ?? null;
}
