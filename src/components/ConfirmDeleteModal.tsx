import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';

export interface DeleteConfirmPayload {
  title: string;
  itemName: string;
  description?: string;
  onConfirm: () => Promise<void> | void;
}

export function ConfirmDeleteModal({
  request,
  onClose,
}: {
  request: DeleteConfirmPayload | null;
  onClose: () => void;
}) {
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!request) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !confirming) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [request, confirming, onClose]);

  if (!request) return null;

  const handleConfirm = async () => {
    if (confirming) return;
    setConfirming(true);
    try {
      await request.onConfirm();
      onClose();
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-slate-900/25 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-delete-title"
      onClick={() => {
        if (!confirming) onClose();
      }}
    >
      <div
        className="glass-shell w-full max-w-xs rounded-[24px] p-5 space-y-4 shadow-xl text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="space-y-1">
          <h3 id="confirm-delete-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {request.title}
          </h3>
          {request.itemName && (
            <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">"{request.itemName}"</p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={confirming}
            onClick={onClose}
            className="glass-input py-2 px-3 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer transition-colors"
          >
            Tidak
          </button>
          <button
            type="button"
            disabled={confirming}
            onClick={() => void handleConfirm()}
            className="py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            {confirming ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Hapus...</span>
              </>
            ) : (
              <span>Ya, Hapus</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
