export type PhoneInvalidReason =
  | "empty"
  | "characters"
  | "length"
  | "country"
  | "ddd"
  | "subscriber";

export class ValidationError extends Error {
  readonly field: string;

  constructor(field: string, message: string) {
    super(message);
    this.name = "ValidationError";
    this.field = field;
  }
}

export class InvalidPhoneError extends ValidationError {
  readonly reason: PhoneInvalidReason;

  constructor(reason: PhoneInvalidReason, message: string) {
    super("phone", message);
    this.name = "InvalidPhoneError";
    this.reason = reason;
  }
}

export class DuplicatePhoneError extends Error {
  readonly phoneE164: string;

  constructor(phoneE164: string) {
    super(`Já existe um contato cadastrado com o telefone ${phoneE164}.`);
    this.name = "DuplicatePhoneError";
    this.phoneE164 = phoneE164;
  }
}

export class NotFoundError extends Error {
  readonly entity: "contact" | "message";
  readonly id: string;

  constructor(entity: "contact" | "message", id: string) {
    const label = entity === "contact" ? "Contato" : "Mensagem";
    super(`${label} não encontrado(a).`);
    this.name = "NotFoundError";
    this.entity = entity;
    this.id = id;
  }
}

export class CorruptDataError extends Error {
  constructor(detail?: string) {
    super(
      detail
        ? `O arquivo de dados está corrompido: ${detail}`
        : "O arquivo de dados está corrompido.",
    );
    this.name = "CorruptDataError";
  }
}

export class UnsupportedSchemaVersionError extends Error {
  readonly version: unknown;

  constructor(version: unknown) {
    super(
      `A versão do arquivo de dados (${String(version)}) não é compatível com esta versão do aplicativo.`,
    );
    this.name = "UnsupportedSchemaVersionError";
    this.version = version;
  }
}

export class WhatsAppNotConnectedError extends Error {
  constructor(message = "Conecte o WhatsApp antes de iniciar o disparo.") {
    super(message);
    this.name = "WhatsAppNotConnectedError";
  }
}

export type QueueStateErrorCode = "queue_already_running" | "queue_not_active";

export class QueueStateError extends Error {
  readonly code: QueueStateErrorCode;

  constructor(code: QueueStateErrorCode, message: string) {
    super(message);
    this.name = "QueueStateError";
    this.code = code;
  }
}

export class DailyLimitReachedError extends Error {
  readonly limit: number;

  constructor(limit: number) {
    super(`O limite diário de ${limit} envios já foi atingido hoje.`);
    this.name = "DailyLimitReachedError";
    this.limit = limit;
  }
}
