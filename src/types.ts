export type NavSection =
  | 'dashboard'
  | 'arena'
  | 'adaptive'
  | 'coding'
  | 'assistant'
  | 'gamification'
  | 'analytics'
  | 'profile';

export type Difficulty = 'Beginner' | 'Intermediate' | 'Advanced';

export type QuestionFormat =
  | 'MCQ'
  | 'Coding'
  | 'Short Answer'
  | 'Conceptual'
  | 'Numerical'
  | 'Mixed';

export type CodingLanguage = 'Python' | 'C++' | 'Java';

export type GemmaModelId = 'gemma-4-31b-it' | 'gemma-4-26b-a4b-it';

export interface AiModelInfo {
  id: GemmaModelId;
  label: string;
  architecture: string;
  available: boolean;
  error?: string;
}

export interface AiStatusReport {
  apiKeyConfigured: boolean;
  defaultModel: GemmaModelId;
  activeModel: GemmaModelId | null;
  available: boolean;
  mode: 'live' | 'demo';
  checkedAt: string;
  latencyMs: number | null;
  reason: string;
  models: AiModelInfo[];
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  major: string;
  year: string;
  photoURL?: string;
  role: 'student' | 'admin';
  xp: number;
  level: number;
  streakDays: number;
  longestStreak: number;
  lastActiveDate: string;
  completedChallenges: number;
  totalTimeMinutes: number;
  totalQuizzes: number;
  totalCorrectAnswers: number;
  totalAnsweredQuestions: number;
  earnedBadges: string[];
  dailyChallengesCompleted: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  major: string;
  xp: number;
  weeklyXp: number;
  level: number;
  streakDays: number;
  avgScore: number;
  quizzesCompleted: number;
  isSample?: boolean;
  updatedAt?: unknown;
}

export interface QuizQuestion {
  id: string;
  type: 'MCQ' | 'Coding' | 'Short Answer' | 'Conceptual' | 'Numerical';
  question: string;
  options?: string[];
  correctAnswer: string;
  explanation: string;
  topic: string;
  difficulty: Difficulty;
  codeSnippet?: string;
  expectedUnits?: string;
  keyPoints?: string[];
}

export interface GeneratedQuiz {
  title: string;
  subject: string;
  topic: string;
  difficulty: Difficulty;
  questions: QuizQuestion[];
}

export interface QuizAttempt {
  id: string;
  userId: string;
  subject: string;
  topic: string;
  difficulty: Difficulty;
  format: string;
  mode: 'live' | 'demo';
  modelId: string;
  totalQuestions: number;
  correctCount: number;
  scorePercent: number;
  xpEarned: number;
  durationSeconds: number;
  isBattle: boolean;
  createdAtMs: number;
}

export interface TopicMastery {
  id: string;
  userId: string;
  subject: string;
  topic: string;
  attempts: number;
  totalQuestions: number;
  totalCorrect: number;
  accuracyPercent: number;
  previousAccuracy: number;
  recommendedDifficulty: Difficulty;
  updatedAtMs: number;
}

export interface CodingTestCase {
  input: string;
  expectedOutput: string;
  explanation?: string;
}

export interface CodingProblem {
  id: string;
  title: string;
  topic: string;
  difficulty: Difficulty;
  description: string;
  constraints: string[];
  examples: CodingTestCase[];
  hiddenTests: CodingTestCase[];
  starterCode: Record<CodingLanguage, string>;
  hints: string[];
  expectedComplexity: string;
}

export interface CodeEvaluationResult {
  overallStatus: 'Accepted' | 'Partial' | 'Needs Work' | 'Syntax Issue';
  passedTests: number;
  totalTests: number;
  summary: string;
  errorExplanations: string[];
  complexity: {
    time: string;
    space: string;
  };
  testResults: Array<{
    caseNumber: number;
    input: string;
    expected: string;
    actualEstimate: string;
    passed: boolean;
    note: string;
  }>;
  suggestions: string[];
}

export interface CodingSubmission {
  id: string;
  userId: string;
  problemTitle: string;
  topic: string;
  difficulty: Difficulty;
  language: CodingLanguage;
  code: string;
  mode: 'live' | 'demo';
  passedTests: number;
  totalTests: number;
  feedbackSummary: string;
  xpEarned: number;
  createdAtMs: number;
}

export type CampusDocCategory =
  | 'Facilities'
  | 'Academics'
  | 'Events'
  | 'Student Services'
  | 'Clubs'
  | 'Procedures';

export interface CampusDocument {
  id: string;
  title: string;
  category: CampusDocCategory;
  content: string;
  sourceRef: string;
  uploadedBy: string;
  verified: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ActivityEvent {
  id: string;
  userId: string;
  type: 'quiz' | 'coding' | 'battle' | 'challenge' | 'badge';
  title: string;
  detail: string;
  xpDelta: number;
  createdAtMs: number;
}

export interface ArenaPreset {
  subject: string;
  topic: string;
  difficulty: Difficulty;
  format?: QuestionFormat;
  questionCount?: number;
  autoBattle?: boolean;
}

export interface BadgeDefinition {
  id: string;
  title: string;
  description: string;
  criteria: string;
  category: 'Mastery' | 'Consistency' | 'Coding' | 'Arena';
}

export interface DailyChallenge {
  id: string;
  title: string;
  description: string;
  xpReward: number;
  targetSection: NavSection;
  preset?: ArenaPreset;
}
