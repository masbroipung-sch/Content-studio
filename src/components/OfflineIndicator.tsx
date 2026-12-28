import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-5 left-4 z-50 flex items-center gap-2 rounded-xl bg-[#E6F4F5]/95 dark:bg-[#16272C]/95 px-3.5 py-2 text-xs font-medium text-[#0B5C66] dark:text-[#9BE2E8] shadow-sm border border-[#B4DCE0] dark:border-[#25A4B2]/35 backdrop-blur-md"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Mode Offline — Data tersimpan tetap dapat dibuka</span>
    </div>
  );
}
