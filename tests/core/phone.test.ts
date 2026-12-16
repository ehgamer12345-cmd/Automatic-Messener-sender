import { describe, expect, it } from "vitest";
import { InvalidPhoneError } from "../../src/core/errors";
import {
  BRAZILIAN_DDDS,
  formatBrazilianPhone,
  normalizeBrazilianPhone,
} from "../../src/core/phone";

function expectInvalidReason(input: string, reason: InvalidPhoneError["reason"]): void {
  try {
    normalizeBrazilianPhone(input);
    expect.unreachable(`Expected InvalidPhoneError(${reason}) for "${input}"`);
  } catch (error) {
    expect(error).toBeInstanceOf(InvalidPhoneError);
    expect((error as InvalidPhoneError).reason).toBe(reason);
  }
}

describe("BRAZILIAN_DDDS", () => {
  it("contains all 67 official Brazilian DDDs", () => {
    expect(BRAZILIAN_DDDS.size).toBe(67);
  });
});

describe("normalizeBrazilianPhone", () => {
  it("normalizes formatted mobile number", () => {
    expect(normalizeBrazilianPhone("(11) 98765-4321")).toBe("5511987654321");
  });

  it("normalizes mobile number with +55 prefix", () => {
    expect(normalizeBrazilianPhone("+55 11 98765-4321")).toBe("5511987654321");
  });

  it("normalizes landline number", () => {
    expect(normalizeBrazilianPhone("11 3456-7890")).toBe("551134567890");
  });

  it("rejects empty input with reason 'empty'", () => {
    expectInvalidReason("   ", "empty");
  });

  it("rejects letters with reason 'characters'", () => {
    expectInvalidReason("11 98765-432a", "characters");
  });

  it("rejects 9-digit input with reason 'length'", () => {
    expectInvalidReason("119876543", "length");
  });

  it("rejects 14-digit input with reason 'length'", () => {
    expectInvalidReason("55119876543210", "length");
  });

  it("rejects 12-digit input not starting with 55 with reason 'country'", () => {
    expectInvalidReason("561134567890", "country");
  });

  it("rejects invalid DDD 20 with reason 'ddd'", () => {
    expectInvalidReason("20 98765-4321", "ddd");
  });

  it("rejects 11-digit number whose subscriber starts with 8 with reason 'subscriber'", () => {
    expectInvalidReason("11 88765-4321", "subscriber");
  });

  it("rejects 10-digit number whose subscriber starts with 9 with reason 'subscriber'", () => {
    expectInvalidReason("11 9456-7890", "subscriber");
  });
});

describe("formatBrazilianPhone", () => {
  it("formats normalized mobile number", () => {
    expect(formatBrazilianPhone("5511987654321")).toBe("+55 (11) 98765-4321");
  });

  it("formats normalized landline number", () => {
    expect(formatBrazilianPhone("551134567890")).toBe("+55 (11) 3456-7890");
  });

  it("throws InvalidPhoneError for unnormalized or invalid input", () => {
    expect(() => formatBrazilianPhone("(11) 98765-4321")).toThrow(InvalidPhoneError);
    expect(() => formatBrazilianPhone("11987654321")).toThrow(InvalidPhoneError);
    expect(() => formatBrazilianPhone("5520987654321")).toThrow(InvalidPhoneError);
  });
});
