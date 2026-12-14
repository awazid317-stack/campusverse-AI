import { AlertCircle, CheckCircle2, RefreshCw } from 'lucide-react';
import type { AiStatusReport } from '../types';

interface AiModeBannerProps {
  status: AiStatusReport | null;
  onRefresh: () => void;
  refreshing: boolean;
  customNotice?: string | null;
}

export function AiModeBanner({
  status,
  onRefresh,
  refreshing,
  customNotice,
}: AiModeBannerProps) {
  if (!status && !customNotice) return null;

  const isLive = status?.mode === 'live' && !customNotice;

  return (
    <div
      className={`rounded-xl px-4 py-3 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs leading-relaxed ${
        isLive
          ? 'bg-emerald-500/8 border-emerald-500/25 text-emerald-100'
          : 'bg-amber-500/8 border-amber-500/25 text-amber-100'
      }`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        {isLive ? (
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
        ) : (
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        )}
        <div className="min-w-0">
          <span className="font-semibold">
            {isLive
              ? `Live Gemma 4 Connected (${status?.activeModel})`
              : 'Demo Mode Active — Live Gemma 4 Unavailable'}
          </span>
          <span className="mx-1.5 text-slate-500" aria-hidden="true">
            ·
          </span>
          <span className={isLive ? 'text-emerald-200/85' : 'text-amber-100/85'}>
            {customNotice || status?.reason}
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={onRefresh}
        disabled={refreshing}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-50"
      >
        <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
        {refreshing ? 'Checking…' : 'Verify API'}
      </button>
    </div>
  );
}
