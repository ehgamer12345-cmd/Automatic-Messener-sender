import { useState } from "react";
import { collectUniqueTags, filterContacts } from "../../core/contactFilter";
import { formatBrazilianPhone } from "../../core/phone";
import type {
  AppSnapshot,
  Contact,
  ContactImportPreview,
  ContactImportResult,
} from "../../shared/contracts";
import { ContactForm } from "./ContactForm";
import { ContactImportPanel } from "./ContactImportPanel";

interface ContactsPageProps {
  contacts: Contact[];
  onUpdated: (snapshot: AppSnapshot) => void;
}

type FormMode =
  | { kind: "closed" }
  | { kind: "create" }
  | { kind: "edit"; contact: Contact };

export function ContactsPage({ contacts, onUpdated }: ContactsPageProps) {
  const [query, setQuery] = useState("");
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [formMode, setFormMode] = useState<FormMode>({ kind: "closed" });
  const [importPreview, setImportPreview] =
    useState<ContactImportPreview | null>(null);
  const [pickingFile, setPickingFile] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [pageSuccess, setPageSuccess] = useState<string | null>(null);

  const availableTags = collectUniqueTags(contacts);
  const activeTag =
    selectedTag !== null &&
    availableTags.some((tag) => tag.toLowerCase() === selectedTag.toLowerCase())
      ? selectedTag
      : null;

  const filteredContacts = filterContacts(contacts, query, activeTag);

  function handleSaved(snapshot: AppSnapshot) {
    setFormMode({ kind: "closed" });
    setPageError(null);
    setPageSuccess(null);
    onUpdated(snapshot);
  }

  async function handlePickSpreadsheet() {
    setPickingFile(true);
    setConfirmDeleteId(null);
    setPageError(null);
    setPageSuccess(null);

    try {
      const result = await window.api.pickContactsSpreadsheet();
      if (result.ok) {
        if (result.value !== null) {
          setFormMode({ kind: "closed" });
          setImportPreview(result.value);
        }
      } else {
        setPageError(result.error.message);
      }
    } catch {
      setPageError("Não foi possível ler a planilha selecionada.");
    } finally {
      setPickingFile(false);
    }
  }

  function handleImported(result: ContactImportResult) {
    setImportPreview(null);
    setPageError(null);
    const skippedNote =
      result.skippedDuplicates > 0
        ? ` (${result.skippedDuplicates} duplicado(s) ignorado(s)).`
        : ".";
    setPageSuccess(
      `Importação concluída: ${result.addedCount} contato(s) adicionado(s)${skippedNote}`,
    );
    onUpdated(result.snapshot);
  }

  async function handleConfirmDelete(id: string) {
    setDeletingId(id);
    setPageError(null);

    try {
      const result = await window.api.removeContact(id);
      if (result.ok) {
        setConfirmDeleteId(null);
        if (formMode.kind === "edit" && formMode.contact.id === id) {
          setFormMode({ kind: "closed" });
        }
        onUpdated(result.value);
      } else {
        setPageError(result.error.message);
      }
    } catch {
      setPageError("Não foi possível excluir o contato.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <section className="page page-wide">
      <header className="page-header page-header-row">
        <h1>Contatos</h1>
        <div className="inline-button-group">
          <button
            type="button"
            className="secondary-button"
            disabled={pickingFile}
            onClick={handlePickSpreadsheet}
          >
            {pickingFile ? "Abrindo planilha…" : "Importar planilha"}
          </button>
          <button
            type="button"
            className="primary-button"
            onClick={() => {
              setConfirmDeleteId(null);
              setImportPreview(null);
              setPageError(null);
              setPageSuccess(null);
              setFormMode({ kind: "create" });
            }}
          >
            Novo contato
          </button>
        </div>
      </header>

      {importPreview !== null && (
        <ContactImportPanel
          preview={importPreview}
          onImported={handleImported}
          onCancel={() => setImportPreview(null)}
        />
      )}

      {formMode.kind !== "closed" && (
        <ContactForm
          key={formMode.kind === "edit" ? formMode.contact.id : "new"}
          contact={formMode.kind === "edit" ? formMode.contact : null}
          onSaved={handleSaved}
          onCancel={() => setFormMode({ kind: "closed" })}
        />
      )}

      <div className="toolbar">
        <div className="field toolbar-search">
          <label className="sr-only" htmlFor="contacts-search">
            Buscar por nome ou telefone
          </label>
          <input
            id="contacts-search"
            type="search"
            placeholder="Buscar por nome ou telefone…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>

        <div className="field toolbar-filter">
          <label className="sr-only" htmlFor="contacts-tag-filter">
            Filtrar por etiqueta
          </label>
          <select
            id="contacts-tag-filter"
            value={activeTag ?? ""}
            onChange={(event) =>
              setSelectedTag(event.target.value === "" ? null : event.target.value)
            }
          >
            <option value="">Todas as etiquetas</option>
            {availableTags.map((tag) => (
              <option key={tag} value={tag}>
                {tag}
              </option>
            ))}
          </select>
        </div>
      </div>

      {pageSuccess && (
        <p className="feedback success" role="status">
          {pageSuccess}
        </p>
      )}

      {pageError && (
        <p className="feedback error" role="alert">
          {pageError}
        </p>
      )}

      {contacts.length === 0 ? (
        <div className="empty-state">Nenhum contato cadastrado ainda.</div>
      ) : filteredContacts.length === 0 ? (
        <div className="empty-state">
          Nenhum contato encontrado para o filtro atual.
        </div>
      ) : (
        <ul className="item-list">
          {filteredContacts.map((contact) => {
            const isConfirming = confirmDeleteId === contact.id;
            const isDeleting = deletingId === contact.id;

            return (
              <li key={contact.id} className="panel-card list-card">
                <div className="list-card-main">
                  <div className="list-card-title">{contact.name}</div>
                  <div className="list-card-subtitle">
                    {formatBrazilianPhone(contact.phoneE164)}
                  </div>
                  {contact.tags.length > 0 && (
                    <div className="tag-list">
                      {contact.tags.map((tag) => (
                        <span key={tag} className="tag-chip">
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="list-card-actions">
                  {isConfirming ? (
                    <>
                      <button
                        type="button"
                        className="danger-button"
                        disabled={isDeleting}
                        onClick={() => handleConfirmDelete(contact.id)}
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
                          setImportPreview(null);
                          setPageError(null);
                          setPageSuccess(null);
                          setFormMode({ kind: "edit", contact });
                        }}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        className="danger-outline-button"
                        onClick={() => {
                          setPageError(null);
                          setConfirmDeleteId(contact.id);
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
