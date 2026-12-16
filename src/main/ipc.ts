import { ipcMain } from "electron";
import {
  CorruptDataError,
  DuplicatePhoneError,
  NotFoundError,
  UnsupportedSchemaVersionError,
  ValidationError,
} from "../core/errors";
import { IPC_CHANNELS, type IpcResult } from "../shared/ipc";
import type { AppDataService } from "./appDataService";

function isErrnoException(error: unknown): error is NodeJS.ErrnoException {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof (error as { code?: unknown }).code === "string"
  );
}

function toErrorResult(
  error: unknown,
  filePath: string,
): IpcResult<never> {
  if (error instanceof ValidationError) {
    return {
      ok: false,
      error: { code: "validation", message: error.message },
    };
  }
  if (error instanceof DuplicatePhoneError) {
    return {
      ok: false,
      error: { code: "duplicate_phone", message: error.message },
    };
  }
  if (error instanceof NotFoundError) {
    return {
      ok: false,
      error: { code: "not_found", message: error.message },
    };
  }
  if (error instanceof CorruptDataError) {
    return {
      ok: false,
      error: {
        code: "storage_corrupt",
        message: `${error.message} Arquivo: ${filePath}`,
      },
    };
  }
  if (error instanceof UnsupportedSchemaVersionError) {
    return {
      ok: false,
      error: {
        code: "storage_unsupported_version",
        message: `${error.message} Arquivo: ${filePath}`,
      },
    };
  }
  if (isErrnoException(error)) {
    return {
      ok: false,
      error: {
        code: "storage_write_failed",
        message: `Não foi possível salvar os dados em ${filePath} (${error.code}).`,
      },
    };
  }

  console.error(error);
  return {
    ok: false,
    error: {
      code: "unexpected",
      message: "Ocorreu um erro inesperado ao processar a solicitação.",
    },
  };
}

function handle<T>(fn: () => T, filePath: string): IpcResult<T> {
  try {
    return { ok: true, value: fn() };
  } catch (error) {
    return toErrorResult(error, filePath);
  }
}

/**
 * Registers typed IPC handlers for contacts, messages, and settings.
 */
export function registerIpcHandlers(service: AppDataService): void {
  const { filePath } = service;

  ipcMain.handle(IPC_CHANNELS.getSnapshot, () =>
    handle(() => service.getSnapshot(), filePath),
  );
  ipcMain.handle(IPC_CHANNELS.addContact, (_event, input: unknown) =>
    handle(() => service.addContact(input), filePath),
  );
  ipcMain.handle(
    IPC_CHANNELS.updateContact,
    (_event, id: unknown, input: unknown) =>
      handle(() => service.updateContact(id, input), filePath),
  );
  ipcMain.handle(IPC_CHANNELS.removeContact, (_event, id: unknown) =>
    handle(() => service.removeContact(id), filePath),
  );
  ipcMain.handle(IPC_CHANNELS.addMessage, (_event, input: unknown) =>
    handle(() => service.addMessage(input), filePath),
  );
  ipcMain.handle(
    IPC_CHANNELS.updateMessage,
    (_event, id: unknown, input: unknown) =>
      handle(() => service.updateMessage(id, input), filePath),
  );
  ipcMain.handle(IPC_CHANNELS.removeMessage, (_event, id: unknown) =>
    handle(() => service.removeMessage(id), filePath),
  );
  ipcMain.handle(IPC_CHANNELS.updateSettings, (_event, settings: unknown) =>
    handle(() => service.updateSettings(settings), filePath),
  );
}
