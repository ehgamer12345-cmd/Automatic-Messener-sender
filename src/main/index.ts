import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { app, BrowserWindow } from "electron";
import { IPC_CHANNELS } from "../shared/ipc";
import { createAppDataService } from "./appDataService";
import { DataFileStore } from "./dataFile";
import { registerIpcHandlers } from "./ipc";
import { createQueueRunner, type QueueRunner } from "./queueRunner";
import { createBaileysWhatsAppGateway } from "./whatsappGateway";

function localToday(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isAllowedDevNavigation(
  targetUrl: string,
  devServerUrl: string | undefined,
): boolean {
  if (!devServerUrl) {
    return false;
  }
  try {
    return new URL(targetUrl).origin === new URL(devServerUrl).origin;
  } catch {
    return false;
  }
}

function createMainWindow(): BrowserWindow {
  const mainWindow = new BrowserWindow({
    width: 1100,
    height: 750,
    title: "Automatic Messenger Inviter",
    webPreferences: {
      preload: fileURLToPath(new URL("../preload/index.cjs", import.meta.url)),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const devUrl = process.env.ELECTRON_RENDERER_URL;

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!isAllowedDevNavigation(url, devUrl)) {
      event.preventDefault();
    }
  });
  mainWindow.webContents.on("preload-error", (_event, preloadPath, error) => {
    console.error("preload-error", preloadPath, error);
  });
  mainWindow.webContents.on("render-process-gone", (_event, details) => {
    console.error("render-process-gone", details);
  });

  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadFile(
      fileURLToPath(new URL("../renderer/index.html", import.meta.url)),
    );
  }

  return mainWindow;
}

let activeRunner: QueueRunner | null = null;
let runnerActive = false;

app.whenReady().then(() => {
  const userDataDir = app.getPath("userData");
  const dataPath = join(userDataDir, "data.json");
  const sessionDir = join(userDataDir, "whatsapp-session");
  const store = new DataFileStore(dataPath);
  const service = createAppDataService(store, {
    newId: randomUUID,
    today: localToday,
  });

  const whatsappGateway = createBaileysWhatsAppGateway(sessionDir);
  const queueRunner = createQueueRunner({
    dataService: service,
    gateway: whatsappGateway,
    today: localToday,
  });
  activeRunner = queueRunner;

  registerIpcHandlers(service, whatsappGateway, queueRunner);
  const mainWindow = createMainWindow();

  const sendToWindow = (channel: string, payload: unknown): void => {
    if (!mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
      mainWindow.webContents.send(channel, payload);
    }
  };

  const unsubWa = whatsappGateway.onStateChange((state) => {
    sendToWindow(IPC_CHANNELS.whatsappStateChanged, state);
  });
  const unsubQueue = queueRunner.onStateChange((state) => {
    runnerActive = state.status === "running" || state.status === "paused";
    sendToWindow(IPC_CHANNELS.queueStateChanged, state);
  });

  mainWindow.on("closed", () => {
    unsubWa();
    unsubQueue();
  });

  if (existsSync(join(sessionDir, "creds.json"))) {
    void whatsappGateway.connect();
  }
});

app.on("window-all-closed", () => {
  if (runnerActive) {
    activeRunner?.cancel();
  }
  app.quit();
});
