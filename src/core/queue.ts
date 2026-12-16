import type {
  AppData,
  Contact,
  Message,
  QueueItemMode,
  SendState,
  Settings,
} from "../shared/contracts";
import { DAILY_LIMIT_MAX, DAILY_LIMIT_MIN, DELAY_MIN_FLOOR_S } from "../shared/limits";
import { NotFoundError, ValidationError } from "./errors";
import { validateId } from "./validation";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export interface ValidatedQueueItem {
  contact: Contact;
  mode: QueueItemMode;
  message: Message | null;
}

export interface ValidatedQueuePlan {
  items: ValidatedQueueItem[];
  randomPoolMessages: Message[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validateRandomSample(value: number): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value >= 1) {
    throw new ValidationError(
      "random",
      "O valor aleatório deve estar no intervalo [0, 1).",
    );
  }
  return value;
}

function validateDateString(today: string): void {
  if (typeof today !== "string" || !DATE_PATTERN.test(today)) {
    throw new ValidationError("today", "Data atual inválida (esperado AAAA-MM-DD).");
  }
}

/**
 * Picks a message ID from `poolMessageIds`, avoiding `lastMessageId` when alternatives exist.
 * Throws `ValidationError` if the pool is empty or `random()` returns a value outside `[0, 1)`.
 */
export function pickRandomMessageId(
  poolMessageIds: readonly string[],
  lastMessageId: string | undefined,
  random: () => number,
): string {
  if (poolMessageIds.length === 0) {
    throw new ValidationError(
      "randomPoolMessageIds",
      "Selecione pelo menos uma mensagem para o sorteio aleatório.",
    );
  }

  const r = validateRandomSample(random());

  if (poolMessageIds.length === 1) {
    const onlyId = poolMessageIds[0];
    if (onlyId === undefined) {
      throw new ValidationError("randomPoolMessageIds", "Conjunto de mensagens inválido.");
    }
    return onlyId;
  }

  const filtered =
    lastMessageId !== undefined
      ? poolMessageIds.filter((id) => id !== lastMessageId)
      : poolMessageIds;
  const candidates = filtered.length > 0 ? filtered : poolMessageIds;
  const index = Math.floor(r * candidates.length);
  const chosen = candidates[index];
  if (chosen === undefined) {
    throw new ValidationError("randomPoolMessageIds", "Conjunto de mensagens inválido.");
  }
  return chosen;
}

/**
 * Computes an integer send delay in seconds inside `[settings.delayMinS, settings.delayMaxS]`.
 * Enforces `delayMinS >= DELAY_MIN_FLOOR_S` and `delayMaxS >= delayMinS`.
 */
export function computeDelayS(settings: Settings, random: () => number): number {
  if (!Number.isInteger(settings.delayMinS) || settings.delayMinS < DELAY_MIN_FLOOR_S) {
    throw new ValidationError(
      "delayMinS",
      `O intervalo mínimo deve ser um inteiro de pelo menos ${DELAY_MIN_FLOOR_S} segundos.`,
    );
  }
  if (!Number.isInteger(settings.delayMaxS) || settings.delayMaxS < settings.delayMinS) {
    throw new ValidationError(
      "delayMaxS",
      "O intervalo máximo deve ser um inteiro maior ou igual ao mínimo.",
    );
  }

  const r = validateRandomSample(random());
  const span = settings.delayMaxS - settings.delayMinS + 1;
  return settings.delayMinS + Math.floor(r * span);
}

/**
 * Returns the number of successful sends on `today`, resetting to `0` on date rollover.
 */
export function getEffectiveDailyCount(sendState: SendState, today: string): number {
  validateDateString(today);
  return sendState.dailyCount.date === today ? sendState.dailyCount.count : 0;
}

/**
 * Returns whether another send is allowed on `today` without exceeding `settings.dailyLimit`.
 */
export function canSendMoreToday(
  sendState: SendState,
  settings: Settings,
  today: string,
): boolean {
  if (
    !Number.isInteger(settings.dailyLimit) ||
    settings.dailyLimit < DAILY_LIMIT_MIN ||
    settings.dailyLimit > DAILY_LIMIT_MAX
  ) {
    throw new ValidationError(
      "dailyLimit",
      `O limite diário deve estar entre ${DAILY_LIMIT_MIN} e ${DAILY_LIMIT_MAX}.`,
    );
  }
  return getEffectiveDailyCount(sendState, today) < settings.dailyLimit;
}

/**
 * Returns a new `AppData` recording a successful send for `contactId` using `messageId` on `today`.
 */
export function recordSuccessfulSend(
  data: AppData,
  contactId: string,
  messageId: string,
  today: string,
): AppData {
  const validContactId = validateId(contactId);
  const validMessageId = validateId(messageId);
  validateDateString(today);

  const nextCount = getEffectiveDailyCount(data.sendState, today) + 1;

  return {
    ...data,
    sendState: {
      lastMessageIdByContact: {
        ...data.sendState.lastMessageIdByContact,
        [validContactId]: validMessageId,
      },
      dailyCount: {
        date: today,
        count: nextCount,
      },
    },
  };
}

/**
 * Validates raw queue start input against current contacts and messages, returning a resolved plan.
 * Rejects duplicate contacts, unknown contacts/messages, invalid modes, and empty random pools when needed.
 */
export function validateQueueStartInput(
  input: unknown,
  data: AppData,
): ValidatedQueuePlan {
  if (!isRecord(input)) {
    throw new ValidationError("queue", "Dados da fila de disparo inválidos.");
  }
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new ValidationError(
      "items",
      "Selecione pelo menos um contato para iniciar o disparo.",
    );
  }
  if (!Array.isArray(input.randomPoolMessageIds)) {
    throw new ValidationError(
      "randomPoolMessageIds",
      "O conjunto de mensagens para sorteio deve ser uma lista.",
    );
  }

  const contactsById = new Map(data.contacts.map((c) => [c.id, c]));
  const messagesById = new Map(data.messages.map((m) => [m.id, m]));

  const seenPoolIds = new Set<string>();
  const randomPoolMessages: Message[] = [];
  for (const rawPoolId of input.randomPoolMessageIds) {
    const poolId = validateId(rawPoolId);
    const message = messagesById.get(poolId);
    if (!message) {
      throw new NotFoundError("message", poolId);
    }
    if (!seenPoolIds.has(poolId)) {
      seenPoolIds.add(poolId);
      randomPoolMessages.push({ ...message });
    }
  }

  const seenContactIds = new Set<string>();
  const items: ValidatedQueueItem[] = [];
  let hasRandomItem = false;

  for (const rawItem of input.items) {
    if (!isRecord(rawItem)) {
      throw new ValidationError("items", "Item da fila inválido.");
    }
    const contactId = validateId(rawItem.contactId);
    if (seenContactIds.has(contactId)) {
      throw new ValidationError(
        "items",
        "Cada contato pode aparecer apenas uma vez na fila de disparo.",
      );
    }
    const contact = contactsById.get(contactId);
    if (!contact) {
      throw new NotFoundError("contact", contactId);
    }
    seenContactIds.add(contactId);

    if (rawItem.mode !== "random" && rawItem.mode !== "specific") {
      throw new ValidationError("mode", "Modo de envio inválido.");
    }

    let message: Message | null = null;
    if (rawItem.mode === "specific") {
      if (typeof rawItem.messageId !== "string" || rawItem.messageId.trim().length === 0) {
        throw new ValidationError(
          "messageId",
          "Selecione uma mensagem específica para o contato.",
        );
      }
      const messageId = rawItem.messageId.trim();
      const foundMessage = messagesById.get(messageId);
      if (!foundMessage) {
        throw new NotFoundError("message", messageId);
      }
      message = { ...foundMessage };
    } else {
      hasRandomItem = true;
    }

    items.push({
      contact: { ...contact, tags: [...contact.tags] },
      mode: rawItem.mode,
      message,
    });
  }

  if (hasRandomItem && randomPoolMessages.length === 0) {
    throw new ValidationError(
      "randomPoolMessageIds",
      "Selecione pelo menos uma mensagem para o sorteio aleatório.",
    );
  }

  return { items, randomPoolMessages };
}
