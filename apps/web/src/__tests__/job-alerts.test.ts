import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ default: {} }));

import { jobMatchesAlert } from "@/lib/job-alerts";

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
