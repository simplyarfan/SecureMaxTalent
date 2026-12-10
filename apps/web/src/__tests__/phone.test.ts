import { describe, it, expect } from "vitest";
import { isInternationalPhone, joinPhone } from "@/lib/phone";

describe("phone numbers", () => {
  it("joins the calling code and the local number", () => {
    expect(joinPhone("+966", "57 017 1269")).toBe("+966570171269");
  });

  it("drops the local leading zero", () => {
    expect(joinPhone("+966", "0570171269")).toBe("+966570171269");
  });

  it("keeps a number typed with its own country code", () => {
    expect(joinPhone("+966", "+44 7700 900123")).toBe("+447700900123");
  });

  it("accepts full international numbers only", () => {
    expect(isInternationalPhone("+966570171269")).toBe(true);
    expect(isInternationalPhone("+966 57-017-1269")).toBe(true);
    expect(isInternationalPhone("0570171269")).toBe(false);
    expect(isInternationalPhone("+966")).toBe(false);
  });
});

describe("phone digit counts", () => {
  it("needs exactly 9 digits after +966", () => {
    expect(isInternationalPhone("+96657017126")).toBe(false);
    expect(isInternationalPhone("+966570171269")).toBe(true);
    expect(isInternationalPhone("+9665701712699")).toBe(false);
  });

  it("uses each country's own length", () => {
    expect(isInternationalPhone("+97455551234")).toBe(true);
    expect(isInternationalPhone("+919876543210")).toBe(true);
    expect(isInternationalPhone("+91987654321")).toBe(false);
  });
});
