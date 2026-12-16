import { normalizeBrazilianPhone } from "../core/phone";
import {
  getEffectiveDailyCount,
  pickRandomMessageId,
  type ValidatedQueuePlan,
} from "../core/queue";
import { renderMessage } from "../core/template";
import type {
  Message,
  QueueFailureReason,
  QueueItemState,
  QueueState,
} from "../shared/contracts";
import type { AppDataService } from "./appDataService";
import type { WhatsAppCheckResult, WhatsAppGateway } from "./whatsappGateway";

export type QueueItemOutcome = "continue" | "paused_disconnect" | "canceled";

export type SleepFn = (ms: number, signal: AbortSignal) => Promise<void>;

export function defaultLocalToday(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export function defaultSleep(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    function onAbort(): void {
      clearTimeout(timer);
      resolve();
    }
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

export interface DeliverQueueItemContext {
  plan: ValidatedQueuePlan;
  randomMessagesById: ReadonlyMap<string, Message>;
  index: number;
  dataService: AppDataService;
  gateway: WhatsAppGateway;
  random: () => number;
  today: () => string;
  isCanceled: () => boolean;
  isPaused: () => boolean;
  getItem: (index: number) => QueueItemState | undefined;
  patchItem: (index: number, patch: Partial<QueueItemState>) => void;
  onSent: (dailySentCount: number, dailyLimit: number) => void;
}

export function cloneQueueState(state: QueueState): QueueState {
  return { ...state, items: state.items.map((item) => ({ ...item })) };
}

export function buildInitialQueueItems(
  plan: ValidatedQueuePlan,
): QueueItemState[] {
  return plan.items.map((item) => ({
    contactId: item.contact.id,
    contactName: item.contact.name,
    phoneE164: item.contact.phoneE164,
    mode: item.mode,
    messageId: item.message ? item.message.id : null,
    messageTitle: item.message ? item.message.title : null,
    status: "pending",
    failureReason: null,
    errorMessage: null,
  }));
}

export function cancelActiveQueueItems(
  items: readonly QueueItemState[],
): QueueItemState[] {
  return items.map((item) =>
    item.status === "pending" || item.status === "sending"
      ? {
          ...item,
          status: "failed",
          failureReason: "canceled",
          errorMessage: "Disparo cancelado pelo usuário.",
        }
      : { ...item },
  );
}

function resolveItemMessage(ctx: DeliverQueueItemContext): Message {
  const planItem = ctx.plan.items[ctx.index]!;
  if (planItem.mode === "specific" && planItem.message) {
    return planItem.message;
  }
  const poolIds = ctx.plan.randomPoolMessages.map((msg) => msg.id);
  const lastId =
    ctx.dataService.getAppData().sendState.lastMessageIdByContact[
      planItem.contact.id
    ];
  const pickedId = pickRandomMessageId(poolIds, lastId, ctx.random);
  return ctx.randomMessagesById.get(pickedId)!;
}

function failItem(
  ctx: DeliverQueueItemContext,
  failureReason: QueueFailureReason,
  errorMessage: string,
): void {
  ctx.patchItem(ctx.index, {
    status: "failed",
    failureReason,
    errorMessage,
  });
}

/**
 * Validates the phone, checks WhatsApp registration, sends the rendered message, and persists send state.
 */
export async function deliverQueueItem(
  ctx: DeliverQueueItemContext,
): Promise<QueueItemOutcome> {
  const planItem = ctx.plan.items[ctx.index];
  if (!planItem || !ctx.getItem(ctx.index)) {
    return "continue";
  }

  let normalizedPhone: string;
  try {
    normalizedPhone = normalizeBrazilianPhone(planItem.contact.phoneE164);
  } catch (error) {
    failItem(
      ctx,
      "invalid_number",
      error instanceof Error ? error.message : "Número de telefone inválido.",
    );
    return "continue";
  }

  const chosenMessage = resolveItemMessage(ctx);
  ctx.patchItem(ctx.index, {
    messageId: chosenMessage.id,
    messageTitle: chosenMessage.title,
    status: "sending",
    failureReason: null,
    errorMessage: null,
  });

  let checkResult: WhatsAppCheckResult;
  try {
    checkResult = await ctx.gateway.checkNumber(normalizedPhone);
  } catch (error) {
    if (ctx.isCanceled()) return "canceled";
    if (ctx.isPaused() || ctx.gateway.getState().status !== "connected") {
      ctx.patchItem(ctx.index, {
        messageId: planItem.message?.id ?? null,
        messageTitle: planItem.message?.title ?? null,
        status: "pending",
        failureReason: null,
        errorMessage: null,
      });
      return "paused_disconnect";
    }
    failItem(
      ctx,
      "send_error",
      error instanceof Error ? error.message : "Erro ao verificar o número no WhatsApp.",
    );
    return "continue";
  }

  if (ctx.isCanceled()) return "canceled";
  if (!checkResult.exists || !checkResult.jid) {
    failItem(ctx, "not_on_whatsapp", "Este número não possui WhatsApp.");
    return "continue";
  }

  try {
    await ctx.gateway.sendText(
      checkResult.jid,
      renderMessage(chosenMessage.body, planItem.contact.name),
    );
  } catch (error) {
    if (ctx.isCanceled()) return "canceled";
    failItem(
      ctx,
      "send_error",
      error instanceof Error ? error.message : "Falha ao enviar a mensagem.",
    );
    return ctx.gateway.getState().status !== "connected"
      ? "paused_disconnect"
      : "continue";
  }

  if (ctx.isCanceled()) return "canceled";

  const updatedData = ctx.dataService.recordSuccessfulSend(
    planItem.contact.id,
    chosenMessage.id,
  );
  ctx.patchItem(ctx.index, {
    status: "sent",
    failureReason: null,
    errorMessage: null,
  });
  ctx.onSent(
    getEffectiveDailyCount(updatedData.sendState, ctx.today()),
    updatedData.settings.dailyLimit,
  );
  return "continue";
}
