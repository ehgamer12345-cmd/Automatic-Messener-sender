import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  CorruptDataError,
  DuplicatePhoneError,
  ValidationError,
} from "../../src/core/errors";
import { createAppDataService } from "../../src/main/appDataService";
import { DataFileStore } from "../../src/main/dataFile";

describe("appDataService", () => {
  let dir: string;
  let filePath: string;
  let nextId: number;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "ami-service-"));
    filePath = join(dir, "data.json");
    nextId = 1;
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  function makeService() {
    const store = new DataFileStore(filePath);
    return createAppDataService(store, {
      newId: () => `id-${nextId++}`,
      today: () => "2026-12-16",
    });
  }

  it("persists added contact to disk", () => {
    const service = makeService();
    const snapshot = service.addContact({
      name: "Ana",
      phone: "(11) 98765-4321",
      tags: ["retorno"],
    });

    expect(snapshot.contacts).toEqual([
      {
        id: "id-1",
        name: "Ana",
        phoneE164: "5511987654321",
        tags: ["retorno"],
      },
    ]);

    const reloaded = makeService().getSnapshot();
    expect(reloaded.contacts).toEqual(snapshot.contacts);
  });

  it("leaves disk file unchanged on validation error", () => {
    const service = makeService();
    service.addContact({
      name: "Ana",
      phone: "11987654321",
      tags: [],
    });
    const before = readFileSync(filePath);

    expect(() =>
      service.addContact({ name: "", phone: "11987654321", tags: [] }),
    ).toThrow(ValidationError);

    expect(readFileSync(filePath)).toEqual(before);
  });

  it("throws DuplicatePhoneError on duplicate phone", () => {
    const service = makeService();
    service.addContact({
      name: "Ana",
      phone: "11987654321",
      tags: [],
    });

    expect(() =>
      service.addContact({
        name: "Bia",
        phone: "(11) 98765-4321",
        tags: [],
      }),
    ).toThrow(DuplicatePhoneError);
  });

  it("persists updated settings to disk", () => {
    const service = makeService();
    const updated = service.updateSettings({
      delayMinS: 15,
      delayMaxS: 45,
      dailyLimit: 80,
    });

    expect(updated.settings).toEqual({
      delayMinS: 15,
      delayMaxS: 45,
      dailyLimit: 80,
    });
    expect(makeService().getSnapshot().settings).toEqual(updated.settings);
  });

  it("throws CorruptDataError on every method and leaves corrupt file byte-identical", () => {
    const rawBytes = Buffer.from("{corrupt", "utf-8");
    writeFileSync(filePath, rawBytes);
    const service = makeService();

    expect(() => service.getSnapshot()).toThrow(CorruptDataError);
    expect(() =>
      service.addContact({ name: "Ana", phone: "11987654321", tags: [] }),
    ).toThrow(CorruptDataError);
    expect(() =>
      service.updateContact("id-1", {
        name: "Ana",
        phone: "11987654321",
        tags: [],
      }),
    ).toThrow(CorruptDataError);
    expect(() => service.removeContact("id-1")).toThrow(CorruptDataError);
    expect(() =>
      service.addMessage({ title: "Oi", body: "Olá" }),
    ).toThrow(CorruptDataError);
    expect(() =>
      service.updateMessage("id-1", { title: "Oi", body: "Olá" }),
    ).toThrow(CorruptDataError);
    expect(() => service.removeMessage("id-1")).toThrow(CorruptDataError);
    expect(() =>
      service.updateSettings({ delayMinS: 20, delayMaxS: 60, dailyLimit: 50 }),
    ).toThrow(CorruptDataError);

    expect(existsSync(`${filePath}.tmp`)).toBe(false);
    expect(readFileSync(filePath)).toEqual(rawBytes);
  });
});
