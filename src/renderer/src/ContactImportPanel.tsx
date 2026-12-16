import { useState } from "react";
import { formatBrazilianPhone } from "../../core/phone";
import type {
  ContactImportPreview,
  ContactImportResult,
} from "../../shared/contracts";

interface ContactImportPanelProps {
  preview: ContactImportPreview;
  onImported: (result: ContactImportResult) => void;
  onCancel: () => void;
}

export function ContactImportPanel({
  preview,
  onImported,
  onCancel,
}: ContactImportPanelProps) {
  const [importing, setImporting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleConfirm() {
    if (preview.valid.length === 0) {
      return;
    }

    setImporting(true);
    setErrorMessage(null);

    try {
      const result = await window.api.confirmContactsImport(
        preview.valid.map((contact) => ({
          name: contact.name,
          phone: contact.phoneE164,
          tags: contact.tags,
        })),
      );

      if (result.ok) {
        onImported(result.value);
      } else {
        setErrorMessage(result.error.message);
      }
    } catch {
      setErrorMessage("Não foi possível concluir a importação dos contatos.");
    } finally {
      setImporting(false);
    }
  }

  return (
    <section className="panel-card form-card" aria-label="Prévia da importação">
      <h2 className="form-title">Prévia da importação: {preview.fileName}</h2>

      <div className="summary-pills">
        <span className="summary-pill summary-pill-sent">
          Prontos para importar: {preview.valid.length}
        </span>
        <span className="summary-pill summary-pill-warning">
          Duplicados ignorados: {preview.duplicates.length}
        </span>
        <span className="summary-pill summary-pill-failed">
          Inválidos: {preview.invalid.length}
        </span>
      </div>

      {preview.totalRows === 0 && (
        <p className="feedback info">
          Nenhuma linha de contato foi encontrada após o cabeçalho da planilha.
        </p>
      )}

      {preview.valid.length > 0 && (
        <div className="import-section">
          <h3 className="import-section-title">
            Contatos prontos ({preview.valid.length})
          </h3>
          <ul className="import-list">
            {preview.valid.map((contact) => (
              <li
                key={`${contact.rowNumber}-${contact.phoneE164}`}
                className="import-row"
              >
                <div className="import-row-main">
                  <strong>{contact.name}</strong>
                  <span className="import-row-meta">
                    Linha {contact.rowNumber} ·{" "}
                    {formatBrazilianPhone(contact.phoneE164)}
                    {contact.tags.length > 0
                      ? ` · ${contact.tags.join(", ")}`
                      : ""}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {preview.duplicates.length > 0 && (
        <div className="import-section">
          <h3 className="import-section-title">
            Duplicados ignorados ({preview.duplicates.length})
          </h3>
          <ul className="import-list">
            {preview.duplicates.map((row) => (
              <li
                key={`${row.rowNumber}-${row.phoneE164}`}
                className="import-row"
              >
                <div className="import-row-main">
                  <strong>{row.name}</strong>
                  <span className="import-row-meta">
                    Linha {row.rowNumber} ·{" "}
                    {formatBrazilianPhone(row.phoneE164)}
                  </span>
                  <span className="import-row-reason-warning">
                    {row.reason}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {preview.invalid.length > 0 && (
        <div className="import-section">
          <h3 className="import-section-title">
            Linhas inválidas ({preview.invalid.length})
          </h3>
          <ul className="import-list">
            {preview.invalid.map((row) => (
              <li
                key={`${row.rowNumber}-${row.name}-${row.phone}`}
                className="import-row"
              >
                <div className="import-row-main">
                  <strong>{row.name || "Sem nome"}</strong>
                  <span className="import-row-meta">
                    Linha {row.rowNumber} · {row.phone || "Sem telefone"}
                  </span>
                  <span className="queue-item-error">{row.reason}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {errorMessage && (
        <p className="feedback error" role="alert">
          {errorMessage}
        </p>
      )}

      <div className="actions">
        <button
          type="button"
          className="primary-button"
          disabled={preview.valid.length === 0 || importing}
          onClick={handleConfirm}
        >
          {importing
            ? "Importando…"
            : `Importar ${preview.valid.length} contato(s)`}
        </button>
        <button
          type="button"
          className="secondary-button"
          disabled={importing}
          onClick={onCancel}
        >
          Cancelar
        </button>
      </div>
    </section>
  );
}
