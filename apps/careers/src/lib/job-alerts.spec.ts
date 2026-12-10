import { describe, expect, it } from "vitest";

import { describeAlert, validateAlertInput } from "./job-alerts";

describe("job alerts", () => {
  it("needs at least one filter", () => {
    expect(validateAlertInput({}).ok).toBe(false);
    expect(validateAlertInput({ department: "  " }).ok).toBe(false);
  });

  it("trims and accepts known types", () => {
    const r = validateAlertInput({ department: " Data & AI ", employmentType: "FULL_TIME" });
    expect(r.ok && r.value).toEqual({ department: "Data & AI", location: null, employmentType: "FULL_TIME", keywords: null });
    expect(validateAlertInput({ employmentType: "GIG" }).ok).toBe(false);
  });

  it("describes an alert", () => {
    expect(describeAlert({ department: "Data & AI", location: "Riyadh", employmentType: "FULL_TIME", keywords: null })).toBe(
      "Data & AI · Riyadh · Full time"
    );
  });
});
