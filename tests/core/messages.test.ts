import { describe, expect, it } from "vitest";
import { createEmptyAppData } from "../../src/core/appData";
import { NotFoundError } from "../../src/core/errors";
import {
  addMessage,
  removeMessage,
  updateMessage,
} from "../../src/core/messages";
import { updateSettings } from "../../src/core/settings";

describe("messages and settings operations", () => {
  it("adds a message without mutating input", () => {
    const initial = createEmptyAppData("2026-12-16");
    const next = addMessage(
      initial,
      { title: "Aviso", body: "Olá {nome}" },
      "m1",
    );

    expect(initial.messages).toHaveLength(0);
    expect(next.messages).toEqual([
      { id: "m1", title: "Aviso", body: "Olá {nome}" },
    ]);
  });

  it("updates a message without mutating input", () => {
    const withOne = addMessage(
      createEmptyAppData("2026-12-16"),
      { title: "Aviso", body: "Olá" },
      "m1",
    );

    const updated = updateMessage(withOne, "m1", {
      title: "Novo",
      body: "Oi {nome}",
    });

    expect(withOne.messages[0]?.title).toBe("Aviso");
    expect(updated.messages[0]).toEqual({
      id: "m1",
      title: "Novo",
      body: "Oi {nome}",
    });
  });

  it("throws NotFoundError when updating or removing unknown message", () => {
    const empty = createEmptyAppData("2026-12-16");
    expect(() =>
      updateMessage(empty, "missing", { title: "A", body: "B" }),
    ).toThrow(NotFoundError);
    expect(() => removeMessage(empty, "missing")).toThrow(NotFoundError);
  });

  it("removes message and cleans matching lastMessageIdByContact entries", () => {
    const base = {
      ...addMessage(
        createEmptyAppData("2026-12-16"),
        { title: "Aviso", body: "Olá" },
        "m1",
      ),
      sendState: {
        lastMessageIdByContact: { c1: "m1", c2: "m2", c3: "m1" },
        dailyCount: { date: "2026-12-16", count: 0 },
      },
    };

    const next = removeMessage(base, "m1");
    expect(base.messages).toHaveLength(1);
    expect(base.sendState.lastMessageIdByContact).toEqual({
      c1: "m1",
      c2: "m2",
      c3: "m1",
    });
    expect(next.messages).toHaveLength(0);
    expect(next.sendState.lastMessageIdByContact).toEqual({ c2: "m2" });
  });

  it("updates settings without mutating input", () => {
    const initial = createEmptyAppData("2026-12-16");
    const next = updateSettings(initial, {
      delayMinS: 10,
      delayMaxS: 30,
      dailyLimit: 100,
    });

    expect(initial.settings).toEqual({
      delayMinS: 20,
      delayMaxS: 60,
      dailyLimit: 50,
    });
    expect(next.settings).toEqual({
      delayMinS: 10,
      delayMaxS: 30,
      dailyLimit: 100,
    });
  });
});
