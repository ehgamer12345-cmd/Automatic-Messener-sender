import type { AppData, Contact } from "../shared/contracts";
import { DuplicatePhoneError, NotFoundError } from "./errors";
import type { ValidatedContactDraft } from "./validation";

/**
 * Returns a new `AppData` with the new contact appended.
 * Throws `DuplicatePhoneError` if `draft.phoneE164` already exists.
 */
export function addContact(
  data: AppData,
  draft: ValidatedContactDraft,
  id: string,
): AppData {
  if (data.contacts.some((contact) => contact.phoneE164 === draft.phoneE164)) {
    throw new DuplicatePhoneError(draft.phoneE164);
  }

  const newContact: Contact = {
    id,
    name: draft.name,
    phoneE164: draft.phoneE164,
    tags: [...draft.tags],
  };

  return {
    ...data,
    contacts: [...data.contacts, newContact],
  };
}

/**
 * Returns a new `AppData` with the specified contact updated.
 * Throws `NotFoundError` if `id` does not exist, or `DuplicatePhoneError` if another contact uses `draft.phoneE164`.
 */
export function updateContact(
  data: AppData,
  id: string,
  draft: ValidatedContactDraft,
): AppData {
  const index = data.contacts.findIndex((contact) => contact.id === id);
  if (index === -1) {
    throw new NotFoundError("contact", id);
  }

  if (
    data.contacts.some(
      (contact) => contact.id !== id && contact.phoneE164 === draft.phoneE164,
    )
  ) {
    throw new DuplicatePhoneError(draft.phoneE164);
  }

  const updated: Contact = {
    id,
    name: draft.name,
    phoneE164: draft.phoneE164,
    tags: [...draft.tags],
  };

  return {
    ...data,
    contacts: data.contacts.map((contact) =>
      contact.id === id ? updated : contact,
    ),
  };
}

/**
 * Returns a new `AppData` without the specified contact and cleans its `lastMessageIdByContact` entry.
 * Throws `NotFoundError` if `id` does not exist.
 */
export function removeContact(data: AppData, id: string): AppData {
  if (!data.contacts.some((contact) => contact.id === id)) {
    throw new NotFoundError("contact", id);
  }

  const nextLastMessage = { ...data.sendState.lastMessageIdByContact };
  delete nextLastMessage[id];

  return {
    ...data,
    contacts: data.contacts.filter((contact) => contact.id !== id),
    sendState: {
      ...data.sendState,
      lastMessageIdByContact: nextLastMessage,
    },
  };
}

/**
 * Immutably appends validated contacts whose `phoneE164` is not yet in `data.contacts`
 * or earlier in `drafts`, returning the updated `AppData` and import counts.
 */
export function addContactsBatch(
  data: AppData,
  drafts: readonly ValidatedContactDraft[],
  newId: () => string,
): { data: AppData; addedCount: number; skippedDuplicates: number } {
  const seenPhones = new Set(data.contacts.map((contact) => contact.phoneE164));
  const added: Contact[] = [];
  let skippedDuplicates = 0;

  for (const draft of drafts) {
    if (seenPhones.has(draft.phoneE164)) {
      skippedDuplicates += 1;
      continue;
    }
    seenPhones.add(draft.phoneE164);
    added.push({
      id: newId(),
      name: draft.name,
      phoneE164: draft.phoneE164,
      tags: [...draft.tags],
    });
  }

  return {
    data: {
      ...data,
      contacts: [...data.contacts, ...added],
    },
    addedCount: added.length,
    skippedDuplicates,
  };
}
