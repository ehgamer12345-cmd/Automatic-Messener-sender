import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { app, BrowserWindow } from "electron";
import { createAppDataService } from "./appDataService";
import { DataFileStore } from "./dataFile";
import { registerIpcHandlers } from "./ipc";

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

app.whenReady().then(() => {
  const dataPath = join(app.getPath("userData"), "data.json");
  const store = new DataFileStore(dataPath);
  const service = createAppDataService(store, {
    newId: randomUUID,
    today: localToday,
  });

  registerIpcHandlers(service);
  createMainWindow();
});

app.on("window-all-closed", () => {
  app.quit();
});
