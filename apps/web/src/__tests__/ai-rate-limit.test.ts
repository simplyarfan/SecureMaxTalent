// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

// --- Mocks -----------------------------------------------------------------
const { checkRedisRateLimit } = vi.hoisted(() => ({ checkRedisRateLimit: vi.fn() }));
vi.mock("@apex-talent/utils/cache", () => ({ checkRedisRateLimit }));

import { limitAiRequests } from "@/lib/rate-limit";

const RESET_SECONDS = 42;

beforeEach(() => {
  vi.clearAllMocks();
});

describe("limitAiRequests", () => {
  it("lets a user through while they are under the limit, counted per user", async () => {
    checkRedisRateLimit.mockResolvedValue({ allowed: true, remaining: 9, resetIn: RESET_SECONDS });
    expect(await limitAiRequests("omar")).toBeNull();
    expect(checkRedisRateLimit).toHaveBeenCalledWith("ai:omar", 10, 60);
  });

  it("answers 429 with Retry-After once the user is over the limit", async () => {
    checkRedisRateLimit.mockResolvedValue({ allowed: false, remaining: 0, resetIn: RESET_SECONDS });
    const res = await limitAiRequests("omar");
    expect(res?.status).toBe(429);
    expect(Number(res?.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(await res?.json()).toMatchObject({ success: false });
  });
});
