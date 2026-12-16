import { describe, expect, it } from "vitest";
import { createEmptyAppData } from "../../src/core/appData";
import {
  addContact,
  removeContact,
  updateContact,
} from "../../src/core/contacts";
import { DuplicatePhoneError, NotFoundError } from "../../src/core/errors";

describe("contacts operations", () => {
  it("adds a contact without mutating input", () => {
    const initial = createEmptyAppData("2026-12-16");
    const next = addContact(
      initial,
      { name: "Ana", phoneE164: "5511987654321", tags: ["vip"] },
      "c1",
    );

    expect(initial.contacts).toHaveLength(0);
    expect(next.contacts).toEqual([
      { id: "c1", name: "Ana", phoneE164: "5511987654321", tags: ["vip"] },
    ]);
  });

  it("throws DuplicatePhoneError when adding existing phone", () => {
    const withOne = addContact(
      createEmptyAppData("2026-12-16"),
      { name: "Ana", phoneE164: "5511987654321", tags: [] },
      "c1",
    );

    expect(() =>
      addContact(
        withOne,
        { name: "Bia", phoneE164: "5511987654321", tags: [] },
        "c2",
      ),
    ).toThrow(DuplicatePhoneError);
  });

  it("updates contact keeping its own phone without mutating input", () => {
    const withOne = addContact(
      createEmptyAppData("2026-12-16"),
      { name: "Ana", phoneE164: "5511987654321", tags: [] },
      "c1",
    );

    const updated = updateContact(withOne, "c1", {
      name: "Ana Maria",
      phoneE164: "5511987654321",
      tags: ["retorno"],
    });

    expect(withOne.contacts[0]?.name).toBe("Ana");
    expect(updated.contacts[0]).toEqual({
      id: "c1",
      name: "Ana Maria",
      phoneE164: "5511987654321",
      tags: ["retorno"],
    });
  });

  it("throws DuplicatePhoneError when updating to another contact's phone", () => {
    const d1 = addContact(
      createEmptyAppData("2026-12-16"),
      { name: "Ana", phoneE164: "5511987654321", tags: [] },
      "c1",
    );
    const d2 = addContact(
      d1,
      { name: "Bia", phoneE164: "5511988887777", tags: [] },
      "c2",
    );

    expect(() =>
      updateContact(d2, "c2", {
        name: "Bia",
        phoneE164: "5511987654321",
        tags: [],
      }),
    ).toThrow(DuplicatePhoneError);
  });

  it("throws NotFoundError when updating or removing unknown id", () => {
    const empty = createEmptyAppData("2026-12-16");
    expect(() =>
      updateContact(empty, "missing", {
        name: "Ana",
        phoneE164: "5511987654321",
        tags: [],
      }),
    ).toThrow(NotFoundError);
    expect(() => removeContact(empty, "missing")).toThrow(NotFoundError);
  });

  it("removes contact and cleans lastMessageIdByContact without mutating input", () => {
    const base = {
      ...addContact(
        createEmptyAppData("2026-12-16"),
        { name: "Ana", phoneE164: "5511987654321", tags: [] },
        "c1",
      ),
      sendState: {
        lastMessageIdByContact: { c1: "m1", c2: "m2" },
        dailyCount: { date: "2026-12-16", count: 0 },
      },
    };

    const next = removeContact(base, "c1");
    expect(base.contacts).toHaveLength(1);
    expect(base.sendState.lastMessageIdByContact).toEqual({ c1: "m1", c2: "m2" });
    expect(next.contacts).toHaveLength(0);
    expect(next.sendState.lastMessageIdByContact).toEqual({ c2: "m2" });
  });
});
