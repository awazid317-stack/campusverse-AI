import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  Award,
  Flame,
  Target,
  TrendingUp,
} from 'lucide-react';
import type {
  ActivityEvent,
  ArenaPreset,
  NavSection,
  QuizAttempt,
  TopicMastery,
  UserProfile,
} from '../types';
import { ASSETS, DAILY_CHALLENGES } from '../lib/demoSeed';
import { classifyMasteryStatus, sortWeakestFirst, xpForLevel } from '../lib/adaptive';
import { SafeImage } from '../components/SafeImage';

interface DashboardViewProps {
  profile: UserProfile;
  attempts: QuizAttempt[];
  mastery: TopicMastery[];
  activity: ActivityEvent[];
  isGuest: boolean;
  onNavigate: (section: NavSection) => void;
  onLaunchArenaPreset: (preset: ArenaPreset) => void;
  onOpenAuth: () => void;
}

export function DashboardView({
  profile,
  attempts,
  mastery,
  activity,
  isGuest,
  onNavigate,
  onLaunchArenaPreset,
  onOpenAuth,
}: DashboardViewProps) {
  const avgScore = useMemo(() => {
    if (profile.totalAnsweredQuestions > 0) {
      return Math.round((profile.totalCorrectAnswers / profile.totalAnsweredQuestions) * 100);
    }
    if (attempts.length === 0) return 0;
    return Math.round(
      attempts.reduce((sum, a) => sum + a.scorePercent, 0) / attempts.length
    );
  }, [profile, attempts]);

  const weeklySeries = useMemo(() => {
    const days: Array<{ label: string; key: string; xp: number; quizzes: number }> = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-US', { weekday: 'short' });
      days.push({ label, key, xp: 0, quizzes: 0 });
    }
    for (const att of attempts) {
      const key = new Date(att.createdAtMs).toISOString().slice(0, 10);
      const bucket = days.find((d) => d.key === key);
      if (bucket) {
        bucket.xp += att.xpEarned;
        bucket.quizzes += 1;
      }
    }
    return days;
  }, [attempts]);

  const weakTopics = useMemo(
    () => sortWeakestFirst(mastery).filter((t) => t.accuracyPercent < 75).slice(0, 4),
    [mastery]
  );

  const currentLevelXp = xpForLevel(profile.level);
  const nextLevelXp = xpForLevel(profile.level + 1);
  const levelProgress = Math.min(
    100,
    Math.max(
      0,
      Math.round(((profile.xp - currentLevelXp) / Math.max(1, nextLevelXp - currentLevelXp)) * 100)
    )
  );

  const firstName = profile.displayName.split(' ')[0] || 'Student';

  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <section className="relative rounded-2xl overflow-hidden border border-slate-800/80 min-h-[220px] flex items-end">
        <SafeImage
          src={ASSETS.heroBanner}
          alt="CampusVerse AI architectural learning atrium"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#060A14] via-[#060A14]/78 to-[#060A14]/35"
          aria-hidden="true"
        />
        <div className="relative z-10 w-full p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <p className="text-xs font-medium text-cyan-300 tracking-wide">
              {profile.major} · {profile.year} · Level {profile.level}
              {isGuest ? ' · Guest Preview' : ''}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight">
              Welcome back, {firstName}. Ready to sharpen your edge?
            </h2>
            <p className="text-sm text-slate-300 max-w-xl leading-relaxed">
              Learn Smarter. Compete Better. Grow Together. Track weak topics, generate targeted
              assessments, and practice coding in one intelligent workspace.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('arena')}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              Launch Exam Arena
              <ArrowRight className="w-4 h-4" />
            </button>
            {isGuest && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-sm font-medium transition-colors cursor-pointer"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="glass-panel rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-medium">Total Learning Points</span>
            <Award className="w-4 h-4 text-indigo-400" />
          </div>
          <p className="font-display text-2xl font-bold text-white tabular-nums">
            {profile.xp.toLocaleString()} XP
          </p>
          <div className="space-y-1.5 pt-1">
            <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400"
                style={{ width: `${levelProgress}%` }}
              />
            </div>
            <p className="text-xs text-slate-400 tabular-nums">
              {levelProgress}% toward Level {profile.level + 1}
            </p>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-medium">Current Learning Streak</span>
            <Flame className="w-4 h-4 text-amber-400" />
          </div>
          <p className="font-display text-2xl font-bold text-white tabular-nums">
            {profile.streakDays} {profile.streakDays === 1 ? 'Day' : 'Days'}
          </p>
          <p className="text-xs text-slate-400 tabular-nums">
            Personal best · {profile.longestStreak} days
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-medium">Completed Challenges</span>
            <Target className="w-4 h-4 text-cyan-400" />
          </div>
          <p className="font-display text-2xl font-bold text-white tabular-nums">
            {profile.completedChallenges}
          </p>
          <p className="text-xs text-slate-400 tabular-nums">
            {profile.totalQuizzes} exams · {profile.earnedBadges.length} badges earned
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-medium">Average Quiz Score</span>
            <TrendingUp className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="font-display text-2xl font-bold text-white tabular-nums">{avgScore}%</p>
          <p className="text-xs text-slate-400 tabular-nums">
            {profile.totalTimeMinutes} min total study time
          </p>
        </div>
      </section>

      {/* Main Analytics + Weak Topics Split */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-stretch">
        <div className="xl:col-span-2 glass-panel rounded-2xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h3 className="font-display text-lg font-semibold text-white">
                Weekly Learning Activity
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                XP earned across completed exams and adaptive drills over the last 7 days
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="text-xs font-medium text-cyan-300 hover:text-cyan-200 whitespace-nowrap cursor-pointer"
            >
              Full Analytics →
            </button>
          </div>

          <div className="h-64 w-full mt-auto">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={weeklySeries} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="xpGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366F1" stopOpacity={0.38} />
                    <stop offset="95%" stopColor="#22D3EE" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke="#64748b"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke="#64748b"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0c1322',
                    border: '1px solid rgba(148,163,184,0.2)',
                    borderRadius: '12px',
                    color: '#f1f5f9',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="xp"
                  name="XP Earned"
                  stroke="#22D3EE"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#xpGradient)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Weak Topics */}
        <div className="glass-panel rounded-2xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3 className="font-display text-lg font-semibold text-white">Topics to Strengthen</h3>
            <button
              type="button"
              onClick={() => onNavigate('adaptive')}
              className="text-xs font-medium text-indigo-300 hover:text-indigo-200 whitespace-nowrap cursor-pointer"
            >
              Adaptive Plan
            </button>
          </div>

          {weakTopics.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 space-y-2">
              <p className="text-sm font-medium text-slate-200">No weak topics flagged yet</p>
              <p className="text-xs text-slate-400 max-w-xs">
                Complete quizzes in the AI Exam Arena to unlock real performance-driven focus suggestions.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80 flex-1">
              {weakTopics.map((topic) => {
                const status = classifyMasteryStatus(topic.accuracyPercent);
                return (
                  <div key={topic.id} className="py-3.5 first:pt-1 last:pb-0 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">{topic.topic}</p>
                        <p className="text-xs text-slate-400 truncate">
                          {topic.subject} · {status.label}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-mono font-semibold tabular-nums shrink-0 ${
                          status.tone === 'weak' ? 'text-rose-400' : 'text-amber-300'
                        }`}
                      >
                        {topic.accuracyPercent}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          status.tone === 'weak' ? 'bg-rose-500' : 'bg-amber-400'
                        }`}
                        style={{ width: `${topic.accuracyPercent}%` }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onLaunchArenaPreset({
                          subject: topic.subject,
                          topic: topic.topic,
                          difficulty: topic.recommendedDifficulty,
                          format: 'MCQ',
                          questionCount: 5,
                        })
                      }
                      className="text-xs font-medium text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      Practice {topic.recommendedDifficulty} drill
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Recommended Challenges + Recent Activity */}
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="glass-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold text-white">Recommended Challenges</h3>
            <button
              type="button"
              onClick={() => onNavigate('gamification')}
              className="text-xs font-medium text-cyan-300 hover:text-cyan-200 cursor-pointer"
            >
              View All →
            </button>
          </div>
          <div className="divide-y divide-slate-800/80">
            {DAILY_CHALLENGES.map((ch) => (
              <div
                key={ch.id}
                className="py-3.5 first:pt-1 last:pb-0 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white truncate">{ch.title}</p>
                  <p className="text-xs text-slate-400 mt-0.5 line-clamp-1">{ch.description}</p>
                  <p className="text-xs text-indigo-300 font-mono tabular-nums mt-1">
                    +{ch.xpReward} XP reward
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    ch.preset ? onLaunchArenaPreset(ch.preset) : onNavigate(ch.targetSection)
                  }
                  className="px-3.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-indigo-600 text-slate-200 hover:text-white border border-slate-700/70 hover:border-indigo-500 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  Start
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold text-white">Recent Activity</h3>
            <span className="text-xs text-slate-500 tabular-nums">
              {activity.length} recorded
            </span>
          </div>
          {activity.length === 0 ? (
            <p className="text-sm text-slate-400 py-6">
              Your quiz sessions, coding reviews, and badge unlocks will appear here.
            </p>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {activity.slice(0, 5).map((item) => (
                <div
                  key={item.id}
                  className="py-3.5 first:pt-1 last:pb-0 flex items-start justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">{item.title}</p>
                    <p className="text-xs text-slate-400 mt-0.5 truncate">{item.detail}</p>
                  </div>
                  <div className="text-right shrink-0">
                    {item.xpDelta > 0 && (
                      <p className="text-xs font-mono font-semibold text-emerald-400 tabular-nums">
                        +{item.xpDelta} XP
                      </p>
                    )}
                    <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                      {new Date(item.createdAtMs).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
