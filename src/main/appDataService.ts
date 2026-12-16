import { toSnapshot } from "../core/appData";
import {
  addContact,
  addContactsBatch,
  removeContact,
  updateContact,
} from "../core/contacts";
import { ValidationError } from "../core/errors";
import { addMessage, removeMessage, updateMessage } from "../core/messages";
import { recordSuccessfulSend as recordSendInData } from "../core/queue";
import { updateSettings } from "../core/settings";
import {
  validateContactInput,
  validateId,
  validateMessageInput,
  validateSettings,
} from "../core/validation";
import type {
  AppData,
  AppSnapshot,
  ContactImportResult,
} from "../shared/contracts";
import type { DataFileStore } from "./dataFile";

type ServiceState =
  | { kind: "ready"; data: AppData }
  | { kind: "failed"; error: unknown };

export interface AppDataServiceDeps {
  newId: () => string;
  today: () => string;
}

export interface AppDataService {
  readonly filePath: string;
  getAppData(): AppData;
  getSnapshot(): AppSnapshot;
  addContact(input: unknown): AppSnapshot;
  updateContact(id: unknown, input: unknown): AppSnapshot;
  removeContact(id: unknown): AppSnapshot;
  importContacts(inputs: unknown): ContactImportResult;
  addMessage(input: unknown): AppSnapshot;
  updateMessage(id: unknown, input: unknown): AppSnapshot;
  removeMessage(id: unknown): AppSnapshot;
  updateSettings(settings: unknown): AppSnapshot;
  recordSuccessfulSend(contactId: string, messageId: string): AppData;
}

/**
 * Coordinates boundary validation, pure core operations, and atomic persistence.
 */
export function createAppDataService(
  store: DataFileStore,
  deps: AppDataServiceDeps,
): AppDataService {
  let state: ServiceState;
  try {
    state = { kind: "ready", data: store.load(deps.today()) };
  } catch (error) {
    state = { kind: "failed", error };
  }

  function requireReady(): AppData {
    if (state.kind === "failed") {
      throw state.error;
    }
    return state.data;
  }

  function commitData(transform: (current: AppData) => AppData): AppData {
    const current = requireReady();
    const next = transform(current);
    store.save(next);
    state = { kind: "ready", data: next };
    return structuredClone(next);
  }

  function commit(transform: (current: AppData) => AppData): AppSnapshot {
    return toSnapshot(commitData(transform));
  }

  return {
    filePath: store.filePath,

    getAppData(): AppData {
      return structuredClone(requireReady());
    },

    getSnapshot(): AppSnapshot {
      return toSnapshot(requireReady());
    },

    addContact(input: unknown): AppSnapshot {
      return commit((current) => {
        const draft = validateContactInput(input);
        return addContact(current, draft, deps.newId());
      });
    },

    updateContact(id: unknown, input: unknown): AppSnapshot {
      return commit((current) => {
        const validId = validateId(id);
        const draft = validateContactInput(input);
        return updateContact(current, validId, draft);
      });
    },

    removeContact(id: unknown): AppSnapshot {
      return commit((current) => {
        const validId = validateId(id);
        return removeContact(current, validId);
      });
    },

    importContacts(inputs: unknown): ContactImportResult {
      if (!Array.isArray(inputs) || inputs.length === 0) {
        throw new ValidationError(
          "contacts",
          "Nenhum contato válido para importar.",
        );
      }

      const drafts = inputs.map((item) => validateContactInput(item));
      let addedCount = 0;
      let skippedDuplicates = 0;

      const next = commitData((current) => {
        const batch = addContactsBatch(current, drafts, deps.newId);
        addedCount = batch.addedCount;
        skippedDuplicates = batch.skippedDuplicates;
        return batch.data;
      });

      return {
        snapshot: toSnapshot(next),
        addedCount,
        skippedDuplicates,
      };
    },

    addMessage(input: unknown): AppSnapshot {
      return commit((current) => {
        const valid = validateMessageInput(input);
        return addMessage(current, valid, deps.newId());
      });
    },

    updateMessage(id: unknown, input: unknown): AppSnapshot {
      return commit((current) => {
        const validId = validateId(id);
        const valid = validateMessageInput(input);
        return updateMessage(current, validId, valid);
      });
    },

    removeMessage(id: unknown): AppSnapshot {
      return commit((current) => {
        const validId = validateId(id);
        return removeMessage(current, validId);
      });
    },

    updateSettings(settings: unknown): AppSnapshot {
      return commit((current) => {
        const valid = validateSettings(settings);
        return updateSettings(current, valid);
      });
    },

    recordSuccessfulSend(contactId: string, messageId: string): AppData {
      return commitData((current) =>
        recordSendInData(current, contactId, messageId, deps.today()),
      );
    },
  };
}
