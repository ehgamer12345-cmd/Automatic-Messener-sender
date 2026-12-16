import { readFileSync } from "node:fs";
import { extname } from "node:path";
import ExcelJS from "exceljs";
import Papa from "papaparse";
import { ValidationError } from "../core/errors";
import type { RawSpreadsheetRow } from "../core/importContacts";

export interface ParsedSpreadsheet {
  headers: string[];
  rows: RawSpreadsheetRow[];
}

function isNonEmptyRow(cells: readonly string[]): boolean {
  return cells.some((cell) => cell.trim().length > 0);
}

function cellValueToString(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "number") {
    return Number.isInteger(value) ? String(value) : String(value);
  }
  if (typeof value === "boolean") {
    return String(value);
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === "object") {
    if (
      "richText" in value &&
      Array.isArray((value as { richText?: unknown }).richText)
    ) {
      return (value as { richText: Array<{ text?: unknown }> }).richText
        .map((part) => (typeof part.text === "string" ? part.text : ""))
        .join("");
    }
    if ("result" in value) {
      return cellValueToString((value as { result?: unknown }).result);
    }
    if ("text" in value) {
      return String((value as { text?: unknown }).text ?? "");
    }
    if ("error" in value) {
      return String((value as { error?: unknown }).error ?? "");
    }
  }
  return String(value);
}

function readCsvFile(filePath: string): ParsedSpreadsheet {
  const raw = readFileSync(filePath, "utf-8");
  const text = raw.startsWith("\uFEFF") ? raw.slice(1) : raw;
  const parsed = Papa.parse<string[]>(text, {
    header: false,
    skipEmptyLines: false,
    delimitersToGuess: [",", ";", "\t"],
  });

  const headerIndex = parsed.data.findIndex((row) => isNonEmptyRow(row));
  if (headerIndex === -1) {
    throw new ValidationError("spreadsheet", "A planilha está vazia.");
  }

  const headers = parsed.data[headerIndex] ?? [];
  const rows: RawSpreadsheetRow[] = [];

  for (let index = headerIndex + 1; index < parsed.data.length; index += 1) {
    const cells = parsed.data[index];
    if (cells && isNonEmptyRow(cells)) {
      rows.push({
        rowNumber: index + 1,
        cells,
      });
    }
  }

  return { headers, rows };
}

async function readXlsxFile(filePath: string): Promise<ParsedSpreadsheet> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.readFile(filePath);
  } catch {
    throw new ValidationError(
      "spreadsheet",
      "Não foi possível ler o arquivo Excel. Verifique se o arquivo .xlsx é válido.",
    );
  }

  const worksheet = workbook.worksheets[0];
  if (!worksheet) {
    throw new ValidationError("spreadsheet", "A planilha está vazia.");
  }

  let headers: string[] | null = null;
  const rows: RawSpreadsheetRow[] = [];

  worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    const cells = Array.from({ length: row.cellCount }, (_, columnIndex) =>
      cellValueToString(row.getCell(columnIndex + 1).value),
    );
    if (!isNonEmptyRow(cells)) {
      return;
    }
    if (headers === null) {
      headers = cells;
      return;
    }
    rows.push({ rowNumber, cells });
  });

  if (headers === null) {
    throw new ValidationError("spreadsheet", "A planilha está vazia.");
  }

  return { headers, rows };
}

/**
 * Reads a `.csv` (UTF-8, auto-detected `,`/`;`/`\t`) or `.xlsx` (first sheet) file
 * into headers and 1-based numbered non-empty rows.
 */
export async function readSpreadsheetFile(
  filePath: string,
): Promise<ParsedSpreadsheet> {
  const ext = extname(filePath).toLowerCase();
  if (ext === ".csv") {
    return readCsvFile(filePath);
  }
  if (ext === ".xlsx") {
    return readXlsxFile(filePath);
  }
  throw new ValidationError(
    "spreadsheet",
    "Formato não suportado. Selecione um arquivo .csv ou .xlsx.",
  );
}
