import type { MessageInput, Settings } from "../shared/contracts";
import {
  CONTACT_NAME_MAX_LENGTH,
  DAILY_LIMIT_MAX,
  DAILY_LIMIT_MIN,
  DELAY_MAX_CEILING_S,
  DELAY_MIN_FLOOR_S,
  MESSAGE_BODY_MAX_LENGTH,
  MESSAGE_TITLE_MAX_LENGTH,
  TAG_MAX_LENGTH,
} from "../shared/limits";
import { ValidationError } from "./errors";
import { normalizeBrazilianPhone } from "./phone";

export interface ValidatedContactDraft {
  name: string;
  phoneE164: string;
  tags: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireNonEmptyTrimmed(
  value: unknown,
  field: string,
  maxLength: number,
  emptyMessage: string,
  tooLongMessage: string,
): string {
  if (typeof value !== "string") {
    throw new ValidationError(field, emptyMessage);
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new ValidationError(field, emptyMessage);
  }
  if (trimmed.length > maxLength) {
    throw new ValidationError(field, tooLongMessage);
  }
  return trimmed;
}

function requireInteger(value: unknown, field: string, label: string): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new ValidationError(field, `${label} deve ser um número inteiro.`);
  }
  return value;
}

/**
 * Validates and normalizes contact input (`name`, `phone`, `tags`).
 * Throws `ValidationError` (or `InvalidPhoneError`) on invalid input.
 */
export function validateContactInput(input: unknown): ValidatedContactDraft {
  if (!isRecord(input)) {
    throw new ValidationError("contact", "Dados de contato inválidos.");
  }

  const name = requireNonEmptyTrimmed(
    input.name,
    "name",
    CONTACT_NAME_MAX_LENGTH,
    "Informe o nome do contato.",
    `O nome deve ter no máximo ${CONTACT_NAME_MAX_LENGTH} caracteres.`,
  );

  if (typeof input.phone !== "string") {
    throw new ValidationError("phone", "Informe o número de telefone.");
  }
  const phoneE164 = normalizeBrazilianPhone(input.phone);

  if (!Array.isArray(input.tags)) {
    throw new ValidationError("tags", "As etiquetas devem ser uma lista.");
  }

  const seenTags = new Set<string>();
  const tags: string[] = [];
  for (const rawTag of input.tags) {
    const tag = requireNonEmptyTrimmed(
      rawTag,
      "tags",
      TAG_MAX_LENGTH,
      "Etiqueta não pode estar vazia.",
      `Cada etiqueta deve ter no máximo ${TAG_MAX_LENGTH} caracteres.`,
    );
    const key = tag.toLowerCase();
    if (!seenTags.has(key)) {
      seenTags.add(key);
      tags.push(tag);
    }
  }

  return { name, phoneE164, tags };
}

/**
 * Validates message template input (`title` trimmed, `body` preserved verbatim).
 * Throws `ValidationError` on invalid input.
 */
export function validateMessageInput(input: unknown): MessageInput {
  if (!isRecord(input)) {
    throw new ValidationError("message", "Dados da mensagem inválidos.");
  }

  const title = requireNonEmptyTrimmed(
    input.title,
    "title",
    MESSAGE_TITLE_MAX_LENGTH,
    "Informe o título da mensagem.",
    `O título deve ter no máximo ${MESSAGE_TITLE_MAX_LENGTH} caracteres.`,
  );

  if (typeof input.body !== "string") {
    throw new ValidationError("body", "Informe o texto da mensagem.");
  }
  if (input.body.trim().length === 0) {
    throw new ValidationError("body", "O texto da mensagem não pode estar vazio.");
  }
  if (input.body.length > MESSAGE_BODY_MAX_LENGTH) {
    throw new ValidationError(
      "body",
      `O texto da mensagem deve ter no máximo ${MESSAGE_BODY_MAX_LENGTH} caracteres.`,
    );
  }

  return { title, body: input.body };
}

/**
 * Validates sending interval and daily limit settings.
 * Throws `ValidationError` on invalid input.
 */
export function validateSettings(input: unknown): Settings {
  if (!isRecord(input)) {
    throw new ValidationError("settings", "Configurações inválidas.");
  }

  const delayMinS = requireInteger(
    input.delayMinS,
    "delayMinS",
    "O intervalo mínimo",
  );
  const delayMaxS = requireInteger(
    input.delayMaxS,
    "delayMaxS",
    "O intervalo máximo",
  );
  const dailyLimit = requireInteger(
    input.dailyLimit,
    "dailyLimit",
    "O limite diário",
  );

  if (delayMinS < DELAY_MIN_FLOOR_S) {
    throw new ValidationError(
      "delayMinS",
      `O intervalo mínimo deve ser de pelo menos ${DELAY_MIN_FLOOR_S} segundos.`,
    );
  }
  if (delayMaxS > DELAY_MAX_CEILING_S) {
    throw new ValidationError(
      "delayMaxS",
      `O intervalo máximo deve ser de no máximo ${DELAY_MAX_CEILING_S} segundos.`,
    );
  }
  if (delayMaxS < delayMinS) {
    throw new ValidationError(
      "delayMaxS",
      "O intervalo máximo deve ser maior ou igual ao intervalo mínimo.",
    );
  }
  if (dailyLimit < DAILY_LIMIT_MIN || dailyLimit > DAILY_LIMIT_MAX) {
    throw new ValidationError(
      "dailyLimit",
      `O limite diário deve estar entre ${DAILY_LIMIT_MIN} e ${DAILY_LIMIT_MAX}.`,
    );
  }

  return { delayMinS, delayMaxS, dailyLimit };
}

/**
 * Validates a non-empty entity identifier.
 * Throws `ValidationError` on invalid input.
 */
export function validateId(input: unknown): string {
  if (typeof input !== "string") {
    throw new ValidationError("id", "Identificador inválido.");
  }
  const trimmed = input.trim();
  if (trimmed.length === 0) {
    throw new ValidationError("id", "Identificador inválido.");
  }
  return trimmed;
}
