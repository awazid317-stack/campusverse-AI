import { Menu, Play } from 'lucide-react';
import type { AiStatusReport, NavSection } from '../types';

const SECTION_LABELS: Record<NavSection, string> = {
  dashboard: 'Dashboard',
  arena: 'AI Exam Arena',
  adaptive: 'Adaptive Engine',
  coding: 'AI Coding Lab',
  assistant: 'Campus Assistant',
  gamification: 'Leaderboard & Battles',
  analytics: 'Analytics',
  profile: 'Profile & API Status',
};

interface TopBarProps {
  active: NavSection;
  aiStatus: AiStatusReport | null;
  onOpenMobileMenu: () => void;
  onQuickLaunchArena: () => void;
  onOpenStatusView: () => void;
}

export function TopBar({
  active,
  aiStatus,
  onOpenMobileMenu,
  onQuickLaunchArena,
  onOpenStatusView,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-20 h-16 px-4 sm:px-6 lg:px-8 border-b border-slate-800/70 bg-[#060A14]/85 backdrop-blur-xl flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/5 cursor-pointer"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="hidden sm:inline text-slate-500 whitespace-nowrap">Workspace</span>
          <span className="hidden sm:inline text-slate-700" aria-hidden="true">
            /
          </span>
          <h1 className="font-display font-semibold text-white truncate">
            {SECTION_LABELS[active]}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onOpenStatusView}
          className="hidden sm:inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.04] hover:bg-white/[0.08] border border-slate-800 text-slate-300 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          {aiStatus?.mode === 'live'
            ? `Gemma 4 Live · ${aiStatus.activeModel}`
            : 'Demo Mode · Verify Gemma 4'}
        </button>

        <button
          type="button"
          onClick={onQuickLaunchArena}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          <Play className="w-3.5 h-3.5" />
          Start Exam
        </button>
      </div>
    </header>
  );
}
