import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { createEmptyAppData, parseAppData } from "../core/appData";
import { CorruptDataError } from "../core/errors";
import type { AppData } from "../shared/contracts";

function isEnoent(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as NodeJS.ErrnoException).code === "ENOENT"
  );
}

/**
 * Persists `AppData` as JSON with atomic writes (`.tmp` + rename).
 */
export class DataFileStore {
  readonly filePath: string;

  constructor(filePath: string) {
    this.filePath = filePath;
  }

  /**
   * Loads `AppData` from disk, or returns empty data when the file does not exist.
   */
  load(today: string): AppData {
    let rawText: string;
    try {
      rawText = readFileSync(this.filePath, "utf-8");
    } catch (error) {
      if (isEnoent(error)) {
        return createEmptyAppData(today);
      }
      throw error;
    }

    let decoded: unknown;
    try {
      decoded = JSON.parse(rawText);
    } catch {
      throw new CorruptDataError("conteúdo JSON inválido");
    }

    return parseAppData(decoded);
  }

  /**
   * Atomically writes `data` to disk via a temporary file and rename.
   */
  save(data: AppData): void {
    mkdirSync(dirname(this.filePath), { recursive: true });
    const tmpPath = `${this.filePath}.tmp`;
    writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf-8");
    renameSync(tmpPath, this.filePath);
  }
}
