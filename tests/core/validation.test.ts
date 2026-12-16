import { describe, expect, it } from "vitest";
import { InvalidPhoneError, ValidationError } from "../../src/core/errors";
import {
  validateContactInput,
  validateId,
  validateMessageInput,
  validateSettings,
} from "../../src/core/validation";
import { DEFAULT_SETTINGS } from "../../src/shared/limits";

describe("validateContactInput", () => {
  it("trims name, normalizes phone, and deduplicates tags keeping first spelling", () => {
    const result = validateContactInput({
      name: "  Ana Paula  ",
      phone: "(11) 98765-4321",
      tags: [" Retorno ", "retorno", "Consulta", "CONSULTA"],
    });
    expect(result).toEqual({
      name: "Ana Paula",
      phoneE164: "5511987654321",
      tags: ["Retorno", "Consulta"],
    });
  });

  it("rejects empty name after trim", () => {
    expect(() =>
      validateContactInput({ name: "   ", phone: "11987654321", tags: [] }),
    ).toThrow(ValidationError);
  });

  it("rejects name with 81 characters", () => {
    expect(() =>
      validateContactInput({
        name: "a".repeat(81),
        phone: "11987654321",
        tags: [],
      }),
    ).toThrow(ValidationError);
  });

  it("rejects invalid phone with InvalidPhoneError", () => {
    expect(() =>
      validateContactInput({ name: "Ana", phone: "123", tags: [] }),
    ).toThrow(InvalidPhoneError);
  });

  it("rejects non-array tags", () => {
    expect(() =>
      validateContactInput({ name: "Ana", phone: "11987654321", tags: "vip" }),
    ).toThrow(ValidationError);
  });

  it("rejects tag that is empty after trim", () => {
    expect(() =>
      validateContactInput({ name: "Ana", phone: "11987654321", tags: ["  "] }),
    ).toThrow(ValidationError);
  });

  it("rejects tag with 31 characters", () => {
    expect(() =>
      validateContactInput({
        name: "Ana",
        phone: "11987654321",
        tags: ["t".repeat(31)],
      }),
    ).toThrow(ValidationError);
  });
});

describe("validateMessageInput", () => {
  it("trims title and preserves body formatting", () => {
    const result = validateMessageInput({
      title: "  Lembrete  ",
      body: "  Olá {nome}\n",
    });
    expect(result).toEqual({
      title: "Lembrete",
      body: "  Olá {nome}\n",
    });
  });

  it("rejects empty title and title over 60 characters", () => {
    expect(() =>
      validateMessageInput({ title: "   ", body: "Olá" }),
    ).toThrow(ValidationError);
    expect(() =>
      validateMessageInput({ title: "t".repeat(61), body: "Olá" }),
    ).toThrow(ValidationError);
  });

  it("rejects whitespace-only body and body over 4096 characters", () => {
    expect(() =>
      validateMessageInput({ title: "Aviso", body: "   \n\t  " }),
    ).toThrow(ValidationError);
    expect(() =>
      validateMessageInput({ title: "Aviso", body: "a".repeat(4097) }),
    ).toThrow(ValidationError);
  });
});

describe("validateSettings", () => {
  it("accepts default settings", () => {
    expect(validateSettings(DEFAULT_SETTINGS)).toEqual(DEFAULT_SETTINGS);
  });

  it("rejects delayMinS below 5", () => {
    expect(() =>
      validateSettings({ delayMinS: 4, delayMaxS: 60, dailyLimit: 50 }),
    ).toThrow(ValidationError);
  });

  it("rejects delayMaxS lower than delayMinS", () => {
    expect(() =>
      validateSettings({ delayMinS: 30, delayMaxS: 20, dailyLimit: 50 }),
    ).toThrow(ValidationError);
  });

  it("rejects delayMaxS above 600", () => {
    expect(() =>
      validateSettings({ delayMinS: 20, delayMaxS: 601, dailyLimit: 50 }),
    ).toThrow(ValidationError);
  });

  it("rejects non-integer values", () => {
    expect(() =>
      validateSettings({ delayMinS: 20.5, delayMaxS: 60, dailyLimit: 50 }),
    ).toThrow(ValidationError);
  });

  it("rejects dailyLimit 0 and 1001", () => {
    expect(() =>
      validateSettings({ delayMinS: 20, delayMaxS: 60, dailyLimit: 0 }),
    ).toThrow(ValidationError);
    expect(() =>
      validateSettings({ delayMinS: 20, delayMaxS: 60, dailyLimit: 1001 }),
    ).toThrow(ValidationError);
  });

  it("rejects string values", () => {
    expect(() =>
      validateSettings({ delayMinS: "20", delayMaxS: 60, dailyLimit: 50 }),
    ).toThrow(ValidationError);
  });
});

describe("validateId", () => {
  it("accepts and trims non-empty id", () => {
    expect(validateId("  abc-123  ")).toBe("abc-123");
  });

  it("rejects empty, whitespace-only, and non-string ids", () => {
    expect(() => validateId("")).toThrow(ValidationError);
    expect(() => validateId("   ")).toThrow(ValidationError);
    expect(() => validateId(123)).toThrow(ValidationError);
  });
});
