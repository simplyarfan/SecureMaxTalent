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
    expect(normalizeLinkedInUrl("syed-arfan")).toBe("https://www.linkedin.com/in/syed-arfan");
    expect(normalizeLinkedInUrl("linkedin.com/in/syed-arfan/")).toBe("https://www.linkedin.com/in/syed-arfan");
    expect(normalizeLinkedInUrl("http://sa.linkedin.com/in/syed-arfan?trk=x")).toBe("https://www.linkedin.com/in/syed-arfan");
    expect(normalizeLinkedInUrl("https://linkedin.com/company/securemax")).toBeNull();
    expect(normalizeLinkedInUrl("https://evil.com/linkedin.com")).toBeNull();
    expect(normalizeLinkedInUrl("linkedin.com")).toBeNull();
  });

  it("checks the digit count for the country", () => {
    expect(validateApplicantDetails({ phone: "+96657017126", location: "Riyadh" })).toHaveProperty("errors.phone");
    expect(validateApplicantDetails({ phone: "+9665701712699", location: "Riyadh" })).toHaveProperty("errors.phone");
    expect(validateApplicantDetails({ phone: "+97455551234", location: "Doha" })).toHaveProperty("data");
  });

  it("splits a saved number back into code and local part", () => {
    expect(splitPhone("+971501234567")).toEqual({ callingCode: "+971", localNumber: "501234567" });
    expect(splitPhone("+97455551234")).toEqual({ callingCode: "+974", localNumber: "55551234" });
    expect(splitPhone(null)).toEqual({ callingCode: "+966", localNumber: "" });
  });
});
