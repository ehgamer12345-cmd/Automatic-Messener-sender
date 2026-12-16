import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";
import type { QueueState, WhatsAppState } from "../shared/contracts";
import { IPC_CHANNELS, type AppApi } from "../shared/ipc";

function subscribe<T>(
  channel: string,
  listener: (payload: T) => void,
): () => void {
  const handler = (_event: IpcRendererEvent, payload: T): void => {
    listener(payload);
  };
  ipcRenderer.on(channel, handler);
  return () => {
    ipcRenderer.off(channel, handler);
  };
}

const api: AppApi = {
  getSnapshot: () => ipcRenderer.invoke(IPC_CHANNELS.getSnapshot),
  addContact: (input) => ipcRenderer.invoke(IPC_CHANNELS.addContact, input),
  updateContact: (id, input) =>
    ipcRenderer.invoke(IPC_CHANNELS.updateContact, id, input),
  removeContact: (id) => ipcRenderer.invoke(IPC_CHANNELS.removeContact, id),
  pickContactsSpreadsheet: () =>
    ipcRenderer.invoke(IPC_CHANNELS.pickContactsSpreadsheet),
  confirmContactsImport: (inputs) =>
    ipcRenderer.invoke(IPC_CHANNELS.confirmContactsImport, inputs),
  addMessage: (input) => ipcRenderer.invoke(IPC_CHANNELS.addMessage, input),
  updateMessage: (id, input) =>
    ipcRenderer.invoke(IPC_CHANNELS.updateMessage, id, input),
  removeMessage: (id) => ipcRenderer.invoke(IPC_CHANNELS.removeMessage, id),
  updateSettings: (settings) =>
    ipcRenderer.invoke(IPC_CHANNELS.updateSettings, settings),
  getWhatsAppState: () => ipcRenderer.invoke(IPC_CHANNELS.whatsappGetState),
  connectWhatsApp: () => ipcRenderer.invoke(IPC_CHANNELS.whatsappConnect),
  disconnectWhatsApp: () =>
    ipcRenderer.invoke(IPC_CHANNELS.whatsappDisconnect),
  onWhatsAppStateChanged: (listener) =>
    subscribe<WhatsAppState>(IPC_CHANNELS.whatsappStateChanged, listener),
  getQueueState: () => ipcRenderer.invoke(IPC_CHANNELS.queueGetState),
  startQueue: (input) => ipcRenderer.invoke(IPC_CHANNELS.queueStart, input),
  pauseQueue: () => ipcRenderer.invoke(IPC_CHANNELS.queuePause),
  resumeQueue: () => ipcRenderer.invoke(IPC_CHANNELS.queueResume),
  cancelQueue: () => ipcRenderer.invoke(IPC_CHANNELS.queueCancel),
  onQueueStateChanged: (listener) =>
    subscribe<QueueState>(IPC_CHANNELS.queueStateChanged, listener),
};

contextBridge.exposeInMainWorld("api", api);
