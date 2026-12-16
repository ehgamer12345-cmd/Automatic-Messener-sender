import { useState, type FormEvent } from "react";
import type { AppSnapshot, Settings } from "../../shared/contracts";

interface SettingsPageProps {
  settings: Settings;
  onUpdated: (snapshot: AppSnapshot) => void;
}

type FeedbackState =
  | { kind: "idle" }
  | { kind: "success"; text: string }
  | { kind: "error"; text: string };

export function SettingsPage({ settings, onUpdated }: SettingsPageProps) {
  const [delayMinS, setDelayMinS] = useState(String(settings.delayMinS));
  const [delayMaxS, setDelayMaxS] = useState(String(settings.delayMaxS));
  const [dailyLimit, setDailyLimit] = useState(String(settings.dailyLimit));
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState>({ kind: "idle" });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFeedback({ kind: "idle" });

    try {
      const result = await window.api.updateSettings({
        delayMinS: Number(delayMinS),
        delayMaxS: Number(delayMaxS),
        dailyLimit: Number(dailyLimit),
      });

      if (result.ok) {
        setDelayMinS(String(result.value.settings.delayMinS));
        setDelayMaxS(String(result.value.settings.delayMaxS));
        setDailyLimit(String(result.value.settings.dailyLimit));
        onUpdated(result.value);
        setFeedback({ kind: "success", text: "Configurações salvas." });
      } else {
        setFeedback({ kind: "error", text: result.error.message });
      }
    } catch {
      setFeedback({
        kind: "error",
        text: "Não foi possível salvar as configurações.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="page">
      <header className="page-header">
        <h1>Configurações</h1>
      </header>

      <form className="settings-form" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor="delay-min-s">
            Intervalo mínimo entre envios (segundos)
          </label>
          <input
            id="delay-min-s"
            type="number"
            value={delayMinS}
            onChange={(event) => setDelayMinS(event.target.value)}
            disabled={saving}
          />
        </div>

        <div className="field">
          <label htmlFor="delay-max-s">
            Intervalo máximo entre envios (segundos)
          </label>
          <input
            id="delay-max-s"
            type="number"
            value={delayMaxS}
            onChange={(event) => setDelayMaxS(event.target.value)}
            disabled={saving}
          />
        </div>

        <div className="field">
          <label htmlFor="daily-limit">Limite diário de envios</label>
          <input
            id="daily-limit"
            type="number"
            value={dailyLimit}
            onChange={(event) => setDailyLimit(event.target.value)}
            disabled={saving}
          />
        </div>

        <div className="actions">
          <button type="submit" className="primary-button" disabled={saving}>
            Salvar
          </button>
        </div>

        {feedback.kind === "success" && (
          <p className="feedback success" role="status">
            {feedback.text}
          </p>
        )}
        {feedback.kind === "error" && (
          <p className="feedback error" role="alert">
            {feedback.text}
          </p>
        )}
      </form>
    </section>
  );
}
