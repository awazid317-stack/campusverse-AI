import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { QuizAttempt, TopicMastery, UserProfile } from '../types';

interface AnalyticsViewProps {
  profile: UserProfile;
  attempts: QuizAttempt[];
  mastery: TopicMastery[];
}

const CHART_COLORS = ['#6366F1', '#22D3EE', '#8B5CF6', '#10B981', '#F59E0B', '#F43F5E'];

export function AnalyticsView({ profile, attempts, mastery }: AnalyticsViewProps) {
  const [range, setRange] = useState<'weekly' | 'monthly'>('monthly');

  const filteredAttempts = useMemo(() => {
    const days = range === 'weekly' ? 7 : 30;
    const cutoff = Date.now() - days * 86_400_000;
    return attempts.filter((a) => a.createdAtMs >= cutoff);
  }, [attempts, range]);

  const subjectStats = useMemo(() => {
    const map = new Map<string, { subject: string; totalQ: number; totalC: number; minutes: number }>();
    for (const a of filteredAttempts) {
      const prev = map.get(a.subject) ?? { subject: a.subject, totalQ: 0, totalC: 0, minutes: 0 };
      prev.totalQ += a.totalQuestions;
      prev.totalC += a.correctCount;
      prev.minutes += Math.max(1, Math.round(a.durationSeconds / 60));
      map.set(a.subject, prev);
    }
    return Array.from(map.values()).map((s) => ({
      name: s.subject.length > 18 ? `${s.subject.slice(0, 16)}…` : s.subject,
      accuracy: Math.round((s.totalC / Math.max(1, s.totalQ)) * 100),
      minutes: s.minutes,
    }));
  }, [filteredAttempts]);

  const trendSeries = useMemo(() => {
    return [...filteredAttempts]
      .sort((a, b) => a.createdAtMs - b.createdAtMs)
      .map((a) => ({
        date: new Date(a.createdAtMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        score: a.scorePercent,
        topic: a.topic,
      }));
  }, [filteredAttempts]);

  const strongTopics = mastery.filter((m) => m.accuracyPercent >= 80);
  const weakTopics = mastery.filter((m) => m.accuracyPercent < 65);

  const avgAccuracy =
    filteredAttempts.length > 0
      ? Math.round(
          filteredAttempts.reduce((s, a) => s + a.scorePercent, 0) / filteredAttempts.length
        )
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Learning Analytics</h2>
          <p className="text-sm text-slate-400 mt-0.5">
            Real metrics derived directly from your recorded exams, mastery matrix, and study duration.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-900 border border-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => setRange('weekly')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
              range === 'weekly' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Last 7 Days
          </button>
          <button
            type="button"
            onClick={() => setRange('monthly')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
              range === 'monthly' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Last 30 Days
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-panel rounded-2xl p-5">
          <p className="text-xs text-slate-400">Range Accuracy</p>
          <p className="font-display text-2xl font-bold text-white tabular-nums mt-1">
            {avgAccuracy}%
          </p>
        </div>
        <div className="glass-panel rounded-2xl p-5">
          <p className="text-xs text-slate-400">Completed Exams</p>
          <p className="font-display text-2xl font-bold text-white tabular-nums mt-1">
            {filteredAttempts.length}
          </p>
        </div>
        <div className="glass-panel rounded-2xl p-5">
          <p className="text-xs text-slate-400">Time Spent Learning</p>
          <p className="font-display text-2xl font-bold text-white tabular-nums mt-1">
            {profile.totalTimeMinutes} min
          </p>
        </div>
        <div className="glass-panel rounded-2xl p-5">
          <p className="text-xs text-slate-400">Strong / Weak Topics</p>
          <p className="font-display text-2xl font-bold text-white tabular-nums mt-1">
            <span className="text-emerald-400">{strongTopics.length}</span>
            <span className="text-slate-600 mx-1">/</span>
            <span className="text-rose-400">{weakTopics.length}</span>
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="glass-panel rounded-2xl p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-white">Subject-Wise Accuracy (%)</h3>
          <div className="h-64">
            {subjectStats.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                Complete an exam in this timeframe to see subject breakdowns.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={subjectStats} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" vertical={false} />
                  <XAxis dataKey="name" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis domain={[0, 100]} stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0c1322',
                      border: '1px solid rgba(148,163,184,0.2)',
                      borderRadius: '12px',
                      color: '#f1f5f9',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="accuracy" name="Accuracy %" radius={[6, 6, 0, 0]}>
                    {subjectStats.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-white">Score Progression Trend</h3>
          <div className="h-64">
            {trendSeries.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                No trend points yet for this period.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendSeries} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" vertical={false} />
                  <XAxis dataKey="date" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis domain={[0, 100]} stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0c1322',
                      border: '1px solid rgba(148,163,184,0.2)',
                      borderRadius: '12px',
                      color: '#f1f5f9',
                      fontSize: '12px',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="score"
                    name="Score %"
                    stroke="#22D3EE"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#6366F1', strokeWidth: 0 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Time Distribution & Topic Lists */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="glass-panel rounded-2xl p-6 space-y-3">
          <h3 className="font-display text-base font-semibold text-white">Time by Subject (min)</h3>
          <div className="h-52">
            {subjectStats.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                No study sessions yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={subjectStats}
                    dataKey="minutes"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={78}
                    paddingAngle={3}
                  >
                    {subjectStats.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0c1322',
                      border: '1px solid rgba(148,163,184,0.2)',
                      borderRadius: '12px',
                      color: '#f1f5f9',
                      fontSize: '12px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-6 space-y-3">
          <h3 className="font-display text-base font-semibold text-emerald-300">Strong Topics (≥80%)</h3>
          {strongTopics.length === 0 ? (
            <p className="text-xs text-slate-400">Keep practicing to promote topics into mastery.</p>
          ) : (
            <div className="divide-y divide-slate-800/70 text-sm">
              {strongTopics.map((t) => (
                <div key={t.id} className="py-2.5 flex items-center justify-between">
                  <span className="text-white truncate">{t.topic}</span>
                  <span className="font-mono text-emerald-400 tabular-nums">{t.accuracyPercent}%</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="glass-panel rounded-2xl p-6 space-y-3">
          <h3 className="font-display text-base font-semibold text-rose-300">Weak Topics (&lt;65%)</h3>
          {weakTopics.length === 0 ? (
            <p className="text-xs text-slate-400">Great balance — no weak topics flagged right now.</p>
          ) : (
            <div className="divide-y divide-slate-800/70 text-sm">
              {weakTopics.map((t) => (
                <div key={t.id} className="py-2.5 flex items-center justify-between">
                  <span className="text-white truncate">{t.topic}</span>
                  <span className="font-mono text-rose-400 tabular-nums">{t.accuracyPercent}%</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Quiz History Table */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800/80">
          <h3 className="font-display text-base font-semibold text-white">Quiz History Log</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-slate-400 border-b border-slate-800/70">
              <tr>
                <th className="py-3 px-6 font-medium">Topic</th>
                <th className="py-3 px-4 font-medium">Subject</th>
                <th className="py-3 px-4 font-medium">Difficulty</th>
                <th className="py-3 px-4 font-medium">Engine</th>
                <th className="py-3 px-4 font-medium text-right">Score</th>
                <th className="py-3 px-6 font-medium text-right">XP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredAttempts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-slate-500">
                    No quizzes completed in the selected window.
                  </td>
                </tr>
              ) : (
                filteredAttempts.map((a) => (
                  <tr key={a.id} className="hover:bg-white/[0.02]">
                    <td className="py-3 px-6 font-medium text-white">{a.topic}</td>
                    <td className="py-3 px-4 text-slate-400">{a.subject}</td>
                    <td className="py-3 px-4 text-slate-300">{a.difficulty}</td>
                    <td className="py-3 px-4 text-xs text-slate-400">
                      {a.mode === 'live' ? `Live · ${a.modelId}` : 'Demo Mode'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-white">
                      {a.scorePercent}%
                    </td>
                    <td className="py-3 px-6 text-right font-mono tabular-nums text-emerald-400">
                      +{a.xpEarned}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
