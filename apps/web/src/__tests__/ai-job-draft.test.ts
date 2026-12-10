import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { draftJob } from "../lib/ai-job-draft";

function groqReply(content: Record<string, unknown>) {
  return vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ choices: [{ message: { content: JSON.stringify(content) } }] }),
  });
}

describe("draftJob", () => {
  beforeEach(() => {
    process.env.GROQ_API_KEY = "test-key";
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.GROQ_API_KEY;
  });

  it("cleans the AI answer into form values", async () => {
    vi.stubGlobal(
      "fetch",
      groqReply({
        title: " Senior Security Analyst ",
        department: "cybersecurity",
        employmentType: "full_time",
        location: "Riyadh, Saudi Arabia",
        salaryCurrency: "sar",
        salaryMin: 20000,
        salaryMax: "28000",
        description: "You will lead incident response.",
        requirements: ["- 5+ years in a SOC", "5+ years in a SOC", "CISSP a plus"],
        requiredSkills: ["Splunk", "Incident response"],
        preferredSkills: [],
        benefits: ["medical insurance"],
      })
    );
    const draft = await draftJob("Senior security analyst, Riyadh, SOC, Splunk");
    expect(draft.title).toBe("Senior Security Analyst");
    expect(draft.department).toBe("Cyber Security");
    expect(draft.employmentType).toBe("FULL_TIME");
    expect(draft.salaryCurrency).toBe("SAR");
    expect(draft.salaryMin).toBe("20000");
    expect(draft.salaryMax).toBe("28000");
    expect(draft.requirements).toEqual(["5+ years in a SOC", "CISSP a plus"]);
    expect(draft.benefits).toEqual(["Medical insurance"]);
  });

  it("falls back to safe values when the AI makes things up", async () => {
    vi.stubGlobal("fetch", groqReply({ title: "Designer", employmentType: "GIG", salaryCurrency: "BTC", salaryMin: -5 }));
    const draft = await draftJob("A designer for the product team");
    expect(draft.employmentType).toBe("FULL_TIME");
    expect(draft.salaryCurrency).toBe("SAR");
    expect(draft.salaryMin).toBe("");
    expect(draft.requirements).toEqual([]);
  });

  it("needs a Groq key", async () => {
    delete process.env.GROQ_API_KEY;
    await expect(draftJob("anything at all here")).rejects.toThrow(/GROQ_API_KEY/);
  });
});
