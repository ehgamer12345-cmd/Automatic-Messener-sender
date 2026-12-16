import { describe, expect, it } from "vitest";
import type { Contact } from "../../src/shared/contracts";
import {
  collectUniqueTags,
  filterContacts,
  parseTagListInput,
} from "../../src/core/contactFilter";

const CONTACTS: Contact[] = [
  {
    id: "c1",
    name: "Ana Paula",
    phoneE164: "5511987654321",
    tags: ["Retorno", "Consulta"],
  },
  {
    id: "c2",
    name: "Bruno Costa",
    phoneE164: "552134567890",
    tags: ["retorno", "VIP"],
  },
  {
    id: "c3",
    name: "Ágata Lima",
    phoneE164: "5531999990000",
    tags: ["Avaliação"],
  },
  {
    id: "c4",
    name: "Carlos Eduardo",
    phoneE164: "5511912345678",
    tags: [],
  },
];

describe("collectUniqueTags", () => {
  it("deduplicates case-insensitively keeping first spelling and sorts in pt-BR", () => {
    expect(collectUniqueTags(CONTACTS)).toEqual([
      "Avaliação",
      "Consulta",
      "Retorno",
      "VIP",
    ]);
  });

  it("returns an empty array when contacts have no tags", () => {
    expect(collectUniqueTags([CONTACTS[3]!])).toEqual([]);
    expect(collectUniqueTags([])).toEqual([]);
  });
});

describe("parseTagListInput", () => {
  it("trims whitespace and ignores empty segments from trailing or repeated commas", () => {
    expect(parseTagListInput("retorno,  consulta , , vip, ")).toEqual([
      "retorno",
      "consulta",
      "vip",
    ]);
  });

  it("returns empty array for blank input", () => {
    expect(parseTagListInput("   ,  ")).toEqual([]);
  });
});

describe("filterContacts", () => {
  it("returns all contacts when query is empty and selectedTag is null or empty", () => {
    expect(filterContacts(CONTACTS, "   ", null)).toEqual(CONTACTS);
    expect(filterContacts(CONTACTS, "", "")).toEqual(CONTACTS);
  });

  it("filters by name case-insensitively", () => {
    expect(filterContacts(CONTACTS, "ana", null)).toEqual([CONTACTS[0]]);
    expect(filterContacts(CONTACTS, "COSTA", null)).toEqual([CONTACTS[1]]);
  });

  it("filters by formatted phone substring", () => {
    expect(filterContacts(CONTACTS, "+55 (21) 3456", null)).toEqual([CONTACTS[1]]);
    expect(filterContacts(CONTACTS, "98765-4321", null)).toEqual([CONTACTS[0]]);
  });

  it("filters by raw digits even when input has punctuation", () => {
    expect(filterContacts(CONTACTS, "3199999", null)).toEqual([CONTACTS[2]]);
    expect(filterContacts(CONTACTS, "11912345678", null)).toEqual([CONTACTS[3]]);
  });

  it("filters by tag case-insensitively", () => {
    expect(filterContacts(CONTACTS, "", "RETORNO")).toEqual([
      CONTACTS[0],
      CONTACTS[1],
    ]);
    expect(filterContacts(CONTACTS, "", "avaliação")).toEqual([CONTACTS[2]]);
  });

  it("combines tag filter and search query", () => {
    expect(filterContacts(CONTACTS, "bruno", "Retorno")).toEqual([CONTACTS[1]]);
    expect(filterContacts(CONTACTS, "98765", "Consulta")).toEqual([CONTACTS[0]]);
    expect(filterContacts(CONTACTS, "ágata", "Retorno")).toEqual([]);
  });
});
