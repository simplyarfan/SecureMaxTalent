import { describe, it, expect } from "vitest";
import { normalizeLinkedInUrl, validateApplicantDetails } from "@/lib/applicant-details";
import { joinPhone, splitPhone } from "@/lib/phone";

describe("applicant details", () => {
  it("requires an international phone and a location", () => {
    const result = validateApplicantDetails({ phone: "0570171269", location: "" });
    expect("errors" in result && Object.keys(result.errors).sort()).toEqual(["location", "phone"]);
  });

  it("accepts a full set and leaves LinkedIn optional", () => {
    const result = validateApplicantDetails({ phone: joinPhone("+966", "057 017 1269"), location: "Riyadh" });
    expect(result).toEqual({ data: { phone: "+966570171269", location: "Riyadh", linkedinUrl: null } });
  });

  it("normalises LinkedIn links and rejects other sites", () => {
    expect(normalizeLinkedInUrl("linkedin.com/in/syed/")).toBe("https://linkedin.com/in/syed");
    expect(normalizeLinkedInUrl("http://www.linkedin.com/in/syed")).toBe("https://www.linkedin.com/in/syed");
    expect(normalizeLinkedInUrl("https://evil.com/linkedin.com")).toBeNull();
    expect(normalizeLinkedInUrl("linkedin.com")).toBeNull();
  });

  it("splits a saved number back into code and local part", () => {
    expect(splitPhone("+971501234567")).toEqual({ callingCode: "+971", localNumber: "501234567" });
    expect(splitPhone(null)).toEqual({ callingCode: "+966", localNumber: "" });
  });
});
