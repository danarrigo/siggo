"use client";

import { Check, Loader2, X } from "lucide-react";

export function StatusToast({
  syncing,
  unsynced,
  message,
  onUndo,
  onRetry,
  onDismiss,
}: {
  syncing: boolean;
  unsynced: boolean;
  message: string;
  onUndo?: () => void;
  onRetry: () => void;
  onDismiss: () => void;
}) {
  return (
    <div className={`status-toast ${unsynced ? "warning" : ""}`} role="status" aria-live="polite">
      {syncing ? <Loader2 size={14} className="spin" /> : <Check size={14} />}
      <span>{message}</span>
      {onUndo && <button onClick={onUndo}>Undo</button>}
      {unsynced && <button onClick={onRetry}>Retry save</button>}
      <button aria-label="Dismiss status" onClick={onDismiss}>
        <X size={14} />
      </button>
    </div>
  );
}
