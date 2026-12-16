import { useState, type FormEvent } from "react";
import { renderMessage } from "../../core/template";
import type { AppSnapshot, Contact, Message } from "../../shared/contracts";

interface MessagesPageProps {
  messages: Message[];
  contacts: Contact[];
  onUpdated: (snapshot: AppSnapshot) => void;
}

type FormMode =
  | { kind: "closed" }
  | { kind: "create" }
  | { kind: "edit"; message: Message };

interface MessageFormProps {
  message: Message | null;
  previewName: string;
  onSaved: (snapshot: AppSnapshot) => void;
  onCancel: () => void;
}

function MessageForm({
  message,
  previewName,
  onSaved,
  onCancel,
}: MessageFormProps) {
  const [title, setTitle] = useState(message?.title ?? "");
  const [body, setBody] = useState(message?.body ?? "");
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isEditing = message !== null;
  const previewText = renderMessage(body, previewName);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setErrorMessage(null);

    try {
      const result = isEditing
        ? await window.api.updateMessage(message.id, { title, body })
        : await window.api.addMessage({ title, body });

      if (result.ok) {
        onSaved(result.value);
      } else {
        setErrorMessage(result.error.message);
      }
    } catch {
      setErrorMessage("Não foi possível salvar a mensagem.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="panel-card form-card" onSubmit={handleSubmit} noValidate>
      <h2 className="form-title">
        {isEditing ? "Editar mensagem" : "Nova mensagem"}
      </h2>

      <div className="field">
        <label htmlFor="message-title">Título</label>
        <input
          id="message-title"
          type="text"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          disabled={saving}
        />
      </div>

      <div className="field">
        <label htmlFor="message-body">Texto da mensagem</label>
        <textarea
          id="message-body"
          rows={5}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          disabled={saving}
        />
        <p className="field-hint">
          Use <code>{"{nome}"}</code> para inserir automaticamente o nome do contato.
        </p>
      </div>

      <div className="preview-box">
        <div className="preview-header">
          <span className="preview-title">Prévia da mensagem</span>
          <span className="preview-subject">Prévia com: {previewName}</span>
        </div>
        {body.length > 0 ? (
          <div className="preview-body">{previewText}</div>
        ) : (
          <div className="preview-placeholder">
            Digite o texto da mensagem para visualizar a prévia.
          </div>
        )}
      </div>

      {errorMessage && (
        <p className="feedback error" role="alert">
          {errorMessage}
        </p>
      )}

      <div className="actions">
        <button type="submit" className="primary-button" disabled={saving}>
          Salvar
        </button>
        <button
          type="button"
          className="secondary-button"
          onClick={onCancel}
          disabled={saving}
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}

export function MessagesPage({
  messages,
  contacts,
  onUpdated,
}: MessagesPageProps) {
  const [formMode, setFormMode] = useState<FormMode>({ kind: "closed" });
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);

  const previewName = contacts[0]?.name ?? "Maria Silva";

  function handleSaved(snapshot: AppSnapshot) {
    setFormMode({ kind: "closed" });
    setPageError(null);
    onUpdated(snapshot);
  }

  async function handleConfirmDelete(id: string) {
    setDeletingId(id);
    setPageError(null);

    try {
      const result = await window.api.removeMessage(id);
      if (result.ok) {
        setConfirmDeleteId(null);
        if (formMode.kind === "edit" && formMode.message.id === id) {
          setFormMode({ kind: "closed" });
        }
        onUpdated(result.value);
      } else {
        setPageError(result.error.message);
      }
    } catch {
      setPageError("Não foi possível excluir a mensagem.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <section className="page page-wide">
      <header className="page-header page-header-row">
        <h1>Mensagens</h1>
        <button
          type="button"
          className="primary-button"
          onClick={() => {
            setConfirmDeleteId(null);
            setPageError(null);
            setFormMode({ kind: "create" });
          }}
        >
          Nova mensagem
        </button>
      </header>

      {formMode.kind !== "closed" && (
        <MessageForm
          key={formMode.kind === "edit" ? formMode.message.id : "new"}
          message={formMode.kind === "edit" ? formMode.message : null}
          previewName={previewName}
          onSaved={handleSaved}
          onCancel={() => setFormMode({ kind: "closed" })}
        />
      )}

      {pageError && (
        <p className="feedback error" role="alert">
          {pageError}
        </p>
      )}

      {messages.length === 0 ? (
        <div className="empty-state">Nenhuma mensagem cadastrada ainda.</div>
      ) : (
        <ul className="item-list">
          {messages.map((message) => {
            const isConfirming = confirmDeleteId === message.id;
            const isDeleting = deletingId === message.id;

            return (
              <li key={message.id} className="panel-card list-card">
                <div className="list-card-main">
                  <div className="list-card-title">{message.title}</div>
                  <div className="message-body-text">{message.body}</div>
                </div>

                <div className="list-card-actions">
                  {isConfirming ? (
                    <>
                      <button
                        type="button"
                        className="danger-button"
                        disabled={isDeleting}
                        onClick={() => handleConfirmDelete(message.id)}
                      >
                        Confirmar exclusão
                      </button>
                      <button
                        type="button"
                        className="secondary-button"
                        disabled={isDeleting}
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        Cancelar
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          setPageError(null);
                          setFormMode({ kind: "edit", message });
                        }}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        className="danger-outline-button"
                        onClick={() => {
                          setPageError(null);
                          setConfirmDeleteId(message.id);
                        }}
                      >
                        Excluir
                      </button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
