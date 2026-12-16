import { InvalidPhoneError } from "./errors";

export const BRAZILIAN_DDDS: ReadonlySet<string> = new Set([
  "11", "12", "13", "14", "15", "16", "17", "18", "19",
  "21", "22", "24", "27", "28",
  "31", "32", "33", "34", "35", "37", "38",
  "41", "42", "43", "44", "45", "46", "47", "48", "49",
  "51", "53", "54", "55",
  "61", "62", "63", "64", "65", "66", "67", "68", "69",
  "71", "73", "74", "75", "77", "79",
  "81", "82", "83", "84", "85", "86", "87", "88", "89",
  "91", "92", "93", "94", "95", "96", "97", "98", "99",
]);

const ALLOWED_PHONE_CHARS = /^[0-9 ()+-]+$/;
const MOBILE_SUBSCRIBER = /^9\d{8}$/;
const LANDLINE_SUBSCRIBER = /^[2-5]\d{7}$/;

/**
 * Normalizes a Brazilian phone number into digits-only E.164 format (55 + DDD + subscriber).
 * Throws `InvalidPhoneError` with a specific `reason` if the input is invalid.
 */
export function normalizeBrazilianPhone(input: string): string {
  const trimmed = input.trim();
  if (trimmed.length === 0) {
    throw new InvalidPhoneError("empty", "Informe o número de telefone.");
  }

  if (!ALLOWED_PHONE_CHARS.test(trimmed)) {
    throw new InvalidPhoneError(
      "characters",
      "O telefone contém caracteres inválidos.",
    );
  }

  const digits = trimmed.replace(/\D/g, "");
  let normalized: string;

  if (digits.length === 10 || digits.length === 11) {
    normalized = `55${digits}`;
  } else if (digits.length === 12 || digits.length === 13) {
    if (!digits.startsWith("55")) {
      throw new InvalidPhoneError(
        "country",
        "Apenas números do Brasil (+55) são aceitos.",
      );
    }
    normalized = digits;
  } else {
    throw new InvalidPhoneError(
      "length",
      "O telefone deve ter DDD e 8 ou 9 dígitos.",
    );
  }

  const ddd = normalized.slice(2, 4);
  if (!BRAZILIAN_DDDS.has(ddd)) {
    throw new InvalidPhoneError("ddd", `O DDD ${ddd} não é válido no Brasil.`);
  }

  const subscriber = normalized.slice(4);
  if (
    !MOBILE_SUBSCRIBER.test(subscriber) &&
    !LANDLINE_SUBSCRIBER.test(subscriber)
  ) {
    throw new InvalidPhoneError(
      "subscriber",
      "O número deve ser um celular iniciado por 9 (9 dígitos) ou fixo iniciado por 2 a 5 (8 dígitos).",
    );
  }

  return normalized;
}

/**
 * Formats an already-normalized Brazilian E.164 phone (`55` + DDD + subscriber) for display.
 * Throws `InvalidPhoneError` if the input is not already normalized.
 */
export function formatBrazilianPhone(phoneE164: string): string {
  if (phoneE164.trim().length === 0) {
    throw new InvalidPhoneError("empty", "Informe o número de telefone.");
  }
  if (/\D/.test(phoneE164)) {
    throw new InvalidPhoneError(
      "characters",
      "O telefone normalizado deve conter apenas dígitos.",
    );
  }
  if (phoneE164.length !== 12 && phoneE164.length !== 13) {
    throw new InvalidPhoneError(
      "length",
      "O telefone normalizado deve ter 12 ou 13 dígitos.",
    );
  }
  if (!phoneE164.startsWith("55")) {
    throw new InvalidPhoneError(
      "country",
      "Apenas números do Brasil (+55) são aceitos.",
    );
  }

  const validated = normalizeBrazilianPhone(phoneE164);
  const ddd = validated.slice(2, 4);
  const subscriber = validated.slice(4);

  if (subscriber.length === 9) {
    return `+55 (${ddd}) ${subscriber.slice(0, 5)}-${subscriber.slice(5)}`;
  }

  return `+55 (${ddd}) ${subscriber.slice(0, 4)}-${subscriber.slice(4)}`;
}
