import { describe, expect, it } from "vitest";
import { createEmptyAppData } from "../../src/core/appData";
import { addContact } from "../../src/core/contacts";
import { NotFoundError, ValidationError } from "../../src/core/errors";
import { addMessage } from "../../src/core/messages";
import {
  canSendMoreToday,
  computeDelayS,
  getEffectiveDailyCount,
  pickRandomMessageId,
  recordSuccessfulSend,
  validateQueueStartInput,
} from "../../src/core/queue";
import type { AppData, SendState, Settings } from "../../src/shared/contracts";

function makeSampleData(): AppData {
  let data = createEmptyAppData("2026-12-16");
  data = addContact(
    data,
    { name: "Ana", phoneE164: "5511987654321", tags: ["vip"] },
    "c1",
  );
  data = addContact(
    data,
    { name: "Bia", phoneE164: "5511988887777", tags: [] },
    "c2",
  );
  data = addMessage(data, { title: "Boas-vindas", body: "Olá {nome}" }, "m1");
  data = addMessage(data, { title: "Retorno", body: "Oi {nome}, tudo bem?" }, "m2");
  data = addMessage(data, { title: "Lembrete", body: "Lembrando, {nome}" }, "m3");
  return data;
}

describe("pickRandomMessageId", () => {
  it("avoids lastMessageId when alternatives exist", () => {
    expect(pickRandomMessageId(["m1", "m2", "m3"], "m2", () => 0)).toBe("m1");
    expect(pickRandomMessageId(["m1", "m2", "m3"], "m2", () => 0.99)).toBe("m3");
  });

  it("falls back to the single message when pool has length 1", () => {
    expect(pickRandomMessageId(["m1"], "m1", () => 0.5)).toBe("m1");
  });

  it("falls back to full pool when filtering leaves no candidates", () => {
    expect(pickRandomMessageId(["m1", "m1"], "m1", () => 0.4)).toBe("m1");
  });

  it("throws ValidationError when pool is empty or random() is out of [0, 1)", () => {
    expect(() => pickRandomMessageId([], undefined, () => 0)).toThrow(ValidationError);
    expect(() => pickRandomMessageId(["m1"], undefined, () => -0.1)).toThrow(
      ValidationError,
    );
    expect(() => pickRandomMessageId(["m1"], undefined, () => 1)).toThrow(
      ValidationError,
    );
    expect(() => pickRandomMessageId(["m1"], undefined, () => Number.NaN)).toThrow(
      ValidationError,
    );
  });
});

describe("computeDelayS", () => {
  const settings: Settings = { delayMinS: 20, delayMaxS: 60, dailyLimit: 50 };

  it("returns integer inside [delayMinS, delayMaxS]", () => {
    expect(computeDelayS(settings, () => 0)).toBe(20);
    expect(computeDelayS(settings, () => 0.999999)).toBe(60);
    expect(computeDelayS(settings, () => 0.5)).toBe(40);
  });

  it("handles equal min and max delay", () => {
    expect(
      computeDelayS({ delayMinS: 5, delayMaxS: 5, dailyLimit: 10 }, () => 0.9),
    ).toBe(5);
  });

  it("rejects delay below 5 s floor, inverted bounds, or invalid random()", () => {
    expect(() =>
      computeDelayS({ delayMinS: 4, delayMaxS: 10, dailyLimit: 10 }, () => 0),
    ).toThrow(ValidationError);
    expect(() =>
      computeDelayS({ delayMinS: 20, delayMaxS: 10, dailyLimit: 10 }, () => 0),
    ).toThrow(ValidationError);
    expect(() =>
      computeDelayS({ delayMinS: 5.5, delayMaxS: 10, dailyLimit: 10 }, () => 0),
    ).toThrow(ValidationError);
    expect(() => computeDelayS(settings, () => 1)).toThrow(ValidationError);
  });
});

describe("daily count helpers", () => {
  const state: SendState = {
    lastMessageIdByContact: { c1: "m1" },
    dailyCount: { date: "2026-12-16", count: 3 },
  };
  const settings: Settings = { delayMinS: 20, delayMaxS: 60, dailyLimit: 3 };

  it("returns stored count on same date and resets to 0 on date rollover", () => {
    expect(getEffectiveDailyCount(state, "2026-12-16")).toBe(3);
    expect(getEffectiveDailyCount(state, "2026-12-17")).toBe(0);
    expect(() => getEffectiveDailyCount(state, "invalid-date")).toThrow(ValidationError);
  });

  it("checks dailyLimit respecting date rollover", () => {
    expect(canSendMoreToday(state, settings, "2026-12-16")).toBe(false);
    expect(canSendMoreToday(state, { ...settings, dailyLimit: 4 }, "2026-12-16")).toBe(
      true,
    );
    expect(canSendMoreToday(state, settings, "2026-12-17")).toBe(true);
  });

  it("records successful send immutably and handles date rollover", () => {
    const initial = makeSampleData();
    const sameDay = recordSuccessfulSend(initial, "c1", "m2", "2026-12-16");

    expect(initial.sendState.lastMessageIdByContact).toEqual({});
    expect(initial.sendState.dailyCount).toEqual({ date: "2026-12-16", count: 0 });
    expect(sameDay.sendState.lastMessageIdByContact).toEqual({ c1: "m2" });
    expect(sameDay.sendState.dailyCount).toEqual({ date: "2026-12-16", count: 1 });

    const nextDay = recordSuccessfulSend(sameDay, "c2", "m1", "2026-12-17");
    expect(sameDay.sendState.lastMessageIdByContact).toEqual({ c1: "m2" });
    expect(sameDay.sendState.dailyCount).toEqual({ date: "2026-12-16", count: 1 });
    expect(nextDay.sendState.lastMessageIdByContact).toEqual({ c1: "m2", c2: "m1" });
    expect(nextDay.sendState.dailyCount).toEqual({ date: "2026-12-17", count: 1 });
  });
});

describe("validateQueueStartInput", () => {
  it("validates mixed random and specific items", () => {
    const data = makeSampleData();
    const plan = validateQueueStartInput(
      {
        items: [
          { contactId: "c1", mode: "random" },
          { contactId: "c2", mode: "specific", messageId: "m2" },
        ],
        randomPoolMessageIds: ["m1", "m3"],
      },
      data,
    );

    expect(plan.items).toHaveLength(2);
    expect(plan.items[0]?.contact.id).toBe("c1");
    expect(plan.items[0]?.mode).toBe("random");
    expect(plan.items[0]?.message).toBeNull();
    expect(plan.items[1]?.message?.id).toBe("m2");
    expect(plan.randomPoolMessages.map((m) => m.id)).toEqual(["m1", "m3"]);
  });

  it("allows empty randomPoolMessageIds when all items are specific", () => {
    const data = makeSampleData();
    const plan = validateQueueStartInput(
      {
        items: [{ contactId: "c1", mode: "specific", messageId: "m1" }],
        randomPoolMessageIds: [],
      },
      data,
    );

    expect(plan.items).toHaveLength(1);
    expect(plan.randomPoolMessages).toEqual([]);
  });

  it("rejects non-object, empty items, and invalid mode", () => {
    const data = makeSampleData();
    expect(() => validateQueueStartInput(null, data)).toThrow(ValidationError);
    expect(() =>
      validateQueueStartInput({ items: [], randomPoolMessageIds: ["m1"] }, data),
    ).toThrow(ValidationError);
    expect(() =>
      validateQueueStartInput(
        {
          items: [{ contactId: "c1", mode: "other" }],
          randomPoolMessageIds: ["m1"],
        },
        data,
      ),
    ).toThrow(ValidationError);
  });

  it("rejects duplicate contacts", () => {
    const data = makeSampleData();
    expect(() =>
      validateQueueStartInput(
        {
          items: [
            { contactId: "c1", mode: "specific", messageId: "m1" },
            { contactId: "c1", mode: "specific", messageId: "m2" },
          ],
          randomPoolMessageIds: [],
        },
        data,
      ),
    ).toThrow(ValidationError);
  });

  it("rejects unknown contact or unknown message", () => {
    const data = makeSampleData();
    expect(() =>
      validateQueueStartInput(
        {
          items: [{ contactId: "missing", mode: "specific", messageId: "m1" }],
          randomPoolMessageIds: [],
        },
        data,
      ),
    ).toThrow(NotFoundError);

    expect(() =>
      validateQueueStartInput(
        {
          items: [{ contactId: "c1", mode: "specific", messageId: "missing" }],
          randomPoolMessageIds: [],
        },
        data,
      ),
    ).toThrow(NotFoundError);

    expect(() =>
      validateQueueStartInput(
        {
          items: [{ contactId: "c1", mode: "random" }],
          randomPoolMessageIds: ["missing"],
        },
        data,
      ),
    ).toThrow(NotFoundError);
  });

  it("rejects missing messageId on specific and empty pool when any item is random", () => {
    const data = makeSampleData();
    expect(() =>
      validateQueueStartInput(
        {
          items: [{ contactId: "c1", mode: "specific" }],
          randomPoolMessageIds: [],
        },
        data,
      ),
    ).toThrow(ValidationError);

    expect(() =>
      validateQueueStartInput(
        {
          items: [{ contactId: "c1", mode: "random" }],
          randomPoolMessageIds: [],
        },
        data,
      ),
    ).toThrow(ValidationError);
  });
});
