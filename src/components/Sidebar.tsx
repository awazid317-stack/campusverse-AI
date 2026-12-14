import {
  BarChart3,
  BookOpenCheck,
  Code2,
  Compass,
  LayoutDashboard,
  LogIn,
  MessageSquareText,
  Settings,
  Trophy,
  X,
} from 'lucide-react';
import type { NavSection, UserProfile } from '../types';
import { ASSETS } from '../lib/demoSeed';
import { SafeImage } from './SafeImage';

interface SidebarProps {
  active: NavSection;
  onSelect: (section: NavSection) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  profile: UserProfile;
  isGuest: boolean;
  onOpenAuth: () => void;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'arena', label: 'AI Exam Arena', icon: BookOpenCheck },
  { id: 'adaptive', label: 'Adaptive Engine', icon: Compass },
  { id: 'coding', label: 'AI Coding Lab', icon: Code2 },
  { id: 'assistant', label: 'Campus Assistant', icon: MessageSquareText },
  { id: 'gamification', label: 'Leaderboard & Battles', icon: Trophy },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'profile', label: 'Profile & API Status', icon: Settings },
];

export function Sidebar({
  active,
  onSelect,
  mobileOpen,
  onCloseMobile,
  profile,
  isGuest,
  onOpenAuth,
}: SidebarProps) {
  const sidebarBody = (
    <div className="flex flex-col h-full bg-[#090F1D]/95 border-r border-slate-800/80 backdrop-blur-xl">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800/70 shrink-0">
        <button
          type="button"
          onClick={() => {
            onSelect('dashboard');
            onCloseMobile();
          }}
          className="text-left focus:outline-none cursor-pointer"
        >
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
            CAMPUSVERSE <span className="text-cyan-400">AI</span>
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = active === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelect(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-indigo-600/18 text-white border border-indigo-500/35'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04] border border-transparent'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-cyan-300' : 'text-slate-500'}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800/70 space-y-3 shrink-0">
        <button
          type="button"
          onClick={() => {
            onSelect('profile');
            onCloseMobile();
          }}
          className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-white/[0.04] transition-colors text-left cursor-pointer"
        >
          <SafeImage
            src={profile.photoURL || ASSETS.defaultAvatar}
            alt={profile.displayName}
            className="w-9 h-9 rounded-full object-cover shrink-0 border border-slate-700"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-white truncate">{profile.displayName}</p>
            <p className="text-xs text-slate-400 truncate tabular-nums">
              Lv. {profile.level} · {profile.xp.toLocaleString()} XP
            </p>
          </div>
        </button>

        {isGuest && (
          <button
            type="button"
            onClick={onOpenAuth}
            className="w-full py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" />
            Sign In to Sync Progress
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 fixed inset-y-0 left-0 z-30">
        {sidebarBody}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] h-full z-50">{sidebarBody}</div>
        </div>
      )}
    </>
  );
}
