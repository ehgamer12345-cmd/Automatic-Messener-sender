import type { Contact } from "../shared/contracts";
import { formatBrazilianPhone } from "./phone";

/**
 * Collects unique contact tags across `contacts`, deduplicating case-insensitively
 * (preserving the first seen spelling) and sorting alphabetically in pt-BR.
 */
export function collectUniqueTags(contacts: readonly Contact[]): string[] {
  const seen = new Set<string>();
  const unique: string[] = [];

  for (const contact of contacts) {
    for (const tag of contact.tags) {
      const key = tag.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(tag);
      }
    }
  }

  return unique.sort((a, b) =>
    a.localeCompare(b, "pt-BR", { sensitivity: "base" }),
  );
}

/**
 * Splits a comma-separated tag string into trimmed non-empty tag entries.
 */
export function parseTagListInput(raw: string): string[] {
  return raw
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

/**
 * Filters contacts by optional tag (case-insensitive) and search query
 * matching contact name, formatted Brazilian phone, or phone digits.
 */
export function filterContacts(
  contacts: readonly Contact[],
  query: string,
  selectedTag: string | null,
): Contact[] {
  const tagKey = selectedTag?.trim().toLowerCase() ?? "";
  const q = query.trim().toLowerCase();
  const qDigits = query.replace(/\D/g, "");

  return contacts.filter((contact) => {
    if (tagKey.length > 0) {
      const hasTag = contact.tags.some((tag) => tag.toLowerCase() === tagKey);
      if (!hasTag) {
        return false;
      }
    }

    if (q.length === 0) {
      return true;
    }

    if (contact.name.toLowerCase().includes(q)) {
      return true;
    }

    if (formatBrazilianPhone(contact.phoneE164).toLowerCase().includes(q)) {
      return true;
    }

    return qDigits.length > 0 && contact.phoneE164.includes(qDigits);
  });
}
