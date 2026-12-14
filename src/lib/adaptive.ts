import type { BadgeDefinition, Difficulty, TopicMastery, UserProfile } from '../types';

export function computeLevel(xp: number): number {
  return Math.max(1, Math.floor(Math.sqrt(xp / 180)) + 1);
}

export function xpForLevel(level: number): number {
  if (level <= 1) return 0;
  return (level - 1) * (level - 1) * 180;
}

export function computeRecommendedDifficulty(
  accuracyPercent: number,
  attempts: number
): Difficulty {
  if (accuracyPercent >= 82 && attempts >= 2) return 'Advanced';
  if (accuracyPercent >= 58) return 'Intermediate';
  return 'Beginner';
}

export function computeStreak(
  lastActiveDate: string,
  currentStreak: number
): { streakDays: number; today: string } {
  const today = new Date().toISOString().slice(0, 10);
  if (!lastActiveDate) return { streakDays: Math.max(1, currentStreak), today };
  if (lastActiveDate === today) return { streakDays: Math.max(1, currentStreak), today };

  const prev = new Date(`${lastActiveDate}T00:00:00Z`).getTime();
  const curr = new Date(`${today}T00:00:00Z`).getTime();
  const diffDays = Math.round((curr - prev) / 86_400_000);

  if (diffDays === 1) return { streakDays: currentStreak + 1, today };
  return { streakDays: 1, today };
}

export function classifyMasteryStatus(accuracyPercent: number): {
  label: string;
  tone: 'strong' | 'developing' | 'weak';
} {
  if (accuracyPercent >= 80) return { label: 'Strong', tone: 'strong' };
  if (accuracyPercent >= 62) return { label: 'Developing', tone: 'developing' };
  return { label: 'Needs Focus', tone: 'weak' };
}

export function sortWeakestFirst(topics: TopicMastery[]): TopicMastery[] {
  return [...topics].sort((a, b) => a.accuracyPercent - b.accuracyPercent);
}

export const BADGE_CATALOG: BadgeDefinition[] = [
  {
    id: 'first-exam',
    title: 'Arena Debut',
    description: 'Complete your first AI Exam Arena session.',
    criteria: '1 completed quiz',
    category: 'Arena',
  },
  {
    id: 'sharp-mind',
    title: 'Precision Scholar',
    description: 'Achieve 80% or higher overall accuracy across quizzes.',
    criteria: '≥80% avg accuracy',
    category: 'Mastery',
  },
  {
    id: 'streak-7',
    title: 'Week of Momentum',
    description: 'Maintain a 7-day learning streak.',
    criteria: '7-day streak',
    category: 'Consistency',
  },
  {
    id: 'polyglot-coder',
    title: 'Lab Builder',
    description: 'Submit and review code solutions in the AI Coding Lab.',
    criteria: '≥1 coding lab check',
    category: 'Coding',
  },
  {
    id: 'xp-2000',
    title: 'Dean’s Horizon',
    description: 'Accumulate 2,000 learning XP across modules.',
    criteria: '2,000 XP earned',
    category: 'Mastery',
  },
  {
    id: 'battle-victor',
    title: 'Duel Contender',
    description: 'Finish a live-paced Quiz Battle challenge.',
    criteria: '1 Quiz Battle',
    category: 'Arena',
  },
];

export function evaluateUnlockedBadges(
  profile: UserProfile,
  opts: { hadBattle?: boolean; codingCount?: number }
): string[] {
  const earned = new Set(profile.earnedBadges);
  if (profile.totalQuizzes >= 1) earned.add('first-exam');
  const avg =
    profile.totalAnsweredQuestions > 0
      ? Math.round((profile.totalCorrectAnswers / profile.totalAnsweredQuestions) * 100)
      : 0;
  if (profile.totalQuizzes >= 2 && avg >= 80) earned.add('sharp-mind');
  if (profile.streakDays >= 7 || profile.longestStreak >= 7) earned.add('streak-7');
  if ((opts.codingCount ?? 0) >= 1) earned.add('polyglot-coder');
  if (profile.xp >= 2000) earned.add('xp-2000');
  if (opts.hadBattle) earned.add('battle-victor');
  return Array.from(earned).slice(0, 30);
}

export function makeSafeId(raw: string): string {
  return (
    raw
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 120) || `id_${Date.now()}`
  );
}
