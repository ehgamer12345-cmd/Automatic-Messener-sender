import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ExcelJS from "exceljs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ValidationError } from "../../src/core/errors";
import { readSpreadsheetFile } from "../../src/main/spreadsheetReader";

describe("spreadsheetReader", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "ami-sheet-"));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("reads CSV with comma delimiter and UTF-8 BOM", async () => {
    const filePath = join(dir, "bom.csv");
    writeFileSync(
      filePath,
      "\uFEFFnome,telefone,etiquetas\nAna,11987654321,retorno\n\nBruno,(21) 98888-7777,vip\n",
      "utf-8",
    );

    const parsed = await readSpreadsheetFile(filePath);
    expect(parsed).toEqual({
      headers: ["nome", "telefone", "etiquetas"],
      rows: [
        { rowNumber: 2, cells: ["Ana", "11987654321", "retorno"] },
        { rowNumber: 4, cells: ["Bruno", "(21) 98888-7777", "vip"] },
      ],
    });
  });

  it("reads CSV with semicolon delimiter and quoted comma-separated tags", async () => {
    const filePath = join(dir, "semicolon.csv");
    writeFileSync(
      filePath,
      'Nome;Telefone;Etiquetas\nMaria;11987654321;"retorno, consulta"\n',
      "utf-8",
    );

    const parsed = await readSpreadsheetFile(filePath);
    expect(parsed).toEqual({
      headers: ["Nome", "Telefone", "Etiquetas"],
      rows: [
        {
          rowNumber: 2,
          cells: ["Maria", "11987654321", "retorno, consulta"],
        },
      ],
    });
  });

  it("reads real .xlsx workbook with numeric phone cells, string phone cells, and tags", async () => {
    const filePath = join(dir, "contatos.xlsx");
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Contatos");
    sheet.addRow(["nome", "telefone", "etiquetas"]);
    sheet.addRow(["Ana", 11987654321, "retorno, vip"]);
    sheet.addRow(["Pedro", "+55 (21) 98888-7777", "consulta"]);
    const secondSheet = workbook.addWorksheet("Ignorada");
    secondSheet.addRow(["nome", "telefone"]);
    secondSheet.addRow(["Ignorado", "11911112222"]);
    await workbook.xlsx.writeFile(filePath);

    const parsed = await readSpreadsheetFile(filePath);
    expect(parsed).toEqual({
      headers: ["nome", "telefone", "etiquetas"],
      rows: [
        { rowNumber: 2, cells: ["Ana", "11987654321", "retorno, vip"] },
        {
          rowNumber: 3,
          cells: ["Pedro", "+55 (21) 98888-7777", "consulta"],
        },
      ],
    });
  });

  it("throws ValidationError for unsupported extension", async () => {
    const filePath = join(dir, "legado.xls");
    writeFileSync(filePath, "conteudo", "utf-8");

    await expect(readSpreadsheetFile(filePath)).rejects.toThrow(ValidationError);
  });

  it("throws ValidationError for empty CSV, empty XLSX, and corrupt XLSX", async () => {
    const emptyCsv = join(dir, "vazio.csv");
    writeFileSync(emptyCsv, "\uFEFF   \n\n", "utf-8");
    await expect(readSpreadsheetFile(emptyCsv)).rejects.toThrow(ValidationError);

    const emptyXlsx = join(dir, "vazio.xlsx");
    const emptyWb = new ExcelJS.Workbook();
    emptyWb.addWorksheet("Vazia");
    await emptyWb.xlsx.writeFile(emptyXlsx);
    await expect(readSpreadsheetFile(emptyXlsx)).rejects.toThrow(
      ValidationError,
    );

    const corruptXlsx = join(dir, "corrompido.xlsx");
    writeFileSync(corruptXlsx, "not a zip archive", "utf-8");
    await expect(readSpreadsheetFile(corruptXlsx)).rejects.toThrow(
      ValidationError,
    );
  });
});
