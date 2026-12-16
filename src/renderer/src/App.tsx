import { useEffect, useState } from "react";
import type { AppSnapshot } from "../../shared/contracts";
import type { AppErrorCode } from "../../shared/ipc";
import { ContactsPage } from "./ContactsPage";
import { MessagesPage } from "./MessagesPage";
import { SettingsPage } from "./SettingsPage";

type PageId = "contacts" | "messages" | "settings";

type AppState =
  | { kind: "loading" }
  | { kind: "error"; code: AppErrorCode; message: string }
  | { kind: "ready"; snapshot: AppSnapshot };

export function App() {
  const [state, setState] = useState<AppState>({ kind: "loading" });
  const [activePage, setActivePage] = useState<PageId>("contacts");

  useEffect(() => {
    let cancelled = false;
    window.api
      .getSnapshot()
      .then((result) => {
        if (cancelled) {
          return;
        }
        if (result.ok) {
          setState({ kind: "ready", snapshot: result.value });
        } else {
          setState({
            kind: "error",
            code: result.error.code,
            message: result.error.message,
          });
        }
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

  const navItems: { id: PageId; label: string; count?: number }[] = [
    { id: "contacts", label: "Contatos", count: state.snapshot.contacts.length },
    { id: "messages", label: "Mensagens", count: state.snapshot.messages.length },
    { id: "settings", label: "Configurações" },
  ];

  const handleUpdated = (snapshot: AppSnapshot) =>
    setState({ kind: "ready", snapshot });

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
                    {item.count !== undefined && (
                      <span className="nav-badge">{item.count}</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      </aside>
      <main className="content">
        {activePage === "contacts" && (
          <ContactsPage
            contacts={state.snapshot.contacts}
            onUpdated={handleUpdated}
          />
        )}
        {activePage === "messages" && (
          <MessagesPage
            messages={state.snapshot.messages}
            contacts={state.snapshot.contacts}
            onUpdated={handleUpdated}
          />
        )}
        {activePage === "settings" && (
          <SettingsPage
            settings={state.snapshot.settings}
            onUpdated={handleUpdated}
          />
        )}
      </main>
    </div>
  );
}
