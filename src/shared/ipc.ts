import type {
  AppSnapshot,
  ContactInput,
  MessageInput,
  Settings,
} from "./contracts";

export const IPC_CHANNELS = {
  getSnapshot: "data:get-snapshot",
  addContact: "contacts:add",
  updateContact: "contacts:update",
  removeContact: "contacts:remove",
  addMessage: "messages:add",
  updateMessage: "messages:update",
  removeMessage: "messages:remove",
  updateSettings: "settings:update",
} as const;

export type AppErrorCode =
  | "validation"
  | "duplicate_phone"
  | "not_found"
  | "storage_corrupt"
  | "storage_unsupported_version"
  | "storage_write_failed"
  | "unexpected";

export type IpcResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: { code: AppErrorCode; message: string } };

export interface AppApi {
  getSnapshot(): Promise<IpcResult<AppSnapshot>>;
  addContact(input: ContactInput): Promise<IpcResult<AppSnapshot>>;
  updateContact(id: string, input: ContactInput): Promise<IpcResult<AppSnapshot>>;
  removeContact(id: string): Promise<IpcResult<AppSnapshot>>;
  addMessage(input: MessageInput): Promise<IpcResult<AppSnapshot>>;
  updateMessage(id: string, input: MessageInput): Promise<IpcResult<AppSnapshot>>;
  removeMessage(id: string): Promise<IpcResult<AppSnapshot>>;
  updateSettings(settings: Settings): Promise<IpcResult<AppSnapshot>>;
}
