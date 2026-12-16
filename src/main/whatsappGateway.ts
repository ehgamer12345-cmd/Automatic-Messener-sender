import { rmSync } from "node:fs";
import {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeWASocket,
  useMultiFileAuthState,
  type ConnectionState,
  type SocketConfig,
  type WASocket,
} from "@whiskeysockets/baileys";
import QRCode from "qrcode";
import { WhatsAppNotConnectedError } from "../core/errors";
import type { WhatsAppState } from "../shared/contracts";

export interface WhatsAppCheckResult {
  exists: boolean;
  jid: string | null;
}

export interface WhatsAppGateway {
  getState(): WhatsAppState;
  connect(): Promise<WhatsAppState>;
  disconnect(): Promise<WhatsAppState>;
  checkNumber(phoneE164: string): Promise<WhatsAppCheckResult>;
  sendText(jid: string, text: string): Promise<void>;
  onStateChange(listener: (state: WhatsAppState) => void): () => void;
}

type SocketLogger = SocketConfig["logger"];

const SILENT_LOGGER: SocketLogger = {
  level: "silent",
  child: () => SILENT_LOGGER,
  trace: () => {},
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
};

function makeState(
  status: WhatsAppState["status"],
  extra: Partial<Omit<WhatsAppState, "status">> = {},
): WhatsAppState {
  return {
    status,
    qrDataUrl: extra.qrDataUrl ?? null,
    phoneNumber: extra.phoneNumber ?? null,
    errorMessage: extra.errorMessage ?? null,
  };
}

function extractPhoneNumberFromJid(userId: string | undefined): string | null {
  if (!userId) {
    return null;
  }
  const raw = userId.split("@")[0]?.split(":")[0] ?? "";
  const digits = raw.replace(/\D/g, "");
  return digits.length > 0 ? digits : null;
}

function readDisconnectStatusCode(
  lastDisconnect: ConnectionState["lastDisconnect"],
): number | undefined {
  return (
    lastDisconnect?.error as { output?: { statusCode?: number } } | undefined
  )?.output?.statusCode;
}

/**
 * Creates a WhatsApp gateway backed by Baileys storing session files exclusively in `sessionDir`.
 */
export function createBaileysWhatsAppGateway(sessionDir: string): WhatsAppGateway {
  let state: WhatsAppState = makeState("disconnected");
  let activeSock: WASocket | null = null;
  let connectPromise: Promise<WhatsAppState> | null = null;
  let connectionSeq = 0;
  let latestQrToken = 0;
  const listeners = new Set<(next: WhatsAppState) => void>();

  function setState(next: WhatsAppState): void {
    state = next;
    const snapshot = { ...state };
    for (const listener of [...listeners]) {
      listener(snapshot);
    }
  }

  function requireConnectedSocket(): WASocket {
    if (!activeSock || state.status !== "connected") {
      throw new WhatsAppNotConnectedError();
    }
    return activeSock;
  }

  async function renderQr(qr: string, seq: number, sock: WASocket): Promise<void> {
    const token = ++latestQrToken;
    try {
      const qrDataUrl = await QRCode.toDataURL(qr);
      if (
        sock !== activeSock ||
        seq !== connectionSeq ||
        token !== latestQrToken ||
        state.status === "connected"
      ) {
        return;
      }
      setState(makeState("qr", { qrDataUrl }));
    } catch {
      if (sock === activeSock && seq === connectionSeq) {
        setState(
          makeState("disconnected", {
            errorMessage: "Não foi possível gerar o QR Code de conexão.",
          }),
        );
      }
    }
  }

  function handleClose(
    sock: WASocket,
    seq: number,
    lastDisconnect: ConnectionState["lastDisconnect"],
  ): void {
    if (sock !== activeSock || seq !== connectionSeq) {
      return;
    }

    latestQrToken++;
    activeSock = null;
    const statusCode = readDisconnectStatusCode(lastDisconnect);

    if (statusCode === DisconnectReason.restartRequired) {
      void sock.end(undefined).catch(() => {});
      void startConnection();
      return;
    }

    if (statusCode === DisconnectReason.loggedOut) {
      rmSync(sessionDir, { recursive: true, force: true });
      setState(
        makeState("disconnected", {
          errorMessage:
            "Sessão do WhatsApp encerrada. Conecte novamente via QR Code.",
        }),
      );
      return;
    }

    setState(
      makeState("disconnected", {
        errorMessage: "Conexão com o WhatsApp encerrada.",
      }),
    );
  }

  async function startConnection(): Promise<WhatsAppState> {
    const seq = ++connectionSeq;
    latestQrToken++;
    setState(makeState("connecting"));

    try {
      const [{ state: authState, saveCreds }, { version }] = await Promise.all([
        useMultiFileAuthState(sessionDir),
        fetchLatestBaileysVersion(),
      ]);

      if (seq !== connectionSeq) {
        return { ...state };
      }

      const sock = makeWASocket({
        version,
        auth: authState,
        logger: SILENT_LOGGER,
        browser: Browsers.windows("Chrome"),
        syncFullHistory: false,
      });

      activeSock = sock;

      sock.ev.on("creds.update", () => {
        void saveCreds().catch(() => {});
      });

      sock.ev.on("connection.update", (update) => {
        if (sock !== activeSock || seq !== connectionSeq) {
          return;
        }
        if (update.qr) {
          void renderQr(update.qr, seq, sock);
        }
        if (update.connection === "open") {
          latestQrToken++;
          setState(
            makeState("connected", {
              phoneNumber: extractPhoneNumberFromJid(sock.user?.id),
            }),
          );
          return;
        }
        if (update.connection === "close") {
          handleClose(sock, seq, update.lastDisconnect);
        }
      });

      return { ...state };
    } catch (error) {
      if (seq === connectionSeq) {
        activeSock = null;
        setState(
          makeState("disconnected", {
            errorMessage:
              error instanceof Error
                ? error.message
                : "Não foi possível iniciar a conexão com o WhatsApp.",
          }),
        );
      }
      return { ...state };
    }
  }

  return {
    getState: () => ({ ...state }),

    async connect(): Promise<WhatsAppState> {
      if (state.status === "connected" || activeSock !== null) {
        return { ...state };
      }
      if (connectPromise) {
        return connectPromise;
      }
      connectPromise = startConnection().finally(() => {
        connectPromise = null;
      });
      return connectPromise;
    },

    async disconnect(): Promise<WhatsAppState> {
      connectionSeq++;
      latestQrToken++;
      const sock = activeSock;
      activeSock = null;

      if (sock) {
        try {
          await sock.logout();
        } catch {
          // Ignore logout failures when socket is unauthenticated or already closing.
        }
        try {
          await sock.end(undefined);
        } catch {
          // Ignore close failures during intentional disconnect.
        }
      }

      rmSync(sessionDir, { recursive: true, force: true });
      setState(makeState("disconnected"));
      return { ...state };
    },

    async checkNumber(phoneE164: string): Promise<WhatsAppCheckResult> {
      const results = await requireConnectedSocket().onWhatsApp(phoneE164);
      const first = results?.[0];
      return { exists: Boolean(first?.exists), jid: first?.jid ?? null };
    },

    async sendText(jid: string, text: string): Promise<void> {
      await requireConnectedSocket().sendMessage(jid, { text });
    },

    onStateChange(listener: (next: WhatsAppState) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
