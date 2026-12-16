import { contextBridge, ipcRenderer } from "electron";
import { IPC_CHANNELS, type AppApi } from "../shared/ipc";

const api: AppApi = {
  getSnapshot: () => ipcRenderer.invoke(IPC_CHANNELS.getSnapshot),
  addContact: (input) => ipcRenderer.invoke(IPC_CHANNELS.addContact, input),
  updateContact: (id, input) =>
    ipcRenderer.invoke(IPC_CHANNELS.updateContact, id, input),
  removeContact: (id) => ipcRenderer.invoke(IPC_CHANNELS.removeContact, id),
  addMessage: (input) => ipcRenderer.invoke(IPC_CHANNELS.addMessage, input),
  updateMessage: (id, input) =>
    ipcRenderer.invoke(IPC_CHANNELS.updateMessage, id, input),
  removeMessage: (id) => ipcRenderer.invoke(IPC_CHANNELS.removeMessage, id),
  updateSettings: (settings) =>
    ipcRenderer.invoke(IPC_CHANNELS.updateSettings, settings),
};

contextBridge.exposeInMainWorld("api", api);
