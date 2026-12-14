import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type {
  AiStatusReport,
  ArenaPreset,
  Difficulty,
  GemmaModelId,
  GeneratedQuiz,
  QuestionFormat,
  QuizAttempt,
  QuizQuestion,
} from '../types';
import { ASSETS } from '../lib/demoSeed';
import { SafeImage } from '../components/SafeImage';
import { AiModeBanner } from '../components/AiModeBanner';

interface GradedItem {
  question: QuizQuestion;
  studentAnswer: string;
  isCorrect: boolean;
  score: number;
  feedback: string;
  keyConceptsMissed?: string[];
}

interface ExamArenaViewProps {
  aiStatus: AiStatusReport | null;
  onRefreshAi: () => void;
  refreshingAi: boolean;
  preset: ArenaPreset | null;
  onClearPreset: () => void;
  attempts: QuizAttempt[];
  onCompleteQuiz: (payload: {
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

const SUBJECT_PRESETS = [
  'Data Structures & Algorithms',
  'Machine Learning',
  'Operating Systems',
  'Database Systems',
  'Computer Networks',
  'Linear Algebra & Calculus',
];

const FORMATS: QuestionFormat[] = [
  'MCQ',
  'Mixed',
  'Short Answer',
  'Conceptual',
  'Numerical',
  'Coding',
];

export function ExamArenaView({
  aiStatus,
  onRefreshAi,
  refreshingAi,
  preset,
  onClearPreset,
  attempts,
  onCompleteQuiz,
}: ExamArenaViewProps) {
  const [subject, setSubject] = useState('Data Structures & Algorithms');
  const [topic, setTopic] = useState('Graph Algorithms');
  const [difficulty, setDifficulty] = useState<Difficulty>('Intermediate');
  const [questionCount, setQuestionCount] = useState(5);
  const [format, setFormat] = useState<QuestionFormat>('MCQ');
  const [modelId, setModelId] = useState<GemmaModelId>('gemma-4-31b-it');
  const [timedMode, setTimedMode] = useState(true);

  const [generating, setGenerating] = useState(false);
  const [grading, setGrading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [sessionMode, setSessionMode] = useState<'live' | 'demo'>('demo');
  const [sessionModel, setSessionModel] = useState<string>('gemma-4-31b-it');

  const [activeQuiz, setActiveQuiz] = useState<GeneratedQuiz | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [startedAt, setStartedAt] = useState(0);
  const [results, setResults] = useState<GradedItem[] | null>(null);
  const [savingResult, setSavingResult] = useState(false);

  useEffect(() => {
    if (preset) {
      setSubject(preset.subject);
      setTopic(preset.topic);
      setDifficulty(preset.difficulty);
      if (preset.format) setFormat(preset.format);
      if (preset.questionCount) setQuestionCount(preset.questionCount);
      onClearPreset();
    }
  }, [preset, onClearPreset]);

  useEffect(() => {
    if (!activeQuiz || results || !timedMode) return;
    if (secondsLeft <= 0) return;
    const t = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(t);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [activeQuiz, results, timedMode, secondsLeft]);

  async function handleGenerate(e?: FormEvent) {
    if (e) e.preventDefault();
    setError(null);
    setSessionNotice(null);

    if (subject.trim().length < 2 || topic.trim().length < 2) {
      setError('Please enter both a valid subject and topic (at least 2 characters).');
      return;
    }

    setGenerating(true);
    try {
      const res = await fetch('/api/ai/generate-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: subject.trim(),
          topic: topic.trim(),
          difficulty,
          questionCount,
          format,
          modelId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate assessment.');
      }
      setActiveQuiz(data.quiz as GeneratedQuiz);
      setSessionMode(data.mode);
      setSessionModel(data.modelId);
      setSessionNotice(data.fallbackReason || null);
      setAnswers({});
      setResults(null);
      setCurrentIdx(0);
      setSecondsLeft(data.quiz.questions.length * 60);
      setStartedAt(Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach assessment API.');
    } finally {
      setGenerating(false);
    }
  }

  async function handleSubmitQuiz() {
    if (!activeQuiz) return;
    setGrading(true);
    setError(null);

    try {
      const graded: GradedItem[] = [];
      for (const q of activeQuiz.questions) {
        const studentAns = (answers[q.id] ?? '').trim();
        if (q.type === 'MCQ') {
          const isCorrect =
            studentAns.toLowerCase() === q.correctAnswer.trim().toLowerCase();
          graded.push({
            question: q,
            studentAnswer: studentAns,
            isCorrect,
            score: isCorrect ? 100 : 0,
            feedback: isCorrect ? 'Correct option selected.' : `Correct answer: ${q.correctAnswer}`,
          });
        } else {
          const res = await fetch('/api/ai/grade-answer', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              question: q.question,
              questionType: q.type,
              expectedAnswer: q.correctAnswer,
              studentAnswer: studentAns,
              keyPoints: q.keyPoints,
              modelId,
            }),
          });
          const data = await res.json();
          if (res.ok && data.result) {
            graded.push({
              question: q,
              studentAnswer: studentAns,
              isCorrect: Boolean(data.result.isCorrect),
              score: Number(data.result.score ?? 0),
              feedback: String(data.result.feedback ?? ''),
              keyConceptsMissed: Array.isArray(data.result.keyConceptsMissed)
                ? data.result.keyConceptsMissed
                : [],
            });
          } else {
            const match =
              studentAns.length > 0 &&
              studentAns.toLowerCase() === q.correctAnswer.trim().toLowerCase();
            graded.push({
              question: q,
              studentAnswer: studentAns,
              isCorrect: match,
              score: match ? 100 : 0,
              feedback: `Expected: ${q.correctAnswer}`,
            });
          }
        }
      }

      setResults(graded);
      const correctCount = graded.filter((g) => g.isCorrect).length;
      const durationSeconds = Math.max(10, Math.round((Date.now() - startedAt) / 1000));
      const diffBonus = difficulty === 'Advanced' ? 40 : difficulty === 'Intermediate' ? 25 : 15;
      const xpEarned = correctCount * 35 + diffBonus;

      setSavingResult(true);
      await onCompleteQuiz({
        subject: activeQuiz.subject,
        topic: activeQuiz.topic,
        difficulty: activeQuiz.difficulty,
        format,
        mode: sessionMode,
        modelId: sessionModel,
        totalQuestions: activeQuiz.questions.length,
        correctCount,
        durationSeconds,
        isBattle: false,
        xpEarned,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to grade submission.');
    } finally {
      setGrading(false);
      setSavingResult(false);
    }
  }

  function handleRetryIncorrect() {
    if (!activeQuiz || !results) return;
    const missed = results.filter((r) => !r.isCorrect).map((r) => r.question);
    if (missed.length === 0) return;
    setActiveQuiz({
      ...activeQuiz,
      title: `Retry Weak Items · ${activeQuiz.topic}`,
      questions: missed,
    });
    setAnswers({});
    setResults(null);
    setCurrentIdx(0);
    setSecondsLeft(missed.length * 60);
    setStartedAt(Date.now());
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const currentQ = activeQuiz?.questions[currentIdx];

  return (
    <div className="space-y-6">
      <AiModeBanner
        status={aiStatus}
        onRefresh={onRefreshAi}
        refreshing={refreshingAi}
        customNotice={sessionNotice}
      />

      {/* Arena Banner */}
      <section className="relative rounded-2xl overflow-hidden border border-slate-800/80 min-h-[150px] flex items-end">
        <SafeImage
          src={ASSETS.arenaBanner}
          alt="AI Exam Arena geometric knowledge sculpture"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#060A14] via-[#060A14]/82 to-transparent"
          aria-hidden="true"
        />
        <div className="relative z-10 p-6 sm:p-7 max-w-2xl space-y-1.5">
          <p className="text-xs font-medium text-cyan-300">
            Structured JSON Schema Validated · Timed Practice · Retry Weak Questions
          </p>
          <h2 className="font-display text-2xl font-bold text-white">AI Exam Arena</h2>
          <p className="text-sm text-slate-300">
            Generate MCQs, coding prompts, short-answer, conceptual, or numerical assessments tailored
            to your exact topic and difficulty tier.
          </p>
        </div>
      </section>

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3.5 flex items-start gap-2.5 text-sm text-rose-200">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Configuration Mode */}
      {!activeQuiz && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <form onSubmit={handleGenerate} className="xl:col-span-2 glass-panel rounded-2xl p-6 space-y-5">
            <h3 className="font-display text-lg font-semibold text-white">Configure Assessment</h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">Subject</label>
                <input
                  type="text"
                  list="subject-options"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/75 border border-slate-800 text-sm text-white focus:outline-none focus:border-indigo-500"
                  placeholder="e.g. Data Structures & Algorithms"
                />
                <datalist id="subject-options">
                  {SUBJECT_PRESETS.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">Topic</label>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/75 border border-slate-800 text-sm text-white focus:outline-none focus:border-indigo-500"
                  placeholder="e.g. Graph Algorithms"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <span className="block text-xs font-medium text-slate-400 mb-1.5">Difficulty</span>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-950/80 border border-slate-800">
                  {(['Beginner', 'Intermediate', 'Advanced'] as Difficulty[]).map((level) => (
                    <button
                      key={level}
                      type="button"
                      onClick={() => setDifficulty(level)}
                      className={`py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                        difficulty === level
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {level}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Questions ({questionCount})
                </label>
                <input
                  type="range"
                  min={1}
                  max={10}
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                  className="w-full accent-cyan-400 mt-2.5 cursor-pointer"
                />
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-400 mb-1.5">Question Format</span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {FORMATS.map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFormat(f)}
                    className={`py-2 px-3 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                      format === f
                        ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-200'
                        : 'bg-slate-950/50 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Gemma 4 Model Variant
                </label>
                <select
                  value={modelId}
                  onChange={(e) => setModelId(e.target.value as GemmaModelId)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/75 border border-slate-800 text-sm text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="gemma-4-31b-it">gemma-4-31b-it (Dense · Default)</option>
                  <option value="gemma-4-26b-a4b-it">gemma-4-26b-a4b-it (MoE · Fast)</option>
                </select>
              </div>
              <div className="flex items-end">
                <label className="w-full flex items-center justify-between px-4 py-2.5 rounded-xl bg-slate-950/60 border border-slate-800 text-sm text-slate-200 cursor-pointer">
                  <span>Enable countdown timer</span>
                  <input
                    type="checkbox"
                    checked={timedMode}
                    onChange={(e) => setTimedMode(e.target.checked)}
                    className="w-4 h-4 accent-indigo-500"
                  />
                </label>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={generating}
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Generating validated quiz…
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Generate Assessment
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Quiz History Panel */}
          <aside className="glass-panel rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-white">Recent Exam History</h3>
            {attempts.length === 0 ? (
              <p className="text-xs text-slate-400 py-6">
                Completed exams will automatically save here and update your Adaptive Engine.
              </p>
            ) : (
              <div className="divide-y divide-slate-800/80 max-h-[380px] overflow-y-auto pr-1">
                {attempts.slice(0, 8).map((att) => (
                  <div key={att.id} className="py-3 first:pt-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-white truncate">{att.topic}</p>
                      <span
                        className={`text-xs font-mono font-semibold tabular-nums ${
                          att.scorePercent >= 80
                            ? 'text-emerald-400'
                            : att.scorePercent >= 60
                              ? 'text-amber-300'
                              : 'text-rose-400'
                        }`}
                      >
                        {att.scorePercent}%
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 tabular-nums">
                      {att.difficulty} · {att.correctCount}/{att.totalQuestions} ·{' '}
                      {att.mode === 'live' ? 'Live' : 'Demo'}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Active Quiz Runner */}
      {activeQuiz && !results && currentQ && (
        <div className="glass-panel rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
            <div>
              <p className="text-xs text-cyan-300 font-medium">
                {activeQuiz.subject} · {activeQuiz.difficulty} ·{' '}
                {sessionMode === 'live' ? `Live ${sessionModel}` : 'Demo Mode'}
              </p>
              <h3 className="font-display text-xl font-semibold text-white mt-0.5">
                {activeQuiz.title}
              </h3>
            </div>

            <div className="flex items-center gap-4">
              {timedMode && (
                <div
                  className={`flex items-center gap-2 font-mono text-sm tabular-nums px-3.5 py-1.5 rounded-lg border ${
                    secondsLeft < 60
                      ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                      : 'bg-slate-900 border-slate-700 text-slate-200'
                  }`}
                >
                  <Clock className="w-4 h-4" />
                  {mm}:{ss}
                </div>
              )}
              <span className="text-xs font-mono text-slate-400 tabular-nums">
                Question {currentIdx + 1} / {activeQuiz.questions.length}
              </span>
            </div>
          </div>

          <div className="space-y-5">
            <div className="space-y-2">
              <p className="text-xs text-slate-400">
                {currentQ.type} · {currentQ.topic}
              </p>
              <p className="text-base sm:text-lg font-medium text-white leading-relaxed">
                {currentQ.question}
              </p>
              {currentQ.codeSnippet && (
                <pre className="mt-3 p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-cyan-200 overflow-x-auto">
                  {currentQ.codeSnippet}
                </pre>
              )}
            </div>

            {currentQ.type === 'MCQ' && currentQ.options ? (
              <div className="grid grid-cols-1 gap-2.5">
                {currentQ.options.map((opt, oi) => {
                  const selected = answers[currentQ.id] === opt;
                  return (
                    <button
                      key={`${currentQ.id}_${oi}`}
                      type="button"
                      onClick={() =>
                        setAnswers((prev) => ({ ...prev, [currentQ.id]: opt }))
                      }
                      className={`text-left p-4 rounded-xl border transition-colors cursor-pointer flex items-start gap-3 ${
                        selected
                          ? 'bg-indigo-600/20 border-indigo-400 text-white'
                          : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
                      }`}
                    >
                      <span className="font-mono text-xs text-slate-400 mt-0.5 shrink-0">
                        {String.fromCharCode(65 + oi)}.
                      </span>
                      <span className="text-sm">{opt}</span>
                    </button>
                  );
                })}
              </div>
            ) : currentQ.type === 'Numerical' ? (
              <div className="max-w-sm space-y-1.5">
                <label className="text-xs text-slate-400 block">
                  Your numeric answer{currentQ.expectedUnits ? ` (${currentQ.expectedUnits})` : ''}
                </label>
                <input
                  type="text"
                  value={answers[currentQ.id] ?? ''}
                  onChange={(e) =>
                    setAnswers((prev) => ({ ...prev, [currentQ.id]: e.target.value }))
                  }
                  placeholder="Enter numeric value…"
                  className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-800 font-mono text-sm text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <label className="text-xs text-slate-400 block">
                  {currentQ.type === 'Coding' ? 'Your code / pseudocode solution' : 'Your response'}
                </label>
                <textarea
                  rows={currentQ.type === 'Coding' ? 7 : 4}
                  value={answers[currentQ.id] ?? ''}
                  onChange={(e) =>
                    setAnswers((prev) => ({ ...prev, [currentQ.id]: e.target.value }))
                  }
                  placeholder={
                    currentQ.type === 'Coding'
                      ? 'Write your clean solution here…'
                      : 'Explain your reasoning clearly…'
                  }
                  className={`w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-indigo-500 ${
                    currentQ.type === 'Coding' ? 'font-mono text-xs leading-relaxed' : ''
                  }`}
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-800/80">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveQuiz(null)}
                className="px-4 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-white/5 cursor-pointer"
              >
                Exit Quiz
              </button>
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                className="px-4 py-2 rounded-xl border border-slate-800 text-xs font-medium text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
            </div>

            {currentIdx < activeQuiz.questions.length - 1 ? (
              <button
                type="button"
                onClick={() =>
                  setCurrentIdx((i) => Math.min(activeQuiz.questions.length - 1, i + 1))
                }
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold cursor-pointer"
              >
                Next Question
              </button>
            ) : (
              <button
                type="button"
                disabled={grading}
                onClick={handleSubmitQuiz}
                className="px-6 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {grading && <Loader2 className="w-4 h-4 animate-spin" />}
                {grading ? 'Grading Answers…' : 'Submit & Review'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Results & Detailed Explanations */}
      {activeQuiz && results && (
        <div className="space-y-6">
          <div className="glass-panel rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-cyan-300">
                Completed · {sessionMode === 'live' ? `Live ${sessionModel}` : 'Demo Mode'}
                {savingResult ? ' · Saving progress…' : ' · Saved'}
              </p>
              <h3 className="font-display text-2xl font-bold text-white tabular-nums">
                Score: {Math.round((results.filter((r) => r.isCorrect).length / results.length) * 100)}%
                {' '}({results.filter((r) => r.isCorrect).length}/{results.length} Correct)
              </h3>
              <p className="text-sm text-slate-400">
                Review each explanation below, then retry any missed concepts to accelerate mastery.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              {results.some((r) => !r.isCorrect) && (
                <button
                  type="button"
                  onClick={handleRetryIncorrect}
                  className="px-4 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-200 text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Retry Incorrect ({results.filter((r) => !r.isCorrect).length})
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setActiveQuiz(null);
                  setResults(null);
                }}
                className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold cursor-pointer"
              >
                New Assessment
              </button>
            </div>
          </div>

          <div className="space-y-4">
            {results.map((item, idx) => (
              <div key={item.question.id} className="glass-panel rounded-2xl p-6 space-y-3">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs text-slate-400">
                      Question {idx + 1} · {item.question.type}
                    </p>
                    <p className="text-sm sm:text-base font-medium text-white">
                      {item.question.question}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 ${
                      item.isCorrect ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {item.isCorrect ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        Correct
                      </>
                    ) : (
                      <>
                        <XCircle className="w-4 h-4" />
                        Incorrect
                      </>
                    )}
                  </span>
                </div>

                <div className="text-xs space-y-1 text-slate-300 pt-1">
                  <p>
                    <span className="text-slate-500">Your answer: </span>
                    {item.studentAnswer || '(no answer)'}
                  </p>
                  <p>
                    <span className="text-slate-500">Correct answer: </span>
                    <span className="text-emerald-300">{item.question.correctAnswer}</span>
                  </p>
                  <p className="text-slate-400 pt-1 leading-relaxed">
                    <span className="text-slate-300 font-medium">Explanation: </span>
                    {item.question.explanation}
                  </p>
                  {item.feedback && (
                    <p className="text-cyan-200/90 pt-0.5">
                      <span className="font-medium">Feedback: </span>
                      {item.feedback}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
