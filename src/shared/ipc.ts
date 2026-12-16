import type {
  AppSnapshot,
  ContactImportPreview,
  ContactImportResult,
  ContactInput,
  MessageInput,
  QueueStartInput,
  QueueState,
  Settings,
  WhatsAppState,
} from "./contracts";

export const IPC_CHANNELS = {
  getSnapshot: "data:get-snapshot",
  addContact: "contacts:add",
  updateContact: "contacts:update",
  removeContact: "contacts:remove",
  pickContactsSpreadsheet: "contacts:import-pick",
  confirmContactsImport: "contacts:import-confirm",
  addMessage: "messages:add",
  updateMessage: "messages:update",
  removeMessage: "messages:remove",
  updateSettings: "settings:update",
  whatsappGetState: "whatsapp:get-state",
  whatsappConnect: "whatsapp:connect",
  whatsappDisconnect: "whatsapp:disconnect",
  whatsappStateChanged: "whatsapp:state-changed",
  queueGetState: "queue:get-state",
  queueStart: "queue:start",
  queuePause: "queue:pause",
  queueResume: "queue:resume",
  queueCancel: "queue:cancel",
  queueStateChanged: "queue:state-changed",
} as const;

export type AppErrorCode =
  | "validation"
  | "duplicate_phone"
  | "not_found"
  | "storage_corrupt"
  | "storage_unsupported_version"
  | "storage_write_failed"
  | "whatsapp_not_connected"
  | "queue_already_running"
  | "queue_not_active"
  | "daily_limit_reached"
  | "unexpected";

export type IpcResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: { code: AppErrorCode; message: string } };

export interface AppApi {
  getSnapshot(): Promise<IpcResult<AppSnapshot>>;
  addContact(input: ContactInput): Promise<IpcResult<AppSnapshot>>;
  updateContact(id: string, input: ContactInput): Promise<IpcResult<AppSnapshot>>;
  removeContact(id: string): Promise<IpcResult<AppSnapshot>>;
  pickContactsSpreadsheet(): Promise<IpcResult<ContactImportPreview | null>>;
  confirmContactsImport(
    inputs: ContactInput[],
  ): Promise<IpcResult<ContactImportResult>>;
  addMessage(input: MessageInput): Promise<IpcResult<AppSnapshot>>;
  updateMessage(id: string, input: MessageInput): Promise<IpcResult<AppSnapshot>>;
  removeMessage(id: string): Promise<IpcResult<AppSnapshot>>;
  updateSettings(settings: Settings): Promise<IpcResult<AppSnapshot>>;
  getWhatsAppState(): Promise<IpcResult<WhatsAppState>>;
  connectWhatsApp(): Promise<IpcResult<WhatsAppState>>;
  disconnectWhatsApp(): Promise<IpcResult<WhatsAppState>>;
  onWhatsAppStateChanged(listener: (state: WhatsAppState) => void): () => void;
  getQueueState(): Promise<IpcResult<QueueState>>;
  startQueue(input: QueueStartInput): Promise<IpcResult<QueueState>>;
  pauseQueue(): Promise<IpcResult<QueueState>>;
  resumeQueue(): Promise<IpcResult<QueueState>>;
  cancelQueue(): Promise<IpcResult<QueueState>>;
  onQueueStateChanged(listener: (state: QueueState) => void): () => void;
}
