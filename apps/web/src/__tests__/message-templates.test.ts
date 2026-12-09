import { describe, expect, it } from "vitest";

import { DEFAULT_TEMPLATES, readTemplates, renderTemplate, templateForStage, validateTemplates } from "@/lib/message-templates";

const values = { candidateName: "Faisal Rahman", jobTitle: "Security Analyst", senderName: "Noura", companyName: "SecureMax" };

describe("message templates", () => {
  it("fills merge fields and keeps unknown ones", () => {
    expect(renderTemplate("Hi {{candidate_first_name}}, re {{ job_title }} {{nope}}", values)).toBe(
      "Hi Faisal, re Security Analyst {{nope}}"
    );
  });

  it("falls back to defaults when nothing valid is stored", () => {
    expect(readTemplates({})).toBe(DEFAULT_TEMPLATES);
    expect(readTemplates({ emailTemplates: [{ id: "" }] })).toBe(DEFAULT_TEMPLATES);
    expect(readTemplates(null)).toBe(DEFAULT_TEMPLATES);
  });

  it("finds the template for a stage", () => {
    expect(templateForStage(DEFAULT_TEMPLATES, "INTERVIEW")?.id).toBe("default-interview");
    expect(templateForStage(DEFAULT_TEMPLATES, "NEW")).toBeUndefined();
  });

  it("validates and trims", () => {
    const ok = validateTemplates([{ id: "a", name: " A ", stage: "", subject: "S", body: "B" }]);
    expect(ok).toEqual({ ok: true, templates: [{ id: "a", name: "A", stage: null, subject: "S", body: "B" }] });
  });

  it("rejects duplicates and bad stages", () => {
    const base = { name: "A", subject: "S", body: "B" };
    expect(validateTemplates([{ ...base, id: "a" }, { ...base, id: "a" }]).ok).toBe(false);
    expect(validateTemplates([{ ...base, id: "a", stage: "OFFER" }, { ...base, id: "b", stage: "OFFER" }]).ok).toBe(false);
    expect(validateTemplates([{ ...base, id: "a", stage: "LUNCH" }]).ok).toBe(false);
    expect(validateTemplates("x").ok).toBe(false);
  });

  it("ships valid defaults", () => {
    expect(validateTemplates(DEFAULT_TEMPLATES).ok).toBe(true);
  });
});
