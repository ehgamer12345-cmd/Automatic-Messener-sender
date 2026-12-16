export interface Contact {
  id: string;
  name: string;
  phoneE164: string;
  tags: string[];
}

export interface ContactInput {
  name: string;
  phone: string;
  tags: string[];
}

export interface Message {
  id: string;
  title: string;
  body: string;
}

export interface MessageInput {
  title: string;
  body: string;
}

export interface Settings {
  delayMinS: number;
  delayMaxS: number;
  dailyLimit: number;
}

export interface SendState {
  lastMessageIdByContact: Record<string, string>;
  dailyCount: {
    date: string;
    count: number;
  };
}

export interface AppData {
  schemaVersion: 1;
  contacts: Contact[];
  messages: Message[];
  settings: Settings;
  sendState: SendState;
}

export interface AppSnapshot {
  contacts: Contact[];
  messages: Message[];
  settings: Settings;
}

export type WhatsAppConnectionStatus =
  | "disconnected"
  | "connecting"
  | "qr"
  | "connected";

export interface WhatsAppState {
  status: WhatsAppConnectionStatus;
  qrDataUrl: string | null;
  phoneNumber: string | null;
  errorMessage: string | null;
}

export type QueueItemMode = "random" | "specific";

export interface QueueItemInput {
  contactId: string;
  mode: QueueItemMode;
  messageId?: string;
}

export interface QueueStartInput {
  items: QueueItemInput[];
  randomPoolMessageIds: string[];
}

export type QueueItemStatus = "pending" | "sending" | "sent" | "failed";

export type QueueFailureReason =
  | "invalid_number"
  | "not_on_whatsapp"
  | "send_error"
  | "canceled";

export type QueueRunStatus =
  | "idle"
  | "running"
  | "paused"
  | "completed"
  | "canceled";

export interface QueueItemState {
  contactId: string;
  contactName: string;
  phoneE164: string;
  mode: QueueItemMode;
  messageId: string | null;
  messageTitle: string | null;
  status: QueueItemStatus;
  failureReason: QueueFailureReason | null;
  errorMessage: string | null;
}

export interface QueueState {
  status: QueueRunStatus;
  items: QueueItemState[];
  dailySentCount: number;
  dailyLimit: number;
  waitingNextSendS: number | null;
  pauseReason: string | null;
}

export interface ImportValidContact {
  rowNumber: number;
  name: string;
  phoneE164: string;
  tags: string[];
}

export interface ImportInvalidRow {
  rowNumber: number;
  name: string;
  phone: string;
  reason: string;
}

export interface ImportDuplicateRow {
  rowNumber: number;
  name: string;
  phoneE164: string;
  reason: string;
}

export interface ContactImportPreview {
  fileName: string;
  totalRows: number;
  valid: ImportValidContact[];
  invalid: ImportInvalidRow[];
  duplicates: ImportDuplicateRow[];
}

export interface ContactImportResult {
  snapshot: AppSnapshot;
  addedCount: number;
  skippedDuplicates: number;
}
