import {
  DailyLimitReachedError,
  QueueStateError,
  WhatsAppNotConnectedError,
} from "../core/errors";
import {
  canSendMoreToday,
  computeDelayS,
  getEffectiveDailyCount,
  validateQueueStartInput,
  type ValidatedQueuePlan,
} from "../core/queue";
import type { Message, QueueItemState, QueueState } from "../shared/contracts";
import type { AppDataService } from "./appDataService";
import {
  buildInitialQueueItems,
  cancelActiveQueueItems,
  cloneQueueState,
  defaultLocalToday,
  defaultSleep,
  deliverQueueItem,
  type SleepFn,
} from "./queueDelivery";
import type { WhatsAppGateway } from "./whatsappGateway";

export type { SleepFn };

export interface QueueRunnerDeps {
  dataService: AppDataService;
  gateway: WhatsAppGateway;
  random?: () => number;
  today?: () => string;
  sleep?: SleepFn;
}

export interface QueueRunner {
  getState(): QueueState;
  start(rawInput: unknown): QueueState;
  pause(): QueueState;
  resume(): QueueState;
  cancel(): QueueState;
  onStateChange(listener: (state: QueueState) => void): () => void;
}

const DISCONNECT_PAUSE_REASON =
  "Conexão com o WhatsApp perdida. Reconecte para retomar o disparo.";

function initialIdleState(): QueueState {
  return {
    status: "idle",
    items: [],
    dailySentCount: 0,
    dailyLimit: 0,
    waitingNextSendS: null,
    pauseReason: null,
  };
}

/**
 * Orchestrates sequential WhatsApp queue execution with delays, daily caps, pause/resume, and cancel.
 */
export function createQueueRunner(deps: QueueRunnerDeps): QueueRunner {
  const random = deps.random ?? Math.random;
  const today = deps.today ?? defaultLocalToday;
  const sleep = deps.sleep ?? defaultSleep;

  let activePlan: ValidatedQueuePlan | null = null;
  let randomMessagesById = new Map<string, Message>();
  let activeRunId = 0;
  let sleepController: AbortController | null = null;
  let needsDelayBeforeNextSend = false;

  let state: QueueState = initialIdleState();

  const listeners = new Set<(next: QueueState) => void>();

  function emitState(): void {
    const snapshot = cloneQueueState(state);
    for (const listener of [...listeners]) {
      listener(snapshot);
    }
  }

  function updateState(patch: Partial<QueueState>): void {
    state = { ...state, ...patch };
    emitState();
  }

  function abortSleep(): void {
    if (sleepController) {
      sleepController.abort();
      sleepController = null;
    }
  }

  function pauseInternal(reason: string): void {
    if (state.status !== "running") return;
    abortSleep();
    updateState({ status: "paused", waitingNextSendS: null, pauseReason: reason });
  }

  function pauseIfDisconnected(): boolean {
    if (deps.gateway.getState().status === "connected") return false;
    pauseInternal(DISCONNECT_PAUSE_REASON);
    return true;
  }

  function stopIfDailyLimitReached(): boolean {
    const data = deps.dataService.getAppData();
    const todayDate = today();
    if (canSendMoreToday(data.sendState, data.settings, todayDate)) return false;
    updateState({
      status: "completed",
      dailySentCount: getEffectiveDailyCount(data.sendState, todayDate),
      dailyLimit: data.settings.dailyLimit,
      waitingNextSendS: null,
      pauseReason: null,
    });
    return true;
  }

  function patchItem(index: number, patch: Partial<QueueItemState>): void {
    const item = state.items[index];
    if (!item) return;
    state.items[index] = { ...item, ...patch };
    emitState();
  }

  function isInterrupted(runId: number, signal?: AbortSignal): boolean {
    return runId !== activeRunId || state.status !== "running" || Boolean(signal?.aborted);
  }

  async function waitDelayIfNeeded(runId: number): Promise<boolean> {
    if (!needsDelayBeforeNextSend) return true;
    const delayS = computeDelayS(deps.dataService.getAppData().settings, random);
    const controller = new AbortController();
    sleepController = controller;
    updateState({ waitingNextSendS: delayS });

    try {
      await sleep(delayS * 1000, controller.signal);
    } catch (error) {
      if (!controller.signal.aborted) throw error;
    } finally {
      if (sleepController === controller) sleepController = null;
    }

    if (isInterrupted(runId, controller.signal)) return false;
    needsDelayBeforeNextSend = false;
    updateState({ waitingNextSendS: null });
    return true;
  }

  async function runLoop(runId: number): Promise<void> {
    while (!isInterrupted(runId)) {
      const nextIndex = state.items.findIndex((item) => item.status === "pending");
      if (nextIndex === -1) {
        updateState({ status: "completed", waitingNextSendS: null, pauseReason: null });
        return;
      }
      if (pauseIfDisconnected() || stopIfDailyLimitReached()) return;

      const okToProceed = await waitDelayIfNeeded(runId);
      if (!okToProceed || isInterrupted(runId)) return;
      if (pauseIfDisconnected() || stopIfDailyLimitReached()) return;

      const outcome = await deliverQueueItem({
        plan: activePlan!,
        randomMessagesById,
        index: nextIndex,
        dataService: deps.dataService,
        gateway: deps.gateway,
        random,
        today,
        isCanceled: () => runId !== activeRunId || state.status === "canceled",
        isPaused: () => state.status === "paused",
        getItem: (idx) => state.items[idx],
        patchItem,
        onSent: (dailySentCount, dailyLimit) => {
          needsDelayBeforeNextSend = true;
          updateState({ dailySentCount, dailyLimit });
        },
      });

      if (outcome === "paused_disconnect") {
        pauseInternal(DISCONNECT_PAUSE_REASON);
        return;
      }
      if (outcome === "canceled") return;
    }
  }

  deps.gateway.onStateChange((waState) => {
    if (state.status === "running" && waState.status !== "connected") {
      pauseInternal(DISCONNECT_PAUSE_REASON);
    }
  });

  function scheduleLoop(runId: number): void {
    queueMicrotask(() => {
      if (!isInterrupted(runId)) void runLoop(runId);
    });
  }

  return {
    getState(): QueueState {
      if (state.status !== "idle") return cloneQueueState(state);
      const data = deps.dataService.getAppData();
      return {
        ...initialIdleState(),
        dailySentCount: getEffectiveDailyCount(data.sendState, today()),
        dailyLimit: data.settings.dailyLimit,
      };
    },

    start(rawInput: unknown): QueueState {
      if (state.status === "running" || state.status === "paused") {
        throw new QueueStateError(
          "queue_already_running",
          "Já existe uma fila de disparo em andamento.",
        );
      }
      if (deps.gateway.getState().status !== "connected") {
        throw new WhatsAppNotConnectedError();
      }
      const data = deps.dataService.getAppData();
      const plan = validateQueueStartInput(rawInput, data);
      const currentToday = today();
      if (!canSendMoreToday(data.sendState, data.settings, currentToday)) {
        throw new DailyLimitReachedError(data.settings.dailyLimit);
      }

      activePlan = plan;
      randomMessagesById = new Map(plan.randomPoolMessages.map((m) => [m.id, m]));
      needsDelayBeforeNextSend = false;
      const runId = ++activeRunId;

      updateState({
        status: "running",
        items: buildInitialQueueItems(plan),
        dailySentCount: getEffectiveDailyCount(data.sendState, currentToday),
        dailyLimit: data.settings.dailyLimit,
        waitingNextSendS: null,
        pauseReason: null,
      });
      scheduleLoop(runId);
      return cloneQueueState(state);
    },

    pause(): QueueState {
      if (state.status !== "running") {
        throw new QueueStateError("queue_not_active", "Não há disparo em execução para pausar.");
      }
      pauseInternal("Disparo pausado pelo usuário.");
      return cloneQueueState(state);
    },

    resume(): QueueState {
      if (state.status !== "paused") {
        throw new QueueStateError("queue_not_active", "O disparo não está pausado.");
      }
      if (deps.gateway.getState().status !== "connected") {
        throw new WhatsAppNotConnectedError("Reconecte o WhatsApp antes de retomar o disparo.");
      }
      if (!state.items.some((item) => item.status === "pending")) {
        updateState({ status: "completed", waitingNextSendS: null, pauseReason: null });
        return cloneQueueState(state);
      }
      const runId = ++activeRunId;
      updateState({ status: "running", waitingNextSendS: null, pauseReason: null });
      scheduleLoop(runId);
      return cloneQueueState(state);
    },

    cancel(): QueueState {
      if (state.status !== "running" && state.status !== "paused") {
        throw new QueueStateError("queue_not_active", "Não há disparo ativo para cancelar.");
      }
      activeRunId++;
      abortSleep();
      updateState({
        status: "canceled",
        items: cancelActiveQueueItems(state.items),
        waitingNextSendS: null,
        pauseReason: null,
      });
      return cloneQueueState(state);
    },

    onStateChange(listener: (next: QueueState) => void): () => void {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}
