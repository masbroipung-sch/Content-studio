import React, { useMemo, useState } from 'react';
import { ExternalLink, History } from 'lucide-react';
import {
  PUBLISHING_PLATFORM_LABELS,
  PUBLISHING_PLATFORMS,
  type PublicationHistoryEntry,
  type PublicationHistoryOutcome,
  type PublishingMode,
  type PublishingPlatform,
} from '../../types/publishing';

const OUTCOME_LABELS: Record<PublicationHistoryOutcome, string> = {
  published: 'Tayang Otomatis',
  manual_confirmed: 'Konfirmasi Manual',
  failed: 'API Gagal',
  simulated_success: 'Simulasi Berhasil',
  simulated_error: 'Simulasi Gagal',
};

const MODE_LABELS: Record<PublishingMode, string> = {
  auto: 'Otomatis',
  manual_handoff: 'Manual Handoff',
  simulated: 'Simulasi',
};

function formatDateTimeWib(iso: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Jakarta',
    }).format(d);
  } catch {
    return iso;
  }
}

export function PublishingHistoryTab({
  history,
}: {
  history: PublicationHistoryEntry[];
}) {
  const [filterPlatform, setFilterPlatform] = useState<'all' | PublishingPlatform>('all');
  const [filterOutcome, setFilterOutcome] = useState<'all' | PublicationHistoryOutcome>('all');
  const [filterMode, setFilterMode] = useState<'all' | PublishingMode>('all');

  const filteredHistory = useMemo(() => {
    return history.filter((item) => {
      if (filterPlatform !== 'all' && item.platform !== filterPlatform) return false;
      if (filterOutcome !== 'all' && item.outcome !== filterOutcome) return false;
      if (filterMode !== 'all' && item.mode !== filterMode) return false;
      return true;
    });
  }, [history, filterPlatform, filterOutcome, filterMode]);

  return (
    <div className="space-y-4">
      {/* Append-Only History Log */}
      <section className="rounded-2xl border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
              Log Riwayat Publikasi (Append-Only)
            </h3>
            <p className="text-[11px] text-[#587078] dark:text-[#98AEB6] mt-0.5 tabular-nums">
              Menampilkan {filteredHistory.length} dari {history.length} catatan. Log tidak dapat diubah setelah tersimpan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterPlatform}
              onChange={(e) => setFilterPlatform(e.target.value as 'all' | PublishingPlatform)}
              className="px-2.5 py-1.5 rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] text-[11px] text-[#1B2B31] dark:text-[#EAF2F4]"
            >
              <option value="all">Semua Platform</option>
              {PUBLISHING_PLATFORMS.map((plt) => (
                <option key={plt} value={plt}>
                  {PUBLISHING_PLATFORM_LABELS[plt]}
                </option>
              ))}
            </select>

            <select
              value={filterMode}
              onChange={(e) => setFilterMode(e.target.value as 'all' | PublishingMode)}
              className="px-2.5 py-1.5 rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] text-[11px] text-[#1B2B31] dark:text-[#EAF2F4]"
            >
              <option value="all">Semua Mode</option>
              <option value="manual_handoff">Manual Handoff</option>
              <option value="auto">Otomatis</option>
              <option value="simulated">Simulasi</option>
            </select>

            <select
              value={filterOutcome}
              onChange={(e) =>
                setFilterOutcome(e.target.value as 'all' | PublicationHistoryOutcome)
              }
              className="px-2.5 py-1.5 rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] text-[11px] text-[#1B2B31] dark:text-[#EAF2F4]"
            >
              <option value="all">Semua Hasil</option>
              <option value="manual_confirmed">Konfirmasi Manual</option>
              <option value="published">Tayang Otomatis</option>
              <option value="failed">API Gagal</option>
              <option value="simulated_success">Simulasi Berhasil</option>
              <option value="simulated_error">Simulasi Gagal</option>
            </select>
          </div>
        </div>

        {filteredHistory.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] py-10 px-4 text-center space-y-2">
            <History className="w-6 h-6 text-[#587078] dark:text-[#98AEB6] mx-auto" />
            <p className="text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4]">
              {history.length === 0
                ? 'Belum ada catatan riwayat publikasi'
                : 'Tidak ada catatan yang cocok dengan filter'}
            </p>
            <p className="text-[11px] text-[#587078] dark:text-[#98AEB6] max-w-sm mx-auto">
              {history.length === 0
                ? 'Riwayat akan terisi otomatis saat konten ditandai sudah tayang.'
                : 'Ubah filter platform, mode, atau hasil untuk melihat catatan lainnya.'}
            </p>
          </div>
        ) : (
          <div className="space-y-2 max-h-[480px] overflow-y-auto pr-0.5">
            {filteredHistory.map((item) => {
              const isSuccess =
                item.outcome === 'published' ||
                item.outcome === 'manual_confirmed' ||
                item.outcome === 'simulated_success';
              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                        {item.title}
                      </p>
                      <span
                        className={`text-[10.5px] font-medium px-2 py-0.5 rounded-md border ${
                          isSuccess
                            ? 'bg-[#F1F8F5] dark:bg-emerald-500/10 border-[#C9E3D7] dark:border-emerald-500/25 text-emerald-800 dark:text-emerald-300'
                            : 'bg-[#FDF3F3] dark:bg-rose-500/10 border-[#EFD0D0] dark:border-rose-500/25 text-rose-800 dark:text-rose-300'
                        }`}
                      >
                        {OUTCOME_LABELS[item.outcome]}
                      </span>
                      <span className="text-[10.5px] font-medium px-2 py-0.5 rounded-md border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] text-[#587078] dark:text-[#98AEB6]">
                        {MODE_LABELS[item.mode]}
                      </span>
                    </div>
                    {item.note && (
                      <p className="text-[11px] text-[#587078] dark:text-[#98AEB6] leading-relaxed">
                        {item.note}
                      </p>
                    )}
                    <p className="text-[11px] text-[#587078] dark:text-[#98AEB6] tabular-nums">
                      {PUBLISHING_PLATFORM_LABELS[item.platform]} · {formatDateTimeWib(item.executedAt)} WIB
                    </p>
                  </div>

                  {item.externalUrl && (
                    <a
                      href={item.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0F7682] dark:text-[#25A4B2] hover:underline shrink-0"
                    >
                      <span>Tautan</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
