import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createEmptyAppData } from "../../src/core/appData";
import { addContact } from "../../src/core/contacts";
import {
  CorruptDataError,
  UnsupportedSchemaVersionError,
} from "../../src/core/errors";
import { DataFileStore } from "../../src/main/dataFile";

describe("DataFileStore", () => {
  let dir: string;
  let filePath: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "ami-"));
    filePath = join(dir, "data.json");
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("returns empty data when file is missing and does not create a file", () => {
    const store = new DataFileStore(filePath);
    const loaded = store.load("2026-12-16");

    expect(loaded).toEqual(createEmptyAppData("2026-12-16"));
    expect(existsSync(filePath)).toBe(false);
  });

  it("saves and loads data on round-trip without leaving .tmp file", () => {
    const store = new DataFileStore(filePath);
    const data = addContact(
      createEmptyAppData("2026-12-16"),
      { name: "Ana", phoneE164: "5511987654321", tags: ["retorno"] },
      "c1",
    );

    store.save(data);

    expect(readdirSync(dir)).toEqual(["data.json"]);
    expect(store.load("2026-12-17")).toEqual(data);
  });

  it("throws CorruptDataError on invalid JSON and leaves file bytes unchanged", () => {
    const rawBytes = Buffer.from("{not-valid-json", "utf-8");
    writeFileSync(filePath, rawBytes);
    const store = new DataFileStore(filePath);

    expect(() => store.load("2026-12-16")).toThrow(CorruptDataError);
    expect(readFileSync(filePath)).toEqual(rawBytes);
  });

  it("throws UnsupportedSchemaVersionError when schemaVersion is 2", () => {
    writeFileSync(
      filePath,
      JSON.stringify({ ...createEmptyAppData("2026-12-16"), schemaVersion: 2 }),
      "utf-8",
    );
    const store = new DataFileStore(filePath);

    expect(() => store.load("2026-12-16")).toThrow(
      UnsupportedSchemaVersionError,
    );
  });
});
