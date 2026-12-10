import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ default: {} }));

import { jobAlertSubject, jobMatchesAlert, jobSummary, renderJobAlertEmail } from "@/lib/job-alerts";

const job = { title: "Senior Data Engineer", department: "Data & AI", location: "Riyadh, Saudi Arabia", employmentType: "FULL_TIME" as const };
const empty = { department: null, location: null, employmentType: null, keywords: null };

describe("job alert matching", () => {
  it("matches everything when the alert is empty", () => {
    expect(jobMatchesAlert(job, empty)).toBe(true);
  });

  it("matches department exactly and location loosely, ignoring case", () => {
    expect(jobMatchesAlert(job, { ...empty, department: "data & ai" })).toBe(true);
    expect(jobMatchesAlert(job, { ...empty, department: "Data" })).toBe(false);
    expect(jobMatchesAlert(job, { ...empty, location: "riyadh" })).toBe(true);
    expect(jobMatchesAlert(job, { ...empty, location: "Jeddah" })).toBe(false);
  });

  it("checks employment type", () => {
    expect(jobMatchesAlert(job, { ...empty, employmentType: "CONTRACT" })).toBe(false);
  });

  it("needs every keyword to appear", () => {
    expect(jobMatchesAlert(job, { ...empty, keywords: "data engineer" })).toBe(true);
    expect(jobMatchesAlert(job, { ...empty, keywords: "data scientist" })).toBe(false);
  });
});

describe("job alert email", () => {
  const emailJob = { ...job, id: "job-1", companyName: "SecureMax" };

  it("names the role and links to it and to the alert settings", () => {
    const html = renderJobAlertEmail(emailJob, "Majed Al-Shehri");
    expect(jobAlertSubject(emailJob)).toBe("New role at SecureMax: Senior Data Engineer");
    expect(html).toContain("Hi Majed,");
    expect(html).toContain("/jobs/job-1");
    expect(html).toContain("/portal/jobs");
    expect(html).toContain("Data &amp; AI");
    expect(html).toContain("Full time");
    expect(html).toContain("Shared at interview");
  });

  it("shows pay, skills and a short summary when the job has them", () => {
    const html = renderJobAlertEmail(
      { ...emailJob, salaryMin: 24000, salaryMax: 32000, salaryCurrency: "SAR", requiredSkills: ["Python", "Spark"], description: "Build data platforms.\n\nWhat you will do" },
      "Majed"
    );
    expect(html).toContain("SAR 24,000 – 32,000");
    expect(html).toContain("Spark");
    expect(html).toContain("Build data platforms.");
    expect(html).not.toContain("What you will do");
  });

  it("escapes names and titles", () => {
    const html = renderJobAlertEmail({ ...emailJob, title: "<script>x</script>" }, "<b>Eve</b>");
    expect(html).not.toContain("<script>x");
    expect(html).not.toContain("<b>Eve");
  });
});

describe("job summary", () => {
  it("keeps short first paragraphs and trims long ones at a word", () => {
    expect(jobSummary("One line.\n\nMore")).toBe("One line.");
    const long = jobSummary("word ".repeat(100));
    expect(long.endsWith("…")).toBe(true);
    expect(long.length).toBeLessThanOrEqual(221);
    expect(jobSummary(undefined)).toBe("");
  });
});
