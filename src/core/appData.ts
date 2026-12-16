import type {
  AppData,
  AppSnapshot,
  Contact,
  Message,
  SendState,
} from "../shared/contracts";
import { DEFAULT_SETTINGS, SCHEMA_VERSION } from "../shared/limits";
import {
  CorruptDataError,
  UnsupportedSchemaVersionError,
  ValidationError,
} from "./errors";
import { normalizeBrazilianPhone } from "./phone";
import {
  validateContactInput,
  validateId,
  validateMessageInput,
  validateSettings,
} from "./validation";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseContacts(rawContacts: unknown): Contact[] {
  if (!Array.isArray(rawContacts)) {
    throw new CorruptDataError("lista de contatos inválida");
  }

  const seenIds = new Set<string>();
  const seenPhones = new Set<string>();
  const contacts: Contact[] = [];

  for (const item of rawContacts) {
    if (!isRecord(item)) {
      throw new CorruptDataError("contato inválido");
    }
    try {
      const id = validateId(item.id);
      if (seenIds.has(id)) {
        throw new CorruptDataError("identificador de contato duplicado");
      }
      if (typeof item.phoneE164 !== "string") {
        throw new CorruptDataError("telefone de contato inválido");
      }
      const normalized = normalizeBrazilianPhone(item.phoneE164);
      if (normalized !== item.phoneE164) {
        throw new CorruptDataError("telefone de contato fora do padrão E.164");
      }
      if (seenPhones.has(normalized)) {
        throw new CorruptDataError("telefone de contato duplicado");
      }
      const validated = validateContactInput({
        name: item.name,
        phone: item.phoneE164,
        tags: item.tags,
      });
      seenIds.add(id);
      seenPhones.add(validated.phoneE164);
      contacts.push({
        id,
        name: validated.name,
        phoneE164: validated.phoneE164,
        tags: validated.tags,
      });
    } catch (error) {
      if (error instanceof CorruptDataError) {
        throw error;
      }
      if (error instanceof ValidationError) {
        throw new CorruptDataError(error.message);
      }
      throw error;
    }
  }

  return contacts;
}

function parseMessages(rawMessages: unknown): Message[] {
  if (!Array.isArray(rawMessages)) {
    throw new CorruptDataError("lista de mensagens inválida");
  }

  const seenIds = new Set<string>();
  const messages: Message[] = [];

  for (const item of rawMessages) {
    if (!isRecord(item)) {
      throw new CorruptDataError("mensagem inválida");
    }
    try {
      const id = validateId(item.id);
      if (seenIds.has(id)) {
        throw new CorruptDataError("identificador de mensagem duplicado");
      }
      const validated = validateMessageInput({
        title: item.title,
        body: item.body,
      });
      seenIds.add(id);
      messages.push({
        id,
        title: validated.title,
        body: validated.body,
      });
    } catch (error) {
      if (error instanceof CorruptDataError) {
        throw error;
      }
      if (error instanceof ValidationError) {
        throw new CorruptDataError(error.message);
      }
      throw error;
    }
  }

  return messages;
}

function parseSendState(rawSendState: unknown): SendState {
  if (!isRecord(rawSendState)) {
    throw new CorruptDataError("estado de envio inválido");
  }

  const rawLastMap = rawSendState.lastMessageIdByContact;
  if (!isRecord(rawLastMap)) {
    throw new CorruptDataError("mapa de últimas mensagens inválido");
  }
  const lastMessageIdByContact: Record<string, string> = {};
  for (const [contactId, messageId] of Object.entries(rawLastMap)) {
    if (
      contactId.trim().length === 0 ||
      typeof messageId !== "string" ||
      messageId.trim().length === 0
    ) {
      throw new CorruptDataError("registro de última mensagem inválido");
    }
    lastMessageIdByContact[contactId] = messageId;
  }

  const rawDaily = rawSendState.dailyCount;
  if (!isRecord(rawDaily)) {
    throw new CorruptDataError("contagem diária inválida");
  }
  if (
    typeof rawDaily.date !== "string" ||
    !DATE_PATTERN.test(rawDaily.date) ||
    typeof rawDaily.count !== "number" ||
    !Number.isInteger(rawDaily.count) ||
    rawDaily.count < 0
  ) {
    throw new CorruptDataError("contagem diária inválida");
  }

  return {
    lastMessageIdByContact,
    dailyCount: {
      date: rawDaily.date,
      count: rawDaily.count,
    },
  };
}

/**
 * Creates a fresh `AppData` structure with default settings and empty lists.
 */
export function createEmptyAppData(today: string): AppData {
  return {
    schemaVersion: SCHEMA_VERSION,
    contacts: [],
    messages: [],
    settings: { ...DEFAULT_SETTINGS },
    sendState: {
      lastMessageIdByContact: {},
      dailyCount: {
        date: today,
        count: 0,
      },
    },
  };
}

/**
 * Validates and parses raw decoded JSON into a typed `AppData`.
 * Throws `UnsupportedSchemaVersionError` if `schemaVersion !== 1`, or `CorruptDataError` on structural defects.
 */
export function parseAppData(raw: unknown): AppData {
  if (!isRecord(raw)) {
    throw new CorruptDataError("estrutura raiz inválida");
  }

  if (
    !("schemaVersion" in raw) ||
    raw.schemaVersion === undefined ||
    raw.schemaVersion === null
  ) {
    throw new CorruptDataError("versão do esquema ausente");
  }

  if (raw.schemaVersion !== SCHEMA_VERSION) {
    throw new UnsupportedSchemaVersionError(raw.schemaVersion);
  }

  const contacts = parseContacts(raw.contacts);
  const messages = parseMessages(raw.messages);

  let settings;
  try {
    settings = validateSettings(raw.settings);
  } catch (error) {
    if (error instanceof ValidationError) {
      throw new CorruptDataError(error.message);
    }
    throw error;
  }

  const sendState = parseSendState(raw.sendState);

  return {
    schemaVersion: SCHEMA_VERSION,
    contacts,
    messages,
    settings,
    sendState,
  };
}

/**
 * Projects `AppData` into the UI-facing `AppSnapshot`.
 */
export function toSnapshot(data: AppData): AppSnapshot {
  return {
    contacts: data.contacts.map((contact) => ({
      ...contact,
      tags: [...contact.tags],
    })),
    messages: data.messages.map((message) => ({ ...message })),
    settings: { ...data.settings },
  };
}
