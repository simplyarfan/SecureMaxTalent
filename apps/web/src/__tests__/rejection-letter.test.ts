import { describe, expect, it } from "vitest";
import { defaultRejectionLetter, generatePlainLetterEmail, letterParagraphsHtml } from "@/lib/email-templates";

describe("rejection letter", () => {
  it("starts from a letter that names the person, role and sender", () => {
    const { subject, message } = defaultRejectionLetter({
      candidateName: "Nadia Farouk",
      jobTitle: "Cyber Security Analyst",
      companyName: "SecureMax",
      senderName: "Noura Al-Harbi",
    });
    expect(subject).toBe("Your application for Cyber Security Analyst");
    expect(message).toContain("Dear Nadia Farouk,");
    expect(message).toContain("Noura Al-Harbi");
  });

  it("turns blank lines into paragraphs and line breaks into <br>", () => {
    const html = letterParagraphsHtml("Hello,\n\nLine one\nLine two");
    expect(html.match(/<p /g)).toHaveLength(2);
    expect(html).toContain("Line one<br>Line two");
  });

  it("escapes anything the recruiter types, so it can't become markup", () => {
    const html = generatePlainLetterEmail({ message: '<script>alert("x")</script>' });
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });
});

describe("letter signature", () => {
  it("draws the sign-off like the other emails: bold name, small title", () => {
    const html = letterParagraphsHtml("Hello,\n\nBest regards,\nSyed Arfan\nTalent Acquisition");
    expect(html).toContain("<strong");
    expect(html).toContain(">Syed Arfan</strong>");
    expect(html).toContain("font-size: 13px;\">Talent Acquisition</span>");
  });

  it("leaves an ordinary last paragraph alone", () => {
    const html = letterParagraphsHtml("Hello,\n\nSee you soon\nThe team");
    expect(html).not.toContain("<strong");
  });
});
