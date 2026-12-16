import { useState } from "react";
import { formatBrazilianPhone } from "../../core/phone";
import type { WhatsAppConnectionStatus, WhatsAppState } from "../../shared/contracts";

interface ConnectionPageProps {
  whatsappState: WhatsAppState;
  onStateChange: (next: WhatsAppState) => void;
}

const STATUS_LABELS: Record<WhatsAppConnectionStatus, string> = {
  disconnected: "Desconectado",
  connecting: "Conectando…",
  qr: "Aguardando leitura do QR Code",
  connected: "Conectado",
};

function formatConnectedPhone(phoneNumber: string): string {
  try {
    return formatBrazilianPhone(phoneNumber);
  } catch {
    return `+${phoneNumber}`;
  }
}

export function ConnectionPage({
  whatsappState,
  onStateChange,
}: ConnectionPageProps) {
  const [busyAction, setBusyAction] = useState<"connect" | "disconnect" | null>(null);
  const [confirmingDisconnect, setConfirmingDisconnect] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const isBusy = busyAction !== null;
  const displayError = actionError ?? whatsappState.errorMessage;
  const formattedPhone =
    whatsappState.phoneNumber !== null
      ? formatConnectedPhone(whatsappState.phoneNumber)
      : null;

  async function handleConnect() {
    setBusyAction("connect");
    setConfirmingDisconnect(false);
    setActionError(null);

    try {
      const result = await window.api.connectWhatsApp();
      if (result.ok) {
        onStateChange(result.value);
      } else {
        setActionError(result.error.message);
      }
    } catch {
      setActionError("Não foi possível iniciar a conexão com o WhatsApp.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleConfirmDisconnect() {
    setBusyAction("disconnect");
    setActionError(null);

    try {
      const result = await window.api.disconnectWhatsApp();
      if (result.ok) {
        setConfirmingDisconnect(false);
        onStateChange(result.value);
      } else {
        setActionError(result.error.message);
      }
    } catch {
      setActionError("Não foi possível desconectar o WhatsApp.");
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <section className="page page-wide">
      <header className="page-header page-header-row">
        <h1>Conexão</h1>
      </header>

      <div className="panel-card form-card">
        <div className="connection-status-row">
          <div className="connection-status-info">
            <span className="field-label">Status atual</span>
            <div className="connection-status-badge-row">
              <span
                className={`status-pill status-${whatsappState.status}`}
                role="status"
              >
                <span className={`status-dot dot-${whatsappState.status}`} />
                {STATUS_LABELS[whatsappState.status]}
              </span>
            </div>
          </div>

          {formattedPhone && (
            <div className="connection-phone-info">
              <span className="field-label">Número conectado</span>
              <div className="connection-phone-value">{formattedPhone}</div>
            </div>
          )}
        </div>

        {whatsappState.status === "qr" && whatsappState.qrDataUrl && (
          <div className="qr-panel">
            <div className="qr-image-frame">
              <img
                className="qr-image"
                src={whatsappState.qrDataUrl}
                alt="QR Code para conectar o WhatsApp"
              />
            </div>
            <div className="qr-instructions">
              <h2>Como conectar seu WhatsApp</h2>
              <ol>
                <li>Abra o WhatsApp no seu celular.</li>
                <li>
                  Acesse <strong>Configurações</strong> ou{" "}
                  <strong>Mais opções</strong> e toque em{" "}
                  <strong>Dispositivos conectados</strong>.
                </li>
                <li>
                  Toque em <strong>Conectar dispositivo</strong> e aponte a câmera
                  para este QR Code.
                </li>
              </ol>
            </div>
          </div>
        )}

        {whatsappState.status === "connecting" && (
          <p className="field-hint">
            Preparando conexão com o WhatsApp. Aguarde alguns instantes…
          </p>
        )}

        {displayError && (
          <p className="feedback error" role="alert">
            {displayError}
          </p>
        )}

        {confirmingDisconnect && whatsappState.status !== "disconnected" ? (
          <div className="confirm-inline-box">
            <p className="confirm-inline-text">
              A sessão local será apagada e será preciso ler um novo QR Code.
            </p>
            <div className="actions">
              <button
                type="button"
                className="danger-button"
                disabled={isBusy}
                onClick={handleConfirmDisconnect}
              >
                {busyAction === "disconnect"
                  ? "Desconectando…"
                  : "Confirmar desconexão"}
              </button>
              <button
                type="button"
                className="secondary-button"
                disabled={isBusy}
                onClick={() => setConfirmingDisconnect(false)}
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : (
          <div className="actions">
            {whatsappState.status === "disconnected" ? (
              <button
                type="button"
                className="primary-button"
                disabled={isBusy}
                onClick={handleConnect}
              >
                {busyAction === "connect" ? "Conectando…" : "Conectar WhatsApp"}
              </button>
            ) : (
              <button
                type="button"
                className="danger-outline-button"
                disabled={isBusy}
                onClick={() => {
                  setActionError(null);
                  setConfirmingDisconnect(true);
                }}
              >
                Desconectar
              </button>
            )}
          </div>
        )}
      </div>

      <div className="notice-card">
        <strong>Aviso importante:</strong> este aplicativo utiliza uma conexão não
        oficial com o WhatsApp. Para reduzir o risco de bloqueio da sua conta, utilize
        intervalos conservadores entre envios e mantenha um limite diário moderado nas
        configurações.
      </div>
    </section>
  );
}
