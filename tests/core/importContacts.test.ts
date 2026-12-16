import { describe, expect, it } from "vitest";
import { createEmptyAppData } from "../../src/core/appData";
import { addContactsBatch } from "../../src/core/contacts";
import { ValidationError } from "../../src/core/errors";
import { validateSpreadsheetImport } from "../../src/core/importContacts";
import type { Contact } from "../../src/shared/contracts";

describe("validateSpreadsheetImport", () => {
  const existing: Contact[] = [
    {
      id: "c-existing",
      name: "Carlos",
      phoneE164: "5511999990000",
      tags: ["vip"],
    },
  ];

  it("matches headers case-insensitively with reordered columns and optional etiquetas", () => {
    const preview = validateSpreadsheetImport(
      "contatos.csv",
      [" Telefone ", "NOME"],
      [
        { rowNumber: 2, cells: ["(11) 98765-4321", " Ana "] },
        { rowNumber: 3, cells: ["1133334444", "João"] },
      ],
      [],
    );

    expect(preview).toEqual({
      fileName: "contatos.csv",
      totalRows: 2,
      valid: [
        {
          rowNumber: 2,
          name: "Ana",
          phoneE164: "5511987654321",
          tags: [],
        },
        {
          rowNumber: 3,
          name: "João",
          phoneE164: "551133334444",
          tags: [],
        },
      ],
      invalid: [],
      duplicates: [],
    });
  });

  it("throws ValidationError when required nome or telefone column is missing", () => {
    expect(() =>
      validateSpreadsheetImport("sem-tel.csv", ["nome", "etiquetas"], [], []),
    ).toThrow(ValidationError);

    expect(() =>
      validateSpreadsheetImport(
        "sem-nome.csv",
        ["telefone", "etiquetas"],
        [],
        [],
      ),
    ).toThrow(ValidationError);
  });

  it("normalizes mobile and landline numbers and deduplicates tags case-insensitively", () => {
    const preview = validateSpreadsheetImport(
      "clientes.xlsx",
      ["Nome", "Telefone", "Etiquetas"],
      [
        {
          rowNumber: 2,
          cells: ["Maria", "+55 (21) 98888-7777", "retorno, VIP, Retorno, consulta"],
        },
        {
          rowNumber: 3,
          cells: ["Clínica Sul", "21 3232-1010", "parceiro"],
        },
      ],
      [],
    );

    expect(preview.valid).toEqual([
      {
        rowNumber: 2,
        name: "Maria",
        phoneE164: "5521988887777",
        tags: ["retorno", "VIP", "consulta"],
      },
      {
        rowNumber: 3,
        name: "Clínica Sul",
        phoneE164: "552132321010",
        tags: ["parceiro"],
      },
    ]);
  });

  it("reports invalid rows with 1-based rowNumber and pt-BR reason", () => {
    const preview = validateSpreadsheetImport(
      "erros.csv",
      ["nome", "telefone", "etiquetas"],
      [
        { rowNumber: 2, cells: ["", "11987654321", ""] },
        { rowNumber: 3, cells: ["Pedro", "123", "vip"] },
        { rowNumber: 4, cells: ["Bia", "11912345678", "a".repeat(31)] },
      ],
      [],
    );

    expect(preview.totalRows).toBe(3);
    expect(preview.valid).toEqual([]);
    expect(preview.invalid).toHaveLength(3);
    expect(preview.invalid[0]).toEqual({
      rowNumber: 2,
      name: "",
      phone: "11987654321",
      reason: "Informe o nome do contato.",
    });
    expect(preview.invalid[1]?.rowNumber).toBe(3);
    expect(preview.invalid[1]?.reason).toBeTruthy();
    expect(preview.invalid[2]?.rowNumber).toBe(4);
    expect(preview.invalid[2]?.reason).toContain("30");
  });

  it("reports and skips duplicates against existing contacts and within the same file", () => {
    const preview = validateSpreadsheetImport(
      "duplicados.csv",
      ["nome", "telefone", "etiquetas"],
      [
        { rowNumber: 2, cells: ["Carlos Repetido", "(11) 99999-0000", ""] },
        { rowNumber: 3, cells: ["Fernanda", "11977776666", "retorno"] },
        { rowNumber: 4, cells: ["Fernanda 2", "+55 11 97777-6666", "vip"] },
      ],
      existing,
    );

    expect(preview.totalRows).toBe(3);
    expect(preview.valid).toEqual([
      {
        rowNumber: 3,
        name: "Fernanda",
        phoneE164: "5511977776666",
        tags: ["retorno"],
      },
    ]);
    expect(preview.duplicates).toEqual([
      {
        rowNumber: 2,
        name: "Carlos Repetido",
        phoneE164: "5511999990000",
        reason: "Telefone já cadastrado na agenda.",
      },
      {
        rowNumber: 4,
        name: "Fernanda 2",
        phoneE164: "5511977776666",
        reason: "Telefone repetido na própria planilha.",
      },
    ]);
  });
});

describe("addContactsBatch", () => {
  it("appends non-duplicate contacts immutably and skips existing or intra-batch duplicates", () => {
    const initial = {
      ...createEmptyAppData("2026-12-16"),
      contacts: [
        {
          id: "c-0",
          name: "Existing",
          phoneE164: "5511999990000",
          tags: [],
        },
      ],
    };

    let seq = 1;
    const result = addContactsBatch(
      initial,
      [
        { name: "Existing Dup", phoneE164: "5511999990000", tags: [] },
        { name: "Ana", phoneE164: "5511987654321", tags: ["vip"] },
        { name: "Ana Dup", phoneE164: "5511987654321", tags: ["outro"] },
        { name: "Bruno", phoneE164: "5521988887777", tags: [] },
      ],
      () => `c-${seq++}`,
    );

    expect(initial.contacts).toHaveLength(1);
    expect(result.addedCount).toBe(2);
    expect(result.skippedDuplicates).toBe(2);
    expect(result.data.contacts).toEqual([
      {
        id: "c-0",
        name: "Existing",
        phoneE164: "5511999990000",
        tags: [],
      },
      {
        id: "c-1",
        name: "Ana",
        phoneE164: "5511987654321",
        tags: ["vip"],
      },
      {
        id: "c-2",
        name: "Bruno",
        phoneE164: "5521988887777",
        tags: [],
      },
    ]);
  });
});
