import { ipcMain } from "electron";
import {
  CorruptDataError,
  DailyLimitReachedError,
  DuplicatePhoneError,
  NotFoundError,
  QueueStateError,
  UnsupportedSchemaVersionError,
  ValidationError,
  WhatsAppNotConnectedError,
} from "../core/errors";
import { IPC_CHANNELS, type IpcResult } from "../shared/ipc";
import type { AppDataService } from "./appDataService";
import type { QueueRunner } from "./queueRunner";
import type { WhatsAppGateway } from "./whatsappGateway";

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
    return { ok: false, error: { code: "validation", message: error.message } };
  }
  if (error instanceof DuplicatePhoneError) {
    return {
      ok: false,
      error: { code: "duplicate_phone", message: error.message },
    };
  }
  if (error instanceof NotFoundError) {
    return { ok: false, error: { code: "not_found", message: error.message } };
  }
  if (error instanceof WhatsAppNotConnectedError) {
    return {
      ok: false,
      error: { code: "whatsapp_not_connected", message: error.message },
    };
  }
  if (error instanceof QueueStateError) {
    return { ok: false, error: { code: error.code, message: error.message } };
  }
  if (error instanceof DailyLimitReachedError) {
    return {
      ok: false,
      error: { code: "daily_limit_reached", message: error.message },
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

async function handleAsync<T>(
  fn: () => Promise<T>,
  filePath: string,
): Promise<IpcResult<T>> {
  try {
    return { ok: true, value: await fn() };
  } catch (error) {
    return toErrorResult(error, filePath);
  }
}

/**
 * Registers typed IPC handlers for data persistence, WhatsApp connection, and send queue control.
 */
export function registerIpcHandlers(
  service: AppDataService,
  whatsappGateway: WhatsAppGateway,
  queueRunner: QueueRunner,
): void {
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

  ipcMain.handle(IPC_CHANNELS.whatsappGetState, () =>
    handle(() => whatsappGateway.getState(), filePath),
  );
  ipcMain.handle(IPC_CHANNELS.whatsappConnect, () =>
    handleAsync(() => whatsappGateway.connect(), filePath),
  );
  ipcMain.handle(IPC_CHANNELS.whatsappDisconnect, () =>
    handleAsync(() => whatsappGateway.disconnect(), filePath),
  );

  ipcMain.handle(IPC_CHANNELS.queueGetState, () =>
    handle(() => queueRunner.getState(), filePath),
  );
  ipcMain.handle(IPC_CHANNELS.queueStart, (_event, input: unknown) =>
    handle(() => queueRunner.start(input), filePath),
  );
  ipcMain.handle(IPC_CHANNELS.queuePause, () =>
    handle(() => queueRunner.pause(), filePath),
  );
  ipcMain.handle(IPC_CHANNELS.queueResume, () =>
    handle(() => queueRunner.resume(), filePath),
  );
  ipcMain.handle(IPC_CHANNELS.queueCancel, () =>
    handle(() => queueRunner.cancel(), filePath),
  );
}
