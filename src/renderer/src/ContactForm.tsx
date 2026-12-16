import { useState, type FormEvent } from "react";
import { parseTagListInput } from "../../core/contactFilter";
import { formatBrazilianPhone } from "../../core/phone";
import type { AppSnapshot, Contact } from "../../shared/contracts";

interface ContactFormProps {
  contact: Contact | null;
  onSaved: (snapshot: AppSnapshot) => void;
  onCancel: () => void;
}

export function ContactForm({ contact, onSaved, onCancel }: ContactFormProps) {
  const [name, setName] = useState(contact?.name ?? "");
  const [phone, setPhone] = useState(
    contact ? formatBrazilianPhone(contact.phoneE164) : "",
  );
  const [tagsRaw, setTagsRaw] = useState(contact ? contact.tags.join(", ") : "");
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isEditing = contact !== null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setErrorMessage(null);

    const payload = {
      name,
      phone,
      tags: parseTagListInput(tagsRaw),
    };

    try {
      const result = isEditing
        ? await window.api.updateContact(contact.id, payload)
        : await window.api.addContact(payload);

      if (result.ok) {
        onSaved(result.value);
      } else {
        setErrorMessage(result.error.message);
      }
    } catch {
      setErrorMessage("Não foi possível salvar o contato.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="panel-card form-card" onSubmit={handleSubmit} noValidate>
      <h2 className="form-title">
        {isEditing ? "Editar contato" : "Novo contato"}
      </h2>

      <div className="field">
        <label htmlFor="contact-name">Nome</label>
        <input
          id="contact-name"
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          disabled={saving}
        />
      </div>

      <div className="field">
        <label htmlFor="contact-phone">Telefone</label>
        <input
          id="contact-phone"
          type="tel"
          placeholder="(11) 98765-4321"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          disabled={saving}
        />
      </div>

      <div className="field">
        <label htmlFor="contact-tags">Etiquetas (separadas por vírgula)</label>
        <input
          id="contact-tags"
          type="text"
          placeholder="retorno, consulta"
          value={tagsRaw}
          onChange={(event) => setTagsRaw(event.target.value)}
          disabled={saving}
        />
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
