import { useEffect, useState } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Compass,
  Loader2,
  Minus,
} from 'lucide-react';
import type {
  AiStatusReport,
  ArenaPreset,
  Difficulty,
  TopicMastery,
  UserProfile,
} from '../types';
import { classifyMasteryStatus, sortWeakestFirst } from '../lib/adaptive';
import { AiModeBanner } from '../components/AiModeBanner';

interface AdaptiveRecommendation {
  subject: string;
  topic: string;
  currentAccuracy: number;
  trendDelta: number;
  recommendedDifficulty: Difficulty;
  action: string;
}

interface AdaptiveEngineViewProps {
  profile: UserProfile;
  mastery: TopicMastery[];
  aiStatus: AiStatusReport | null;
  onRefreshAi: () => void;
  refreshingAi: boolean;
  onLaunchArenaPreset: (preset: ArenaPreset) => void;
}

export function AdaptiveEngineView({
  profile,
  mastery,
  aiStatus,
  onRefreshAi,
  refreshingAi,
  onLaunchArenaPreset,
}: AdaptiveEngineViewProps) {
  const [loading, setLoading] = useState(false);
  const [coachSummary, setCoachSummary] = useState<string>('');
  const [recommendations, setRecommendations] = useState<AdaptiveRecommendation[]>([]);

  const avgScore =
    profile.totalAnsweredQuestions > 0
      ? Math.round((profile.totalCorrectAnswers / profile.totalAnsweredQuestions) * 100)
      : 0;

  useEffect(() => {
    let active = true;
    async function loadPlan() {
      setLoading(true);
      try {
        const res = await fetch('/api/ai/adaptive-plan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topics: mastery.map((m) => ({
              subject: m.subject,
              topic: m.topic,
              attempts: m.attempts,
              accuracyPercent: m.accuracyPercent,
              previousAccuracy: m.previousAccuracy,
              recommendedDifficulty: m.recommendedDifficulty,
            })),
            recentAverageScore: avgScore,
            streakDays: profile.streakDays,
          }),
        });
        const data = await res.json();
        if (active && res.ok) {
          setCoachSummary(data.coachSummary || '');
          setRecommendations(data.recommendations || []);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    loadPlan();
    return () => {
      active = false;
    };
  }, [mastery, avgScore, profile.streakDays]);

  const orderedMastery = sortWeakestFirst(mastery);

  return (
    <div className="space-y-6">
      <AiModeBanner
        status={aiStatus}
        onRefresh={onRefreshAi}
        refreshing={refreshingAi}
      />

      {/* Coaching Summary */}
      <section className="glass-panel rounded-2xl p-6 sm:p-8 space-y-3">
        <div className="flex items-center gap-2 text-cyan-300 text-xs font-medium">
          <Compass className="w-4 h-4" />
          Deterministic Performance Rules · Real Quiz History
        </div>
        <h2 className="font-display text-2xl font-bold text-white">Adaptive Learning Engine</h2>
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-slate-400 pt-1">
            <Loader2 className="w-4 h-4 animate-spin" />
            Analyzing your mastery records…
          </div>
        ) : (
          <p className="text-sm text-slate-300 max-w-3xl leading-relaxed">{coachSummary}</p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-800/80 text-xs text-slate-400">
          <div>
            <p className="font-semibold text-rose-300">Below 58% accuracy</p>
            <p className="mt-0.5">Steps back to Beginner fundamentals for targeted reinforcement.</p>
          </div>
          <div>
            <p className="font-semibold text-amber-300">58% – 81% accuracy</p>
            <p className="mt-0.5">Maintains Intermediate mixed drills to build consistent recall.</p>
          </div>
          <div>
            <p className="font-semibold text-emerald-300">82%+ across 2+ attempts</p>
            <p className="mt-0.5">Advances to timed Advanced sets and higher XP multipliers.</p>
          </div>
        </div>
      </section>

      {/* Priority Recommendations */}
      {recommendations.length > 0 && (
        <section className="space-y-3">
          <h3 className="font-display text-lg font-semibold text-white">Next Recommended Drills</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {recommendations.map((rec) => {
              const delta = rec.trendDelta;
              return (
                <div
                  key={`${rec.subject}_${rec.topic}`}
                  className="glass-panel rounded-2xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-slate-400">{rec.subject}</p>
                        <h4 className="font-display text-base font-semibold text-white mt-0.5">
                          {rec.topic}
                        </h4>
                      </div>
                      <div className="text-right tabular-nums shrink-0">
                        <p className="font-mono text-base font-semibold text-white">
                          {rec.currentAccuracy}%
                        </p>
                        <p
                          className={`text-xs inline-flex items-center gap-0.5 ${
                            delta > 0
                              ? 'text-emerald-400'
                              : delta < 0
                                ? 'text-rose-400'
                                : 'text-slate-500'
                          }`}
                        >
                          {delta > 0 ? (
                            <ArrowUpRight className="w-3 h-3" />
                          ) : delta < 0 ? (
                            <ArrowDownRight className="w-3 h-3" />
                          ) : (
                            <Minus className="w-3 h-3" />
                          )}
                          {delta > 0 ? `+${delta}%` : `${delta}%`}
                        </p>
                      </div>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">{rec.action}</p>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-800/70">
                    <span className="text-xs text-slate-400">
                      Next tier:{' '}
                      <strong className="text-cyan-300 font-medium">
                        {rec.recommendedDifficulty}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onLaunchArenaPreset({
                          subject: rec.subject,
                          topic: rec.topic,
                          difficulty: rec.recommendedDifficulty,
                          format: 'Mixed',
                          questionCount: 5,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition-colors cursor-pointer"
                    >
                      Practice Now
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Complete Mastery Table */}
      <section className="glass-panel rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800/80 flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-white">Topic Mastery Matrix</h3>
          <span className="text-xs text-slate-400 tabular-nums">{orderedMastery.length} tracked topics</span>
        </div>

        {orderedMastery.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-sm text-slate-300">No topic history recorded yet.</p>
            <button
              type="button"
              onClick={() =>
                onLaunchArenaPreset({
                  subject: 'Data Structures & Algorithms',
                  topic: 'Trees & BST',
                  difficulty: 'Beginner',
                  format: 'MCQ',
                  questionCount: 5,
                })
              }
              className="mt-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
            >
              Take Diagnostic Quiz
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-slate-400 border-b border-slate-800/70">
                <tr>
                  <th className="py-3 px-6 font-medium">Topic</th>
                  <th className="py-3 px-4 font-medium">Subject</th>
                  <th className="py-3 px-4 font-medium text-right">Attempts</th>
                  <th className="py-3 px-4 font-medium text-right">Accuracy</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-6 font-medium text-right">Next Level</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {orderedMastery.map((m) => {
                  const status = classifyMasteryStatus(m.accuracyPercent);
                  return (
                    <tr key={m.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-3.5 px-6 font-medium text-white">{m.topic}</td>
                      <td className="py-3.5 px-4 text-slate-400">{m.subject}</td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-300">
                        {m.attempts}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-white">
                        {m.accuracyPercent}%
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`text-xs font-medium ${
                            status.tone === 'strong'
                              ? 'text-emerald-400'
                              : status.tone === 'developing'
                                ? 'text-amber-300'
                                : 'text-rose-400'
                          }`}
                        >
                          {status.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-6 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            onLaunchArenaPreset({
                              subject: m.subject,
                              topic: m.topic,
                              difficulty: m.recommendedDifficulty,
                              format: 'MCQ',
                              questionCount: 5,
                            })
                          }
                          className="text-xs font-medium text-cyan-300 hover:text-cyan-200 cursor-pointer"
                        >
                          {m.recommendedDifficulty} →
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
