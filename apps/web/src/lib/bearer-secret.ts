import { timingSafeEqual } from "crypto";

/** Constant-time string compare, so response timing can't leak how much of a secret matched */
export function secretsMatch(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** True when the request carries `Authorization: Bearer <secret>`. Always false when no secret is set. */
export function hasBearerSecret(request: Request, secret: string | undefined): boolean {
  if (!secret) return false;
  const given = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  return secretsMatch(given, secret);
}
