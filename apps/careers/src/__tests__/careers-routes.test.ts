// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

const { session, sent } = vi.hoisted(() => ({
  session: { value: null as null | { accountId: string } },
  sent: [] as Array<{ to: string; subject: string; html: string }>,
}));

vi.mock("@/lib/portal-auth", () => ({ getSession: vi.fn(async () => session.value) }));
vi.mock("@apex-talent/utils/email", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@apex-talent/utils/email")>();
  return {
    ...actual,
    sendEmail: vi.fn(async (options: { to: string; subject: string; html: string }) => {
      sent.push(options);
    }),
  };
});

import { GET as getSessionRoute } from "@/app/api/portal/auth/session/route";
import { sendApplicationReceivedEmail } from "@/lib/smtp-email";

beforeEach(() => {
  session.value = null;
  sent.length = 0;
});

describe("GET /api/portal/auth/session", () => {
  it("answers 200 for anonymous visitors", async () => {
    const res = await getSessionRoute();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, data: { authenticated: false } });
    expect(res.headers.get("Cache-Control")).toContain("no-store");
  });

  it("reports signed-in candidates", async () => {
    session.value = { accountId: "acc-1" };
    const res = await getSessionRoute();
    expect((await res.json()).data.authenticated).toBe(true);
  });
});

describe("sendApplicationReceivedEmail", () => {
  it("escapes the applicant's name and the job title", async () => {
    await sendApplicationReceivedEmail({
      email: "x@example.com",
      name: '<img src=x onerror="alert(1)">',
      jobTitle: "Engineer <b>II</b>",
      companyName: "SecureMax",
      hasPortalAccount: false,
    });
    expect(sent).toHaveLength(1);
    expect(sent[0].html).not.toContain("<img src=x");
    expect(sent[0].html).toContain("&lt;img");
    expect(sent[0].html).toContain("Engineer &lt;b&gt;II&lt;/b&gt;");
  });
});
