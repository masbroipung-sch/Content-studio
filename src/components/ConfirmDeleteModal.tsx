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
      className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-[#0E1619]/45"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-delete-title"
      onClick={() => {
        if (!confirming) onClose();
      }}
    >
      <div
        className="bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] w-full max-w-xs rounded-xl p-5 space-y-4 shadow-lg text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="space-y-1.5">
          <h3 id="confirm-delete-title" className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
            {request.title}
          </h3>
          {request.itemName && (
            <p className="text-xs text-[#45606A] dark:text-[#9FB4BC] line-clamp-2">"{request.itemName}"</p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={confirming}
            onClick={onClose}
            className="min-h-[40px] py-2 px-3 rounded-lg bg-white dark:bg-[#1B282E] border border-[#D5E6E7] dark:border-[#253740] text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] hover:bg-[#EDF6F6] dark:hover:bg-[#22323A] disabled:opacity-50 cursor-pointer transition-colors"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={confirming}
            onClick={() => void handleConfirm()}
            className="min-h-[40px] py-2 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            {confirming ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Menghapus...</span>
              </>
            ) : (
              <span>Hapus</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
