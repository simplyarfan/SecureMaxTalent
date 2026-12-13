// @vitest-environment node
/**
 * Every email the careers site sends uses the shared SecureMax email design.
 * Set EMAIL_PREVIEW_DIR to also write each rendered email to that folder.
 */
import { mkdirSync, writeFileSync } from "fs";
import { join } from "path";
import { describe, it, expect, vi } from "vitest";

const { sent } = vi.hoisted(() => ({ sent: [] as { to: string; subject: string; html: string }[] }));
vi.mock("@apex-talent/utils/email", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@apex-talent/utils/email")>()),
  sendEmail: vi.fn(async (o: { to: string; subject: string; html: string }) => {
    sent.push(o);
  }),
}));

import {
  sendApplicationReceivedEmail,
  sendLoginCodeEmail,
  sendPasswordResetConfirmationEmail,
  sendPasswordResetEmail,
  sendVerificationEmail,
} from "@/lib/smtp-email";

describe("careers emails share one design", () => {
  it("renders every email in the shared frame with the shared font", async () => {
    await sendLoginCodeEmail("majed@example.com", "124797", 10);
    await sendVerificationEmail("majed@example.com", "Majed Al-Shehri", "token123");
    await sendPasswordResetEmail("majed@example.com", "Majed Al-Shehri", "token123");
    await sendPasswordResetConfirmationEmail("majed@example.com", "Majed Al-Shehri");
    await sendApplicationReceivedEmail({ email: "majed@example.com", name: "Majed Al-Shehri", jobTitle: "Data Analyst", companyName: "SecureMax", hasPortalAccount: true });
    const names = ["careers-sign-in-code", "careers-confirm-email", "careers-reset-password", "careers-password-changed", "careers-application-received"];

    expect(sent).toHaveLength(names.length);
    for (const email of sent) {
      expect(email.html).toContain("family=Inter");
      expect(email.html).not.toContain("monospace");
    }
    // The code is one readable, copyable number in the body font
    expect(sent[0].html).toMatch(/>124797<\/span>/);
    expect(sent[0].subject).toBe("124797 is your SecureMax Careers code");

    const dir = process.env.EMAIL_PREVIEW_DIR;
    if (dir) {
      mkdirSync(dir, { recursive: true });
      sent.forEach((email, i) => writeFileSync(join(dir, `${names[i]}.html`), email.html));
      writeFileSync(join(dir, "careers-subjects.json"), JSON.stringify(sent.map((e, i) => ({ name: names[i], subject: e.subject })), null, 2));
    }
  });
});
