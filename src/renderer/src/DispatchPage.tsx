import { useState } from "react";
import { collectUniqueTags, filterContacts } from "../../core/contactFilter";
import { formatBrazilianPhone } from "../../core/phone";
import type {
  Contact, Message, QueueItemInput, QueueItemMode, QueueState,
  Settings, WhatsAppConnectionStatus, WhatsAppState,
} from "../../shared/contracts";
import { DispatchQueueView } from "./DispatchQueueView";

interface DispatchPageProps {
  contacts: Contact[];
  messages: Message[];
  settings: Settings;
  whatsappState: WhatsAppState;
  queueState: QueueState;
  onQueueStateChange: (next: QueueState) => void;
}

interface SelectedEntry {
  contactId: string;
  mode: QueueItemMode;
  messageId: string;
}

const WHATSAPP_LABELS: Record<WhatsAppConnectionStatus, string> = {
  disconnected: "Desconectado", connecting: "Conectando…", qr: "Aguardando QR Code", connected: "Conectado",
};

export function DispatchPage({
  contacts,
  messages,
  settings,
  whatsappState,
  queueState,
  onQueueStateChange,
}: DispatchPageProps) {
  const [composingNew, setComposingNew] = useState(false);
  const [excludedPoolIds, setExcludedPoolIds] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [selectedEntries, setSelectedEntries] = useState<SelectedEntry[]>([]);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  const showQueueMonitor =
    queueState.status === "running" ||
    queueState.status === "paused" ||
    (!composingNew && (queueState.status === "completed" || queueState.status === "canceled"));

  const availableTags = collectUniqueTags(contacts);
  const activeTag =
    selectedTag !== null && availableTags.some((t) => t.toLowerCase() === selectedTag.toLowerCase())
      ? selectedTag
      : null;
  const filteredContacts = filterContacts(contacts, query, activeTag);

  const contactsById = new Map(contacts.map((c) => [c.id, c]));
  const messageIdsSet = new Set(messages.map((m) => m.id));
  const excludedPoolSet = new Set(excludedPoolIds);
  const activePoolIds = messages.map((m) => m.id).filter((id) => !excludedPoolSet.has(id));
  const activePoolSet = new Set(activePoolIds);
  const defaultMessageId = messages[0]?.id ?? "";

  const resolvedSelected = selectedEntries
    .map((entry) => {
      const contact = contactsById.get(entry.contactId);
      if (!contact) return null;
      const effectiveMessageId = messageIdsSet.has(entry.messageId) ? entry.messageId : defaultMessageId;
      return { ...entry, contact, effectiveMessageId };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  const selectedIdSet = new Set(resolvedSelected.map((e) => e.contactId));

  function togglePoolMessage(messageId: string) {
    setExcludedPoolIds((prev) =>
      prev.includes(messageId) ? prev.filter((id) => id !== messageId) : [...prev, messageId],
    );
  }

  function toggleContact(contactId: string) {
    setSelectedEntries((prev) =>
      prev.some((e) => e.contactId === contactId)
        ? prev.filter((e) => e.contactId !== contactId)
        : [...prev, { contactId, mode: "random", messageId: defaultMessageId }],
    );
  }

  function handleSelectVisible() {
    setSelectedEntries((prev) => {
      const existing = new Set(prev.map((e) => e.contactId));
      const added: SelectedEntry[] = filteredContacts
        .filter((c) => !existing.has(c.id))
        .map((c) => ({ contactId: c.id, mode: "random", messageId: defaultMessageId }));
      return [...prev, ...added];
    });
  }

  function updateEntry(contactId: string, patch: Partial<Omit<SelectedEntry, "contactId">>) {
    setSelectedEntries((prev) =>
      prev.map((e) => (e.contactId === contactId ? { ...e, ...patch } : e)),
    );
  }

  async function handleStartQueue() {
    setStarting(true);
    setStartError(null);
    const items: QueueItemInput[] = resolvedSelected.map((entry) =>
      entry.mode === "specific"
        ? { contactId: entry.contactId, mode: "specific", messageId: entry.effectiveMessageId }
        : { contactId: entry.contactId, mode: "random" },
    );

    try {
      const result = await window.api.startQueue({ items, randomPoolMessageIds: activePoolIds });
      if (result.ok) {
        setComposingNew(false);
        onQueueStateChange(result.value);
      } else {
        setStartError(result.error.message);
      }
    } catch {
      setStartError("Não foi possível iniciar o disparo.");
    } finally {
      setStarting(false);
    }
  }

  return (
    <section className="page page-wide">
      <header className="page-header page-header-row">
        <h1>Disparo</h1>
        <div className="dispatch-topbar-meta">
          <span className="meta-chip">Enviados hoje: {queueState.dailySentCount} / {queueState.dailyLimit}</span>
          <span className="meta-chip">Intervalo: {settings.delayMinS}–{settings.delayMaxS} s</span>
          <span className={`status-pill status-${whatsappState.status}`}>
            <span className={`status-dot dot-${whatsappState.status}`} />
            {WHATSAPP_LABELS[whatsappState.status]}
          </span>
        </div>
      </header>

      {!showQueueMonitor && whatsappState.status !== "connected" && (
        <p className="feedback warning" role="status">
          Conecte o WhatsApp na aba Conexão antes de iniciar o disparo.
        </p>
      )}

      {showQueueMonitor ? (
        <DispatchQueueView
          queueState={queueState}
          whatsappStatus={whatsappState.status}
          onQueueStateChange={onQueueStateChange}
          onStartNewDispatch={() => { setStartError(null); setComposingNew(true); }}
        />
      ) : (
        <div className="dispatch-stack">
          <div className="panel-card form-card">
            <div className="section-header-row">
              <h2 className="form-title">Mensagens para sorteio aleatório</h2>
              {messages.length > 0 && (
                <div className="inline-button-group">
                  <button type="button" className="secondary-button compact-button" onClick={() => setExcludedPoolIds([])}>
                    Marcar todas
                  </button>
                  <button type="button" className="secondary-button compact-button" onClick={() => setExcludedPoolIds(messages.map((m) => m.id))}>
                    Desmarcar todas
                  </button>
                </div>
              )}
            </div>
            {messages.length === 0 ? (
              <p className="field-hint">Nenhuma mensagem cadastrada. Cadastre mensagens na aba Mensagens.</p>
            ) : (
              <div className="checkbox-grid">
                {messages.map((msg) => (
                  <label key={msg.id} className="checkbox-row">
                    <input type="checkbox" checked={activePoolSet.has(msg.id)} onChange={() => togglePoolMessage(msg.id)} />
                    <span>{msg.title}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="dispatch-columns">
            <div className="panel-card form-card">
              <div className="section-header-row">
                <h2 className="form-title">Contatos para o disparo</h2>
                <div className="inline-button-group">
                  <button type="button" className="secondary-button compact-button" disabled={filteredContacts.length === 0} onClick={handleSelectVisible}>
                    Selecionar visíveis
                  </button>
                  <button type="button" className="secondary-button compact-button" disabled={resolvedSelected.length === 0} onClick={() => setSelectedEntries([])}>
                    Limpar seleção
                  </button>
                </div>
              </div>
              <div className="toolbar">
                <div className="field toolbar-search">
                  <label className="sr-only" htmlFor="dispatch-contact-search">Buscar por nome ou telefone</label>
                  <input id="dispatch-contact-search" type="search" placeholder="Buscar por nome ou telefone…" value={query} onChange={(e) => setQuery(e.target.value)} />
                </div>
                <div className="field toolbar-filter">
                  <label className="sr-only" htmlFor="dispatch-tag-filter">Filtrar por etiqueta</label>
                  <select id="dispatch-tag-filter" value={activeTag ?? ""} onChange={(e) => setSelectedTag(e.target.value || null)}>
                    <option value="">Todas as etiquetas</option>
                    {availableTags.map((tag) => <option key={tag} value={tag}>{tag}</option>)}
                  </select>
                </div>
              </div>
              {contacts.length === 0 ? (
                <p className="field-hint">Nenhum contato cadastrado ainda.</p>
              ) : filteredContacts.length === 0 ? (
                <p className="field-hint">Nenhum contato encontrado para o filtro atual.</p>
              ) : (
                <ul className="select-list">
                  {filteredContacts.map((contact) => (
                    <li key={contact.id}>
                      <label className="checkbox-row select-list-row">
                        <input type="checkbox" checked={selectedIdSet.has(contact.id)} onChange={() => toggleContact(contact.id)} />
                        <span className="select-list-info">
                          <span className="select-list-name">{contact.name}</span>
                          <span className="select-list-phone">{formatBrazilianPhone(contact.phoneE164)}</span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="panel-card form-card">
              <h2 className="form-title">Configuração dos selecionados ({resolvedSelected.length})</h2>
              {resolvedSelected.length === 0 ? (
                <p className="field-hint">Selecione contatos na lista ao lado para definir o modo de envio.</p>
              ) : (
                <ul className="selected-config-list">
                  {resolvedSelected.map((entry) => (
                    <li key={entry.contactId} className="selected-config-item">
                      <div className="selected-config-header">
                        <div>
                          <div className="select-list-name">{entry.contact.name}</div>
                          <div className="select-list-phone">{formatBrazilianPhone(entry.contact.phoneE164)}</div>
                        </div>
                        <button type="button" className="secondary-button compact-button" onClick={() => toggleContact(entry.contactId)}>
                          Remover
                        </button>
                      </div>
                      <div className="selected-config-controls">
                        <div className="field">
                          <label htmlFor={`mode-${entry.contactId}`}>Modo</label>
                          <select id={`mode-${entry.contactId}`} value={entry.mode} onChange={(e) => updateEntry(entry.contactId, { mode: e.target.value as QueueItemMode })}>
                            <option value="random">Aleatória</option>
                            <option value="specific">Específica</option>
                          </select>
                        </div>
                        {entry.mode === "specific" && (
                          <div className="field">
                            <label htmlFor={`msg-${entry.contactId}`}>Mensagem</label>
                            <select id={`msg-${entry.contactId}`} value={entry.effectiveMessageId} disabled={messages.length === 0} onChange={(e) => updateEntry(entry.contactId, { messageId: e.target.value })}>
                              {messages.length === 0
                                ? <option value="">Nenhuma mensagem cadastrada</option>
                                : messages.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
                            </select>
                          </div>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {startError && <p className="feedback error" role="alert">{startError}</p>}

          <div className="actions">
            <button type="button" className="primary-button" disabled={starting} onClick={() => void handleStartQueue()}>
              {starting ? "Iniciando…" : "Iniciar disparo"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
