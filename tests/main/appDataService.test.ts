import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

  it("imports valid contacts atomically in one save and skips duplicates safely", () => {
    const store = new DataFileStore(filePath);
    const service = createAppDataService(store, {
      newId: () => `id-${nextId++}`,
      today: () => "2026-12-16",
    });

    service.addContact({
      name: "Carlos",
      phone: "11999990000",
      tags: ["vip"],
    });

    const saveSpy = vi.spyOn(store, "save");

    const result = service.importContacts([
      { name: "Carlos Dup", phone: "(11) 99999-0000", tags: [] },
      { name: "Ana", phone: "11987654321", tags: ["retorno", "Retorno"] },
      { name: "Ana Dup", phone: "+55 11 98765-4321", tags: [] },
      { name: "Bruno", phone: "2132321010", tags: [] },
    ]);

    expect(saveSpy).toHaveBeenCalledTimes(1);
    expect(result.addedCount).toBe(2);
    expect(result.skippedDuplicates).toBe(2);
    expect(result.snapshot.contacts).toEqual([
      {
        id: "id-1",
        name: "Carlos",
        phoneE164: "5511999990000",
        tags: ["vip"],
      },
      {
        id: "id-2",
        name: "Ana",
        phoneE164: "5511987654321",
        tags: ["retorno"],
      },
      {
        id: "id-3",
        name: "Bruno",
        phoneE164: "552132321010",
        tags: [],
      },
    ]);

    const reloaded = makeService().getSnapshot();
    expect(reloaded.contacts).toEqual(result.snapshot.contacts);
  });

  it("rejects empty or invalid import batch without touching disk", () => {
    const service = makeService();
    service.addContact({
      name: "Ana",
      phone: "11987654321",
      tags: [],
    });
    const before = readFileSync(filePath);

    expect(() => service.importContacts([])).toThrow(ValidationError);
    expect(() =>
      service.importContacts([
        { name: "Ok", phone: "11912345678", tags: [] },
        { name: "", phone: "11988887777", tags: [] },
      ]),
    ).toThrow(ValidationError);

    expect(readFileSync(filePath)).toEqual(before);
  });
});
