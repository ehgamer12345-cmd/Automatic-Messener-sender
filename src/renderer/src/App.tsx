import { useEffect, useState } from "react";
import type {
  AppSnapshot,
  QueueState,
  WhatsAppState,
} from "../../shared/contracts";
import type { AppErrorCode } from "../../shared/ipc";
import { ConnectionPage } from "./ConnectionPage";
import { ContactsPage } from "./ContactsPage";
import { DispatchPage } from "./DispatchPage";
import { MessagesPage } from "./MessagesPage";
import { SettingsPage } from "./SettingsPage";

type PageId = "connection" | "contacts" | "messages" | "dispatch" | "settings";

type AppState =
  | { kind: "loading" }
  | { kind: "error"; code: AppErrorCode; message: string }
  | {
      kind: "ready";
      snapshot: AppSnapshot;
      whatsapp: WhatsAppState;
      queue: QueueState;
    };

export function App() {
  const [state, setState] = useState<AppState>({ kind: "loading" });
  const [activePage, setActivePage] = useState<PageId>("contacts");

  useEffect(() => {
    let cancelled = false;

    const unsubscribeWhatsApp = window.api.onWhatsAppStateChanged((whatsapp) => {
      if (cancelled) return;
      setState((prev) => (prev.kind === "ready" ? { ...prev, whatsapp } : prev));
    });

    const unsubscribeQueue = window.api.onQueueStateChanged((queue) => {
      if (cancelled) return;
      setState((prev) => (prev.kind === "ready" ? { ...prev, queue } : prev));
    });

    Promise.all([
      window.api.getSnapshot(),
      window.api.getWhatsAppState(),
      window.api.getQueueState(),
    ])
      .then(([snapshotResult, whatsappResult, queueResult]) => {
        if (cancelled) return;
        if (!snapshotResult.ok) {
          setState({
            kind: "error",
            code: snapshotResult.error.code,
            message: snapshotResult.error.message,
          });
          return;
        }
        if (!whatsappResult.ok) {
          setState({
            kind: "error",
            code: whatsappResult.error.code,
            message: whatsappResult.error.message,
          });
          return;
        }
        if (!queueResult.ok) {
          setState({
            kind: "error",
            code: queueResult.error.code,
            message: queueResult.error.message,
          });
          return;
        }
        setState({
          kind: "ready",
          snapshot: snapshotResult.value,
          whatsapp: whatsappResult.value,
          queue: queueResult.value,
        });
      })
      .catch(() => {
        if (!cancelled) {
          setState({
            kind: "error",
            code: "unexpected",
            message: "Não foi possível carregar os dados.",
          });
        }
      });

    return () => {
      cancelled = true;
      unsubscribeWhatsApp();
      unsubscribeQueue();
    };
  }, []);

  if (state.kind === "loading") {
    return (
      <div className="status-screen">
        <p>Carregando…</p>
      </div>
    );
  }

  if (state.kind === "error") {
    const heading =
      state.code === "storage_corrupt" ||
      state.code === "storage_unsupported_version"
        ? "Não foi possível abrir seus dados"
        : "Erro ao iniciar o aplicativo";

    return (
      <div className="status-screen">
        <div className="error-card" role="alert">
          <h1>{heading}</h1>
          <p>{state.message}</p>
        </div>
      </div>
    );
  }

  const dispatchBadge =
    state.queue.status === "running"
      ? "Ativo"
      : state.queue.status === "paused"
        ? "Pausado"
        : undefined;

  const navItems: {
    id: PageId;
    label: string;
    count?: number;
    badgeText?: string;
    badgeTone?: "running" | "paused";
    statusDot?: WhatsAppState["status"];
  }[] = [
    { id: "connection", label: "Conexão", statusDot: state.whatsapp.status },
    { id: "contacts", label: "Contatos", count: state.snapshot.contacts.length },
    { id: "messages", label: "Mensagens", count: state.snapshot.messages.length },
    {
      id: "dispatch",
      label: "Disparo",
      badgeText: dispatchBadge,
      badgeTone:
        state.queue.status === "running" || state.queue.status === "paused"
          ? state.queue.status
          : undefined,
    },
    { id: "settings", label: "Configurações" },
  ];

  const handleUpdated = (snapshot: AppSnapshot) =>
    setState((prev) =>
      prev.kind === "ready"
        ? {
            ...prev,
            snapshot,
            queue:
              prev.queue.status === "idle"
                ? { ...prev.queue, dailyLimit: snapshot.settings.dailyLimit }
                : prev.queue,
          }
        : prev,
    );

  const handleWhatsAppStateChange = (whatsapp: WhatsAppState) =>
    setState((prev) => (prev.kind === "ready" ? { ...prev, whatsapp } : prev));

  const handleQueueStateChange = (queue: QueueState) =>
    setState((prev) => (prev.kind === "ready" ? { ...prev, queue } : prev));

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">Automatic Messenger Inviter</div>
        <nav aria-label="Menu principal">
          <ul className="nav-list">
            {navItems.map((item) => {
              const isActive = activePage === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className={`nav-item${isActive ? " active" : ""}`}
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => setActivePage(item.id)}
                  >
                    <span>{item.label}</span>
                    {item.statusDot !== undefined && (
                      <span
                        className={`status-dot dot-${item.statusDot}`}
                        aria-hidden="true"
                      />
                    )}
                    {item.count !== undefined && (
                      <span className="nav-badge">{item.count}</span>
                    )}
                    {item.badgeText !== undefined && (
                      <span
                        className={`nav-badge${
                          item.badgeTone ? ` nav-badge-${item.badgeTone}` : ""
                        }`}
                      >
                        {item.badgeText}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      </aside>
      <main className="content">
        <div
          className="tab-panel"
          hidden={activePage !== "connection"}
          aria-hidden={activePage !== "connection"}
        >
          <ConnectionPage
            whatsappState={state.whatsapp}
            onStateChange={handleWhatsAppStateChange}
          />
        </div>
        <div
          className="tab-panel"
          hidden={activePage !== "contacts"}
          aria-hidden={activePage !== "contacts"}
        >
          <ContactsPage
            contacts={state.snapshot.contacts}
            onUpdated={handleUpdated}
          />
        </div>
        <div
          className="tab-panel"
          hidden={activePage !== "messages"}
          aria-hidden={activePage !== "messages"}
        >
          <MessagesPage
            messages={state.snapshot.messages}
            contacts={state.snapshot.contacts}
            onUpdated={handleUpdated}
          />
        </div>
        <div
          className="tab-panel"
          hidden={activePage !== "dispatch"}
          aria-hidden={activePage !== "dispatch"}
        >
          <DispatchPage
            contacts={state.snapshot.contacts}
            messages={state.snapshot.messages}
            settings={state.snapshot.settings}
            whatsappState={state.whatsapp}
            queueState={state.queue}
            onQueueStateChange={handleQueueStateChange}
          />
        </div>
        <div
          className="tab-panel"
          hidden={activePage !== "settings"}
          aria-hidden={activePage !== "settings"}
        >
          <SettingsPage
            settings={state.snapshot.settings}
            onUpdated={handleUpdated}
          />
        </div>
      </main>
    </div>
  );
}
