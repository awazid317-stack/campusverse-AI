import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Flame,
  Loader2,
  Swords,
  Trophy,
} from 'lucide-react';
import type {
  ArenaPreset,
  Difficulty,
  GeneratedQuiz,
  LeaderboardEntry,
  NavSection,
  UserProfile,
} from '../types';
import { BADGE_CATALOG } from '../lib/adaptive';
import { DAILY_CHALLENGES } from '../lib/demoSeed';

interface GamificationViewProps {
  profile: UserProfile;
  leaderboard: LeaderboardEntry[];
  isGuest: boolean;
  onClaimChallenge: (challengeId: string, title: string, xpReward: number) => Promise<void>;
  onNavigate: (section: NavSection) => void;
  onLaunchArenaPreset: (preset: ArenaPreset) => void;
  onCompleteBattle: (payload: {
    subject: string;
    topic: string;
    difficulty: Difficulty;
    format: string;
    mode: 'live' | 'demo';
    modelId: string;
    totalQuestions: number;
    correctCount: number;
    durationSeconds: number;
    isBattle: boolean;
    xpEarned: number;
  }) => Promise<void>;
}

export function GamificationView({
  profile,
  leaderboard,
  isGuest,
  onClaimChallenge,
  onNavigate,
  onLaunchArenaPreset,
  onCompleteBattle,
}: GamificationViewProps) {
  const [tab, setTab] = useState<'leaderboard' | 'challenges' | 'battle' | 'badges'>('leaderboard');
  const [timeframe, setTimeframe] = useState<'all' | 'weekly'>('all');
  const [claimingId, setClaimingId] = useState<string | null>(null);

  // Battle Mode State
  const [battleTopic, setBattleTopic] = useState('Operating Systems & Networks');
  const [battleQuiz, setBattleQuiz] = useState<GeneratedQuiz | null>(null);
  const [battleMode, setBattleMode] = useState<'live' | 'demo'>('demo');
  const [battleModel, setBattleModel] = useState('gemma-4-31b-it');
  const [battleLoading, setBattleLoading] = useState(false);
  const [battleIdx, setBattleIdx] = useState(0);
  const [playerScore, setPlayerScore] = useState(0);
  const [rivalScore, setRivalScore] = useState(0);
  const [battleLocked, setBattleLocked] = useState(false);
  const [selectedOpt, setSelectedOpt] = useState<string | null>(null);
  const [battleFinished, setBattleFinished] = useState(false);
  const [battleStartedAt, setBattleStartedAt] = useState(0);

  const sortedBoard = useMemo(() => {
    return [...leaderboard].sort((a, b) =>
      timeframe === 'weekly' ? b.weeklyXp - a.weeklyXp : b.xp - a.xp
    );
  }, [leaderboard, timeframe]);

  useEffect(() => {
    if (!battleFinished || !battleQuiz) return;
    // Recorded when last question finishes
  }, [battleFinished, battleQuiz]);

  async function startBattle() {
    setBattleLoading(true);
    setBattleFinished(false);
    setBattleIdx(0);
    setPlayerScore(0);
    setRivalScore(0);
    setBattleLocked(false);
    setSelectedOpt(null);
    try {
      const res = await fetch('/api/ai/generate-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: 'Computer Science Core',
          topic: battleTopic.trim() || 'Algorithms',
          difficulty: 'Intermediate',
          questionCount: 5,
          format: 'MCQ',
        }),
      });
      const data = await res.json();
      if (res.ok && data.quiz) {
        setBattleQuiz(data.quiz);
        setBattleMode(data.mode);
        setBattleModel(data.modelId);
        setBattleStartedAt(Date.now());
      }
    } finally {
      setBattleLoading(false);
    }
  }

  async function answerBattle(option: string) {
    if (!battleQuiz || battleLocked) return;
    const q = battleQuiz.questions[battleIdx];
    const correct = option.toLowerCase() === q.correctAnswer.toLowerCase();
    const rivalHit = Math.random() < 0.65;

    setSelectedOpt(option);
    setBattleLocked(true);

    const nextPlayer = playerScore + (correct ? 1 : 0);
    const nextRival = rivalScore + (rivalHit ? 1 : 0);
    setPlayerScore(nextPlayer);
    setRivalScore(nextRival);

    window.setTimeout(async () => {
      if (battleIdx < battleQuiz.questions.length - 1) {
        setBattleIdx((i) => i + 1);
        setSelectedOpt(null);
        setBattleLocked(false);
      } else {
        setBattleFinished(true);
        const won = nextPlayer >= nextRival;
        const xpEarned = nextPlayer * 40 + (won ? 100 : 30);
        await onCompleteBattle({
          subject: battleQuiz.subject,
          topic: battleQuiz.topic,
          difficulty: battleQuiz.difficulty,
          format: 'MCQ',
          mode: battleMode,
          modelId: battleModel,
          totalQuestions: battleQuiz.questions.length,
          correctCount: nextPlayer,
          durationSeconds: Math.max(15, Math.round((Date.now() - battleStartedAt) / 1000)),
          isBattle: true,
          xpEarned,
        });
      }
    }, 900);
  }

  const currentBattleQ = battleQuiz?.questions[battleIdx];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Leaderboard & Arena Battles</h2>
          <p className="text-sm text-slate-400 mt-0.5">
            {isGuest
              ? 'Guest Preview showing sample cohort rankings. Sign in with Google to save your official rank.'
              : 'Persistent Firestore rankings updated atomically after every exam, coding check, and battle.'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-900 border border-slate-800 overflow-x-auto">
          {(
            [
              { id: 'leaderboard', label: 'Leaderboard' },
              { id: 'challenges', label: 'Daily Challenges' },
              { id: 'battle', label: 'Quiz Battle' },
              { id: 'badges', label: 'Badges' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                tab === t.id ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'leaderboard' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800">
              <button
                type="button"
                onClick={() => setTimeframe('all')}
                className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  timeframe === 'all' ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                All-Time XP
              </button>
              <button
                type="button"
                onClick={() => setTimeframe('weekly')}
                className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  timeframe === 'weekly' ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Weekly Competition
              </button>
            </div>
            <span className="text-xs text-slate-400 tabular-nums">
              {sortedBoard.length} ranked students
            </span>
          </div>

          {/* Podium Top 3 */}
          {sortedBoard.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {sortedBoard.slice(0, 3).map((entry, idx) => (
                <div
                  key={entry.uid}
                  className={`glass-panel rounded-2xl p-5 space-y-2 ${
                    idx === 0 ? 'border-amber-400/40' : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-mono font-bold ${
                        idx === 0
                          ? 'text-amber-300'
                          : idx === 1
                            ? 'text-slate-300'
                            : 'text-orange-300'
                      }`}
                    >
                      Rank #{idx + 1}
                    </span>
                    <Trophy
                      className={`w-4 h-4 ${
                        idx === 0
                          ? 'text-amber-400'
                          : idx === 1
                            ? 'text-slate-300'
                            : 'text-orange-400'
                      }`}
                    />
                  </div>
                  <p className="font-display text-lg font-bold text-white truncate">
                    {entry.displayName}
                    {entry.uid === profile.uid ? ' (You)' : ''}
                  </p>
                  <p className="text-xs text-slate-400 truncate">
                    {entry.major}
                    {entry.isSample ? ' · Sample Cohort' : ''}
                  </p>
                  <p className="font-mono text-xl font-semibold text-cyan-300 tabular-nums pt-1">
                    {(timeframe === 'weekly' ? entry.weeklyXp : entry.xp).toLocaleString()} XP
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Full Table */}
          <div className="glass-panel rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-slate-400 border-b border-slate-800/70">
                  <tr>
                    <th className="py-3 px-6 font-medium">Rank</th>
                    <th className="py-3 px-4 font-medium">Student</th>
                    <th className="py-3 px-4 font-medium">Major</th>
                    <th className="py-3 px-4 font-medium text-right">Streak</th>
                    <th className="py-3 px-4 font-medium text-right">Avg Score</th>
                    <th className="py-3 px-6 font-medium text-right">
                      {timeframe === 'weekly' ? 'Weekly XP' : 'Total XP'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {sortedBoard.map((entry, idx) => (
                    <tr
                      key={entry.uid}
                      className={
                        entry.uid === profile.uid
                          ? 'bg-indigo-500/10'
                          : 'hover:bg-white/[0.02]'
                      }
                    >
                      <td className="py-3.5 px-6 font-mono text-slate-400 tabular-nums">
                        #{idx + 1}
                      </td>
                      <td className="py-3.5 px-4 font-medium text-white">
                        {entry.displayName}
                        {entry.uid === profile.uid && (
                          <span className="ml-2 text-xs text-cyan-300">You</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-slate-400">
                        {entry.major}
                        {entry.isSample ? ' · Sample' : ''}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-amber-300">
                        {entry.streakDays}d
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-200">
                        {entry.avgScore}%
                      </td>
                      <td className="py-3.5 px-6 text-right font-mono font-semibold tabular-nums text-cyan-300">
                        {(timeframe === 'weekly' ? entry.weeklyXp : entry.xp).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'challenges' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {DAILY_CHALLENGES.map((ch) => {
            const claimed = profile.dailyChallengesCompleted.includes(ch.id);
            return (
              <div key={ch.id} className="glass-panel rounded-2xl p-6 flex flex-col justify-between gap-5">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-cyan-300 font-medium">Daily Mission</span>
                    <span className="font-mono text-emerald-400 tabular-nums">+{ch.xpReward} XP</span>
                  </div>
                  <h3 className="font-display text-lg font-semibold text-white">{ch.title}</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">{ch.description}</p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      ch.preset ? onLaunchArenaPreset(ch.preset) : onNavigate(ch.targetSection)
                    }
                    className="flex-1 py-2 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-slate-700 text-xs font-medium text-white cursor-pointer"
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    disabled={claimed || claimingId === ch.id}
                    onClick={async () => {
                      setClaimingId(ch.id);
                      try {
                        await onClaimChallenge(ch.id, ch.title, ch.xpReward);
                      } finally {
                        setClaimingId(null);
                      }
                    }}
                    className="flex-1 py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-45"
                  >
                    {claimed ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Claimed
                      </>
                    ) : claimingId === ch.id ? (
                      'Claiming…'
                    ) : (
                      'Claim XP'
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'battle' && (
        <div className="glass-panel rounded-2xl p-6 sm:p-8 space-y-6">
          {!battleQuiz && (
            <div className="max-w-xl mx-auto text-center space-y-5 py-6">
              <div className="w-12 h-12 rounded-2xl bg-indigo-600/20 border border-indigo-500/40 text-cyan-300 flex items-center justify-center mx-auto">
                <Swords className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-display text-2xl font-bold text-white">Head-to-Head Quiz Battle</h3>
                <p className="text-sm text-slate-400">
                  Race through 5 rapid-fire MCQs against a paced challenger. Winners earn a +100 XP bonus!
                </p>
              </div>
              <input
                type="text"
                value={battleTopic}
                onChange={(e) => setBattleTopic(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white text-center focus:outline-none focus:border-cyan-400"
                placeholder="Battle topic…"
              />
              <button
                type="button"
                onClick={startBattle}
                disabled={battleLoading}
                className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {battleLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Swords className="w-4 h-4" />}
                {battleLoading ? 'Preparing Duel…' : 'Start 5-Round Battle'}
              </button>
            </div>
          )}

          {battleQuiz && !battleFinished && currentBattleQ && (
            <div className="space-y-6">
              <div className="grid grid-cols-3 items-center gap-4 pb-4 border-b border-slate-800/80">
                <div>
                  <p className="text-xs text-slate-400">{profile.displayName}</p>
                  <p className="font-mono text-2xl font-bold text-cyan-300 tabular-nums">
                    {playerScore}
                  </p>
                </div>
                <div className="text-center">
                  <p className="text-xs font-mono text-slate-400 tabular-nums">
                    Round {battleIdx + 1} / {battleQuiz.questions.length}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {battleMode === 'live' ? `Live ${battleModel}` : 'Demo Mode'}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-400">Challenger Bot</p>
                  <p className="font-mono text-2xl font-bold text-rose-400 tabular-nums">
                    {rivalScore}
                  </p>
                </div>
              </div>

              <p className="text-base sm:text-lg font-medium text-white leading-relaxed">
                {currentBattleQ.question}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(currentBattleQ.options || []).map((opt, idx) => {
                  const isCorrect = opt === currentBattleQ.correctAnswer;
                  const isPicked = selectedOpt === opt;
                  let style = 'bg-slate-950/70 border-slate-800 text-slate-200 hover:border-indigo-400';
                  if (battleLocked) {
                    if (isCorrect) style = 'bg-emerald-500/20 border-emerald-400 text-emerald-100';
                    else if (isPicked) style = 'bg-rose-500/20 border-rose-400 text-rose-100';
                    else style = 'bg-slate-950/40 border-slate-800 text-slate-500';
                  }
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={battleLocked}
                      onClick={() => answerBattle(opt)}
                      className={`p-4 rounded-xl border text-left text-sm transition-colors cursor-pointer ${style}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {battleQuiz && battleFinished && (
            <div className="text-center py-8 space-y-4">
              <p className="text-xs font-medium text-cyan-300">Battle Finished · Saved to History</p>
              <h3 className="font-display text-3xl font-bold text-white">
                {playerScore >= rivalScore ? 'Victory!' : 'Close Match!'}
              </h3>
              <p className="font-mono text-lg text-slate-300 tabular-nums">
                {profile.displayName} {playerScore} — {rivalScore} Challenger
              </p>
              <p className="text-xs text-emerald-300">
                Earned +{playerScore * 40 + (playerScore >= rivalScore ? 100 : 30)} XP
              </p>
              <button
                type="button"
                onClick={() => {
                  setBattleQuiz(null);
                  setBattleFinished(false);
                }}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold cursor-pointer"
              >
                Play Another Duel
              </button>
            </div>
          )}
        </div>
      )}

      {tab === 'badges' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {BADGE_CATALOG.map((badge) => {
            const unlocked = profile.earnedBadges.includes(badge.id);
            return (
              <div
                key={badge.id}
                className={`glass-panel rounded-2xl p-5 space-y-2.5 ${
                  unlocked ? 'border-cyan-400/40' : 'opacity-65'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">{badge.category}</span>
                  {badge.id === 'streak-7' ? (
                    <Flame className={`w-4 h-4 ${unlocked ? 'text-amber-400' : 'text-slate-600'}`} />
                  ) : (
                    <Award className={`w-4 h-4 ${unlocked ? 'text-cyan-400' : 'text-slate-600'}`} />
                  )}
                </div>
                <h3 className="font-display text-base font-semibold text-white">{badge.title}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{badge.description}</p>
                <p className={`text-xs font-medium pt-1 ${unlocked ? 'text-emerald-400' : 'text-slate-500'}`}>
                  {unlocked ? 'Unlocked' : `Requirement: ${badge.criteria}`}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
