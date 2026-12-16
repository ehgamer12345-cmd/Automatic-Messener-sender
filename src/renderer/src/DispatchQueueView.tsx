import { useState } from "react";
import { formatBrazilianPhone } from "../../core/phone";
import type {
  QueueFailureReason,
  QueueItemStatus,
  QueueRunStatus,
  QueueState,
  WhatsAppConnectionStatus,
} from "../../shared/contracts";

interface DispatchQueueViewProps {
  queueState: QueueState;
  whatsappStatus: WhatsAppConnectionStatus;
  onQueueStateChange: (next: QueueState) => void;
  onStartNewDispatch: () => void;
}

const RUN_STATUS_LABELS: Record<QueueRunStatus, string> = {
  idle: "Aguardando",
  running: "Em andamento",
  paused: "Pausado",
  completed: "Concluído",
  canceled: "Cancelado",
};

const ITEM_STATUS_LABELS: Record<QueueItemStatus, string> = {
  pending: "Pendente",
  sending: "Enviando",
  sent: "Enviado",
  failed: "Falhou",
};

const FAILURE_REASON_FALLBACKS: Record<QueueFailureReason, string> = {
  invalid_number: "Número de telefone inválido.",
  not_on_whatsapp: "Este número não possui WhatsApp.",
  send_error: "Falha ao enviar a mensagem.",
  canceled: "Disparo cancelado pelo usuário.",
};

export function DispatchQueueView({
  queueState,
  whatsappStatus,
  onQueueStateChange,
  onStartNewDispatch,
}: DispatchQueueViewProps) {
  const [busyAction, setBusyAction] = useState<"pause" | "resume" | "cancel" | null>(
    null,
  );
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const isBusy = busyAction !== null;
  const isActive =
    queueState.status === "running" || queueState.status === "paused";
  const isFinished =
    queueState.status === "completed" || queueState.status === "canceled";

  const pendingCount = queueState.items.filter(
    (item) => item.status === "pending",
  ).length;
  const sentCount = queueState.items.filter(
    (item) => item.status === "sent",
  ).length;
  const failedCount = queueState.items.filter(
    (item) => item.status === "failed",
  ).length;

  async function runQueueAction(
    action: "pause" | "resume" | "cancel",
    call: () => ReturnType<typeof window.api.pauseQueue>,
    fallbackError: string,
  ) {
    setBusyAction(action);
    setActionError(null);

    try {
      const result = await call();
      if (result.ok) {
        if (action === "cancel") {
          setConfirmingCancel(false);
        }
        onQueueStateChange(result.value);
      } else {
        setActionError(result.error.message);
      }
    } catch {
      setActionError(fallbackError);
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <div className="dispatch-stack">
      <div className="panel-card form-card">
        <div className="dispatch-monitor-header">
          <div className="dispatch-monitor-status">
            <span className={`status-pill queue-status-${queueState.status}`}>
              {RUN_STATUS_LABELS[queueState.status]}
            </span>
            <span className="daily-counter-text">
              Enviados hoje: {queueState.dailySentCount} / {queueState.dailyLimit}
            </span>
          </div>

          <div className="summary-pills">
            <span className="summary-pill">Pendentes: {pendingCount}</span>
            <span className="summary-pill summary-pill-sent">
              Enviados: {sentCount}
            </span>
            <span className="summary-pill summary-pill-failed">
              Falhas: {failedCount}
            </span>
          </div>
        </div>

        {queueState.pauseReason && (
          <p className="feedback warning" role="alert">
            {queueState.pauseReason}
          </p>
        )}

        {queueState.waitingNextSendS !== null && (
          <p className="feedback info" role="status">
            Aguardando {queueState.waitingNextSendS} s para o próximo envio…
          </p>
        )}

        {actionError && (
          <p className="feedback error" role="alert">
            {actionError}
          </p>
        )}

        <div className="actions">
          {queueState.status === "running" && (
            <button
              type="button"
              className="secondary-button"
              disabled={isBusy}
              onClick={() =>
                void runQueueAction(
                  "pause",
                  () => window.api.pauseQueue(),
                  "Não foi possível pausar o disparo.",
                )
              }
            >
              Pausar
            </button>
          )}

          {queueState.status === "paused" && (
            <button
              type="button"
              className="primary-button"
              disabled={isBusy || whatsappStatus !== "connected"}
              onClick={() =>
                void runQueueAction(
                  "resume",
                  () => window.api.resumeQueue(),
                  "Não foi possível retomar o disparo.",
                )
              }
            >
              Retomar
            </button>
          )}

          {isActive &&
            (confirmingCancel ? (
              <>
                <button
                  type="button"
                  className="danger-button"
                  disabled={isBusy}
                  onClick={() =>
                    void runQueueAction(
                      "cancel",
                      () => window.api.cancelQueue(),
                      "Não foi possível cancelar o disparo.",
                    )
                  }
                >
                  Confirmar cancelamento
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  disabled={isBusy}
                  onClick={() => setConfirmingCancel(false)}
                >
                  Voltar
                </button>
              </>
            ) : (
              <button
                type="button"
                className="danger-outline-button"
                disabled={isBusy}
                onClick={() => {
                  setActionError(null);
                  setConfirmingCancel(true);
                }}
              >
                Cancelar
              </button>
            ))}

          {isFinished && (
            <button
              type="button"
              className="primary-button"
              onClick={onStartNewDispatch}
            >
              Novo disparo
            </button>
          )}
        </div>
      </div>

      <ul className="item-list">
        {queueState.items.map((item) => {
          const messageLabel =
            item.messageTitle ??
            (item.mode === "random" ? "Sorteio aleatório" : "Específica");
          const failureText =
            item.status === "failed"
              ? (item.errorMessage ??
                (item.failureReason
                  ? FAILURE_REASON_FALLBACKS[item.failureReason]
                  : "Falha no envio."))
              : null;

          return (
            <li key={item.contactId} className="panel-card list-card">
              <div className="list-card-main">
                <div className="list-card-title">{item.contactName}</div>
                <div className="list-card-subtitle">
                  {formatBrazilianPhone(item.phoneE164)} · {messageLabel}
                </div>
                {failureText && (
                  <div className="queue-item-error">{failureText}</div>
                )}
              </div>

              <div className="list-card-actions">
                <span className={`status-pill item-status-${item.status}`}>
                  {ITEM_STATUS_LABELS[item.status]}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
