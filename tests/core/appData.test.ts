import { describe, expect, it } from "vitest";
import {
  createEmptyAppData,
  parseAppData,
  toSnapshot,
} from "../../src/core/appData";
import {
  CorruptDataError,
  UnsupportedSchemaVersionError,
} from "../../src/core/errors";
import { DEFAULT_SETTINGS, SCHEMA_VERSION } from "../../src/shared/limits";

describe("createEmptyAppData", () => {
  it("creates empty data with default settings and today's date", () => {
    expect(createEmptyAppData("2026-12-16")).toEqual({
      schemaVersion: SCHEMA_VERSION,
      contacts: [],
      messages: [],
      settings: DEFAULT_SETTINGS,
      sendState: {
        lastMessageIdByContact: {},
        dailyCount: {
          date: "2026-12-16",
          count: 0,
        },
      },
    });
  });
});

describe("parseAppData", () => {
  it("parses valid AppData on round-trip", () => {
    const raw = {
      schemaVersion: 1,
      contacts: [
        {
          id: "c1",
          name: "Ana",
          phoneE164: "5511987654321",
          tags: ["retorno"],
        },
      ],
      messages: [
        {
          id: "m1",
          title: "Boas-vindas",
          body: "Olá {nome}",
        },
      ],
      settings: { delayMinS: 10, delayMaxS: 30, dailyLimit: 25 },
      sendState: {
        lastMessageIdByContact: { c1: "m1" },
        dailyCount: { date: "2026-12-16", count: 3 },
      },
    };

    expect(parseAppData(raw)).toEqual(raw);
  });

  it("throws UnsupportedSchemaVersionError when schemaVersion is 2", () => {
    const raw = { ...createEmptyAppData("2026-12-16"), schemaVersion: 2 };
    expect(() => parseAppData(raw)).toThrow(UnsupportedSchemaVersionError);
  });

  it("throws CorruptDataError when a required field is missing", () => {
    const raw = {
      schemaVersion: 1,
      contacts: [],
      messages: [],
      settings: DEFAULT_SETTINGS,
    };
    expect(() => parseAppData(raw)).toThrow(CorruptDataError);
  });

  it("throws CorruptDataError when phoneE164 is not normalized", () => {
    const raw = {
      ...createEmptyAppData("2026-12-16"),
      contacts: [
        {
          id: "c1",
          name: "Ana",
          phoneE164: "(11) 98765-4321",
          tags: [],
        },
      ],
    };
    expect(() => parseAppData(raw)).toThrow(CorruptDataError);
  });

  it("throws CorruptDataError on duplicate contact phones", () => {
    const raw = {
      ...createEmptyAppData("2026-12-16"),
      contacts: [
        {
          id: "c1",
          name: "Ana",
          phoneE164: "5511987654321",
          tags: [],
        },
        {
          id: "c2",
          name: "Bia",
          phoneE164: "5511987654321",
          tags: [],
        },
      ],
    };
    expect(() => parseAppData(raw)).toThrow(CorruptDataError);
  });
});

describe("toSnapshot", () => {
  it("returns contacts, messages, and settings without sendState", () => {
    const data = createEmptyAppData("2026-12-16");
    expect(toSnapshot(data)).toEqual({
      contacts: [],
      messages: [],
      settings: DEFAULT_SETTINGS,
    });
  });
});
