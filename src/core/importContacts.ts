import type {
  Contact,
  ContactImportPreview,
  ImportDuplicateRow,
  ImportInvalidRow,
  ImportValidContact,
} from "../shared/contracts";
import { parseTagListInput } from "./contactFilter";
import { ValidationError } from "./errors";
import { validateContactInput } from "./validation";

export interface RawSpreadsheetRow {
  rowNumber: number;
  cells: string[];
}

/**
 * Validates parsed spreadsheet headers and rows against existing contacts.
 * Throws `ValidationError` if required columns (`nome`, `telefone`) are missing.
 */
export function validateSpreadsheetImport(
  fileName: string,
  headers: readonly string[],
  rows: readonly RawSpreadsheetRow[],
  existingContacts: readonly Contact[],
): ContactImportPreview {
  const normalizedHeaders = headers.map((header) => header.trim().toLowerCase());
  const nameIndex = normalizedHeaders.indexOf("nome");
  const phoneIndex = normalizedHeaders.indexOf("telefone");
  const tagsIndex = normalizedHeaders.indexOf("etiquetas");

  if (nameIndex === -1 || phoneIndex === -1) {
    throw new ValidationError(
      "spreadsheet",
      "A planilha precisa ter as colunas 'nome' e 'telefone' na primeira linha.",
    );
  }

  const existingPhones = new Set(
    existingContacts.map((contact) => contact.phoneE164),
  );
  const seenInFile = new Set<string>();

  const valid: ImportValidContact[] = [];
  const invalid: ImportInvalidRow[] = [];
  const duplicates: ImportDuplicateRow[] = [];

  for (const row of rows) {
    const name = row.cells[nameIndex] ?? "";
    const phone = row.cells[phoneIndex] ?? "";
    const tagsRaw = tagsIndex === -1 ? "" : (row.cells[tagsIndex] ?? "");

    try {
      const draft = validateContactInput({
        name,
        phone,
        tags: parseTagListInput(tagsRaw),
      });

      if (existingPhones.has(draft.phoneE164)) {
        duplicates.push({
          rowNumber: row.rowNumber,
          name: draft.name,
          phoneE164: draft.phoneE164,
          reason: "Telefone já cadastrado na agenda.",
        });
        continue;
      }

      if (seenInFile.has(draft.phoneE164)) {
        duplicates.push({
          rowNumber: row.rowNumber,
          name: draft.name,
          phoneE164: draft.phoneE164,
          reason: "Telefone repetido na própria planilha.",
        });
        continue;
      }

      seenInFile.add(draft.phoneE164);
      valid.push({
        rowNumber: row.rowNumber,
        name: draft.name,
        phoneE164: draft.phoneE164,
        tags: draft.tags,
      });
    } catch (error) {
      if (error instanceof ValidationError) {
        invalid.push({
          rowNumber: row.rowNumber,
          name: name.trim(),
          phone: phone.trim(),
          reason: error.message,
        });
        continue;
      }
      throw error;
    }
  }

  return {
    fileName,
    totalRows: valid.length + invalid.length + duplicates.length,
    valid,
    invalid,
    duplicates,
  };
}
