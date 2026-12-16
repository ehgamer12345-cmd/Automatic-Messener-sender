import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  DailyLimitReachedError,
  QueueStateError,
  WhatsAppNotConnectedError,
} from "../../src/core/errors";
import {
  createAppDataService,
  type AppDataService,
} from "../../src/main/appDataService";
import { DataFileStore } from "../../src/main/dataFile";
import { createQueueRunner, type SleepFn } from "../../src/main/queueRunner";
import type {
  WhatsAppCheckResult,
  WhatsAppGateway,
} from "../../src/main/whatsappGateway";
import type { QueueState, WhatsAppState } from "../../src/shared/contracts";

interface FakeGatewayControls {
  gateway: WhatsAppGateway;
  setConnectionState(next: WhatsAppState): void;
  setCheckResult(phoneE164: string, result: WhatsAppCheckResult): void;
  setSendError(jid: string, error: Error): void;
  sentCalls: Array<{ jid: string; text: string }>;
  checkedPhones: string[];
}

function createFakeGateway(initialConnected = true): FakeGatewayControls {
  let state: WhatsAppState = initialConnected
    ? {
        status: "connected",
        qrDataUrl: null,
        phoneNumber: "5511999990000",
        errorMessage: null,
      }
    : {
        status: "disconnected",
        qrDataUrl: null,
        phoneNumber: null,
        errorMessage: null,
      };

  const listeners = new Set<(next: WhatsAppState) => void>();
  const checkResults = new Map<string, WhatsAppCheckResult>();
  const sendErrors = new Map<string, Error>();
  const sentCalls: Array<{ jid: string; text: string }> = [];
  const checkedPhones: string[] = [];

  const gateway: WhatsAppGateway = {
    getState: () => ({ ...state }),
    connect: async () => ({ ...state }),
    disconnect: async () => ({ ...state }),
    checkNumber: async (phoneE164) => {
      checkedPhones.push(phoneE164);
      const configured = checkResults.get(phoneE164);
      if (configured) {
        return configured;
      }
      return { exists: true, jid: `${phoneE164}@s.whatsapp.net` };
    },
    sendText: async (jid, text) => {
      const error = sendErrors.get(jid);
      if (error) {
        throw error;
      }
      sentCalls.push({ jid, text });
    },
    onStateChange: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };

  return {
    gateway,
    setConnectionState(next) {
      state = next;
      const snapshot = { ...state };
      for (const listener of [...listeners]) {
        listener(snapshot);
      }
    },
    setCheckResult(phoneE164, result) {
      checkResults.set(phoneE164, result);
    },
    setSendError(jid, error) {
      sendErrors.set(jid, error);
    },
    sentCalls,
    checkedPhones,
  };
}

interface DeferredSleep {
  sleep: SleepFn;
  calls: Array<{ ms: number; signal: AbortSignal }>;
  waitForSleepCall(index: number): Promise<void>;
  resolveNext(): void;
}

function createDeferredSleep(): DeferredSleep {
  const calls: Array<{ ms: number; signal: AbortSignal }> = [];
  const resolvers: Array<() => void> = [];
  const waiters: Array<{ index: number; resolve: () => void }> = [];

  const sleep: SleepFn = (ms, signal) => {
    const idx = calls.length;
    calls.push({ ms, signal });
    for (let i = waiters.length - 1; i >= 0; i--) {
      const waiter = waiters[i];
      if (waiter && waiter.index === idx) {
        waiters.splice(i, 1);
        waiter.resolve();
      }
    }
    if (signal.aborted) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const finish = (): void => {
        const pos = resolvers.indexOf(finish);
        if (pos !== -1) {
          resolvers.splice(pos, 1);
        }
        signal.removeEventListener("abort", finish);
        resolve();
      };
      signal.addEventListener("abort", finish, { once: true });
      resolvers.push(finish);
    });
  };

  return {
    sleep,
    calls,
    waitForSleepCall(index) {
      if (calls.length > index) {
        return Promise.resolve();
      }
      return new Promise((resolve) => {
        waiters.push({ index, resolve });
      });
    },
    resolveNext() {
      const next = resolvers.shift();
      next?.();
    },
  };
}

async function waitForStatus(
  runner: {
    getState(): QueueState;
    onStateChange(listener: (s: QueueState) => void): () => void;
  },
  predicate: (s: QueueState) => boolean,
): Promise<QueueState> {
  const current = runner.getState();
  if (predicate(current)) {
    return current;
  }
  return new Promise((resolve) => {
    const unsubscribe = runner.onStateChange((next) => {
      if (predicate(next)) {
        unsubscribe();
        resolve(next);
      }
    });
  });
}

describe("queueRunner", () => {
  let dir: string;
  let filePath: string;
  let nextId: number;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "ami-runner-"));
    filePath = join(dir, "data.json");
    nextId = 1;
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  function makeService(todayDate = "2026-12-16"): AppDataService {
    const store = new DataFileStore(filePath);
    return createAppDataService(store, {
      newId: () => `id-${nextId++}`,
      today: () => todayDate,
    });
  }

  function seedContactsAndMessages(service: AppDataService) {
    service.addContact({ name: "Ana", phone: "11987654321", tags: ["vip"] });
    service.addContact({ name: "Bia", phone: "11988887777", tags: [] });
    service.addContact({ name: "Caio", phone: "11977776666", tags: [] });
    service.addMessage({ title: "Msg 1", body: "Olá {nome}!" });
    service.addMessage({ title: "Msg 2", body: "Oi {nome}, tudo bem?" });
    const snap = service.getSnapshot();
    return {
      c1: snap.contacts[0]!.id,
      c2: snap.contacts[1]!.id,
      c3: snap.contacts[2]!.id,
      m1: snap.messages[0]!.id,
      m2: snap.messages[1]!.id,
    };
  }

  it("executes specific and random sends, resolves JID, persists state, and respects delay bounds", async () => {
    const service = makeService();
    const { c1, c2, m1, m2 } = seedContactsAndMessages(service);
    service.updateSettings({ delayMinS: 10, delayMaxS: 20, dailyLimit: 50 });

    const fake = createFakeGateway();
    fake.setCheckResult("5511988887777", {
      exists: true,
      jid: "551188887777@s.whatsapp.net",
    });

    const sleepCalls: number[] = [];
    const runner = createQueueRunner({
      dataService: service,
      gateway: fake.gateway,
      random: () => 0.5,
      today: () => "2026-12-16",
      sleep: async (ms) => {
        sleepCalls.push(ms);
      },
    });

    runner.start({
      items: [
        { contactId: c1, mode: "specific", messageId: m1 },
        { contactId: c2, mode: "random" },
      ],
      randomPoolMessageIds: [m1, m2],
    });

    const finalState = await waitForStatus(
      runner,
      (s) => s.status === "completed",
    );

    expect(finalState.dailySentCount).toBe(2);
    expect(finalState.items.map((item) => item.status)).toEqual(["sent", "sent"]);
    expect(fake.sentCalls).toEqual([
      { jid: "5511987654321@s.whatsapp.net", text: "Olá Ana!" },
      { jid: "551188887777@s.whatsapp.net", text: "Oi Bia, tudo bem?" },
    ]);
    expect(sleepCalls).toHaveLength(1);
    expect(sleepCalls[0]).toBeGreaterThanOrEqual(10_000);
    expect(sleepCalls[0]).toBeLessThanOrEqual(20_000);

    const persisted = makeService().getAppData();
    expect(persisted.sendState.lastMessageIdByContact).toEqual({
      [c1]: m1,
      [c2]: m2,
    });
    expect(persisted.sendState.dailyCount).toEqual({
      date: "2026-12-16",
      count: 2,
    });
  });

  it("marks contact not on WhatsApp as failed without calling sendText or incrementing dailyCount", async () => {
    const service = makeService();
    const { c1, c2, m1 } = seedContactsAndMessages(service);
    const fake = createFakeGateway();
    fake.setCheckResult("5511987654321", { exists: false, jid: null });

    const runner = createQueueRunner({
      dataService: service,
      gateway: fake.gateway,
      random: () => 0,
      today: () => "2026-12-16",
      sleep: async () => {},
    });

    runner.start({
      items: [
        { contactId: c1, mode: "specific", messageId: m1 },
        { contactId: c2, mode: "specific", messageId: m1 },
      ],
      randomPoolMessageIds: [],
    });

    const finalState = await waitForStatus(
      runner,
      (s) => s.status === "completed",
    );

    expect(finalState.items[0]?.status).toBe("failed");
    expect(finalState.items[0]?.failureReason).toBe("not_on_whatsapp");
    expect(finalState.items[1]?.status).toBe("sent");
    expect(finalState.dailySentCount).toBe(1);
    expect(fake.sentCalls).toEqual([
      { jid: "5511988887777@s.whatsapp.net", text: "Olá Bia!" },
    ]);
  });

  it("stops cleanly when dailyLimit is reached mid-queue leaving remaining items pending", async () => {
    const service = makeService();
    const { c1, c2, c3, m1 } = seedContactsAndMessages(service);
    service.updateSettings({ delayMinS: 10, delayMaxS: 20, dailyLimit: 2 });

    const fake = createFakeGateway();
    const sleepCalls: number[] = [];
    const runner = createQueueRunner({
      dataService: service,
      gateway: fake.gateway,
      random: () => 0,
      today: () => "2026-12-16",
      sleep: async (ms) => {
        sleepCalls.push(ms);
      },
    });

    runner.start({
      items: [
        { contactId: c1, mode: "specific", messageId: m1 },
        { contactId: c2, mode: "specific", messageId: m1 },
        { contactId: c3, mode: "specific", messageId: m1 },
      ],
      randomPoolMessageIds: [],
    });

    const finalState = await waitForStatus(
      runner,
      (s) => s.status === "completed",
    );

    expect(finalState.dailySentCount).toBe(2);
    expect(finalState.items.map((item) => item.status)).toEqual([
      "sent",
      "sent",
      "pending",
    ]);
    expect(fake.sentCalls).toHaveLength(2);
    expect(sleepCalls).toHaveLength(1);

    expect(() =>
      runner.start({
        items: [{ contactId: c3, mode: "specific", messageId: m1 }],
        randomPoolMessageIds: [],
      }),
    ).toThrow(DailyLimitReachedError);
  });

  it("auto-pauses on disconnection mid-queue and resumes after reconnect + resume()", async () => {
    const service = makeService();
    const { c1, c2, m1 } = seedContactsAndMessages(service);
    service.updateSettings({ delayMinS: 10, delayMaxS: 10, dailyLimit: 50 });

    const fake = createFakeGateway();
    const deferred = createDeferredSleep();

    const runner = createQueueRunner({
      dataService: service,
      gateway: fake.gateway,
      random: () => 0,
      today: () => "2026-12-16",
      sleep: deferred.sleep,
    });

    runner.start({
      items: [
        { contactId: c1, mode: "specific", messageId: m1 },
        { contactId: c2, mode: "specific", messageId: m1 },
      ],
      randomPoolMessageIds: [],
    });

    await deferred.waitForSleepCall(0);
    expect(fake.sentCalls).toHaveLength(1);

    fake.setConnectionState({
      status: "disconnected",
      qrDataUrl: null,
      phoneNumber: null,
      errorMessage: "Caiu",
    });

    const pausedState = await waitForStatus(
      runner,
      (s) => s.status === "paused",
    );
    expect(deferred.calls[0]?.signal.aborted).toBe(true);
    expect(pausedState.waitingNextSendS).toBeNull();
    expect(pausedState.pauseReason).toBeTruthy();

    expect(() => runner.resume()).toThrow(WhatsAppNotConnectedError);

    fake.setConnectionState({
      status: "connected",
      qrDataUrl: null,
      phoneNumber: "5511999990000",
      errorMessage: null,
    });

    runner.resume();
    await deferred.waitForSleepCall(1);
    deferred.resolveNext();

    const completedState = await waitForStatus(
      runner,
      (s) => s.status === "completed",
    );
    expect(completedState.items.map((item) => item.status)).toEqual(["sent", "sent"]);
    expect(fake.sentCalls).toHaveLength(2);
  });

  it("interrupts wait on cancel(), marks remaining items failed (canceled), and does not mutate state afterward", async () => {
    const service = makeService();
    const { c1, c2, c3, m1 } = seedContactsAndMessages(service);
    service.updateSettings({ delayMinS: 15, delayMaxS: 15, dailyLimit: 50 });

    const fake = createFakeGateway();
    const deferred = createDeferredSleep();

    const runner = createQueueRunner({
      dataService: service,
      gateway: fake.gateway,
      random: () => 0,
      today: () => "2026-12-16",
      sleep: deferred.sleep,
    });

    runner.start({
      items: [
        { contactId: c1, mode: "specific", messageId: m1 },
        { contactId: c2, mode: "specific", messageId: m1 },
        { contactId: c3, mode: "specific", messageId: m1 },
      ],
      randomPoolMessageIds: [],
    });

    await deferred.waitForSleepCall(0);
    const canceledState = runner.cancel();

    expect(deferred.calls[0]?.signal.aborted).toBe(true);
    expect(canceledState.status).toBe("canceled");
    expect(canceledState.waitingNextSendS).toBeNull();
    expect(canceledState.items[0]?.status).toBe("sent");
    expect(canceledState.items[1]?.status).toBe("failed");
    expect(canceledState.items[1]?.failureReason).toBe("canceled");
    expect(canceledState.items[2]?.status).toBe("failed");
    expect(canceledState.items[2]?.failureReason).toBe("canceled");

    fake.setConnectionState({
      status: "disconnected",
      qrDataUrl: null,
      phoneNumber: null,
      errorMessage: "Desconectado",
    });
    deferred.resolveNext();
    await Promise.resolve();

    expect(runner.getState()).toEqual(canceledState);
  });

  it("enforces connection and state guards on start, pause, resume, and cancel", () => {
    const service = makeService();
    const { c1, m1 } = seedContactsAndMessages(service);
    const fake = createFakeGateway(false);

    const runner = createQueueRunner({
      dataService: service,
      gateway: fake.gateway,
      random: () => 0,
      today: () => "2026-12-16",
      sleep: async () => {},
    });

    expect(() =>
      runner.start({
        items: [{ contactId: c1, mode: "specific", messageId: m1 }],
        randomPoolMessageIds: [],
      }),
    ).toThrow(WhatsAppNotConnectedError);
    expect(() => runner.pause()).toThrow(QueueStateError);
    expect(() => runner.resume()).toThrow(QueueStateError);
    expect(() => runner.cancel()).toThrow(QueueStateError);
  });

  it("handles sendText errors as send_error without stopping subsequent items and supports manual pause/resume", async () => {
    const service = makeService();
    const { c1, c2, m1 } = seedContactsAndMessages(service);
    service.updateSettings({ delayMinS: 10, delayMaxS: 10, dailyLimit: 50 });

    const fake = createFakeGateway();
    fake.setSendError(
      "5511987654321@s.whatsapp.net",
      new Error("Timeout ao enviar"),
    );

    const runner = createQueueRunner({
      dataService: service,
      gateway: fake.gateway,
      random: () => 0,
      today: () => "2026-12-16",
      sleep: async () => {},
    });

    runner.start({
      items: [
        { contactId: c1, mode: "specific", messageId: m1 },
        { contactId: c2, mode: "specific", messageId: m1 },
      ],
      randomPoolMessageIds: [],
    });

    const paused = runner.pause();
    expect(paused.status).toBe("paused");
    runner.resume();

    const completed = await waitForStatus(
      runner,
      (s) => s.status === "completed",
    );
    expect(completed.items[0]?.status).toBe("failed");
    expect(completed.items[0]?.failureReason).toBe("send_error");
    expect(completed.items[1]?.status).toBe("sent");
    expect(completed.dailySentCount).toBe(1);
  });
});
