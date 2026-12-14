import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  LogIn,
  LogOut,
  RefreshCw,
  Server,
  XCircle,
} from 'lucide-react';
import type { AiStatusReport, UserProfile } from '../types';
import { ASSETS } from '../lib/demoSeed';
import { SafeImage } from '../components/SafeImage';

interface ProfileViewProps {
  profile: UserProfile;
  isGuest: boolean;
  aiStatus: AiStatusReport | null;
  refreshingAi: boolean;
  onRefreshAi: () => void;
  onSaveProfile: (updates: { displayName: string; major: string; year: string }) => Promise<void>;
  onOpenAuth: () => void;
  onSignOut: () => Promise<void>;
}

export function ProfileView({
  profile,
  isGuest,
  aiStatus,
  refreshingAi,
  onRefreshAi,
  onSaveProfile,
  onOpenAuth,
  onSignOut,
}: ProfileViewProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [major, setMajor] = useState(profile.major);
  const [year, setYear] = useState(profile.year);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      await onSaveProfile({ displayName, major, year });
      setSavedMsg(
        isGuest
          ? 'Updated for this Guest Preview session.'
          : 'Profile saved to Firestore and synced with the leaderboard.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="font-display text-2xl font-bold text-white">Profile & API Diagnostics</h2>
        <p className="text-sm text-slate-400 mt-0.5">
          Manage your student identity and inspect real server-side Gemma 4 API availability.
        </p>
      </div>

      {/* Student Profile Form */}
      <form onSubmit={handleSubmit} className="glass-panel rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-800/80">
          <div className="flex items-center gap-4">
            <SafeImage
              src={profile.photoURL || ASSETS.defaultAvatar}
              alt={profile.displayName}
              className="w-16 h-16 rounded-full object-cover border border-slate-700"
            />
            <div>
              <h3 className="font-display text-lg font-bold text-white">{profile.displayName}</h3>
              <p className="text-xs text-slate-400">
                {profile.email} · Role: {profile.role === 'admin' ? 'Administrator' : 'Student'}
              </p>
              <p className="text-xs text-cyan-300 font-mono tabular-nums mt-1">
                Level {profile.level} · {profile.xp.toLocaleString()} XP · {profile.streakDays}-day streak
              </p>
            </div>
          </div>

          {isGuest ? (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign In with Google
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignOut}
              className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-rose-500/20 border border-slate-700 hover:border-rose-500/40 text-slate-200 hover:text-rose-200 text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Display name</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Major / Department</label>
            <input
              type="text"
              value={major}
              onChange={(e) => setMajor(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Academic Year</label>
            <input
              type="text"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        {savedMsg && (
          <p className="text-xs text-emerald-300">{savedMsg}</p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
        >
          {saving ? 'Saving…' : 'Save Profile'}
        </button>
      </form>

      {/* Live Gemma 4 Verification Probe */}
      <section className="glass-panel rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="font-display text-lg font-semibold text-white flex items-center gap-2">
              <Server className="w-4 h-4 text-cyan-400" />
              Gemma 4 Model Verification
            </h3>
            <p className="text-xs text-slate-400">
              Checks official Google AI Studio Gemma 4 endpoints on the server without silently substituting other models.
            </p>
          </div>
          <button
            type="button"
            onClick={onRefreshAi}
            disabled={refreshingAi}
            className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-slate-700 text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingAi ? 'animate-spin' : ''}`} />
            {refreshingAi ? 'Probing API…' : 'Re-verify Gemma 4'}
          </button>
        </div>

        {aiStatus && (
          <div className="space-y-4">
            <div className="text-xs text-slate-300 rounded-xl bg-slate-950/75 border border-slate-800 p-4 space-y-1">
              <p>
                <span className="text-slate-500">Current Mode: </span>
                <strong className={aiStatus.mode === 'live' ? 'text-emerald-300' : 'text-amber-300'}>
                  {aiStatus.mode === 'live' ? 'Live Gemma 4 Inference' : 'Clearly Labelled Demo Mode'}
                </strong>
              </p>
              <p>
                <span className="text-slate-500">Server API Key Present: </span>
                {aiStatus.apiKeyConfigured ? 'Yes (stored securely server-side)' : 'Not configured in server environment'}
              </p>
              <p>
                <span className="text-slate-500">Detail: </span>
                {aiStatus.reason}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {aiStatus.models.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl bg-slate-950/60 border border-slate-800 p-4 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-white">{m.id}</span>
                    {m.available ? (
                      <span className="inline-flex items-center gap-1 text-xs text-emerald-400 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Available
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs text-amber-300 font-medium">
                        <XCircle className="w-3.5 h-3.5" /> Unavailable
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400">{m.architecture}</p>
                  {m.error && <p className="text-[11px] text-rose-300/90 break-words">{m.error}</p>}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
