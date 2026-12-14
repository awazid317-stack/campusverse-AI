import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Lightbulb,
  Loader2,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type {
  AiStatusReport,
  CodeEvaluationResult,
  CodingLanguage,
  CodingProblem,
  CodingSubmission,
  Difficulty,
} from '../types';
import { ASSETS } from '../lib/demoSeed';
import { SafeImage } from '../components/SafeImage';
import { AiModeBanner } from '../components/AiModeBanner';

interface CodingLabViewProps {
  aiStatus: AiStatusReport | null;
  onRefreshAi: () => void;
  refreshingAi: boolean;
  submissions: CodingSubmission[];
  onRecordSubmission: (payload: {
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
  }) => Promise<void>;
}

const LANGUAGES: CodingLanguage[] = ['Python', 'C++', 'Java'];

export function CodingLabView({
  aiStatus,
  onRefreshAi,
  refreshingAi,
  submissions,
  onRecordSubmission,
}: CodingLabViewProps) {
  const [problems, setProblems] = useState<CodingProblem[]>([]);
  const [activeProblem, setActiveProblem] = useState<CodingProblem | null>(null);
  const [language, setLanguage] = useState<CodingLanguage>('Python');
  const [code, setCode] = useState('');
  const [genTopic, setGenTopic] = useState('Dynamic Programming');
  const [genDiff, setGenDiff] = useState<Difficulty>('Intermediate');

  const [loadingProblems, setLoadingProblems] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [hintLoading, setHintLoading] = useState(false);
  const [hintsShown, setHintsShown] = useState<string[]>([]);
  const [evaluation, setEvaluation] = useState<CodeEvaluationResult | null>(null);
  const [evalMode, setEvalMode] = useState<'live' | 'demo'>('demo');
  const [sandboxNote, setSandboxNote] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    async function loadStarter() {
      try {
        const res = await fetch('/api/coding/starter-problems');
        const data = await res.json();
        if (mounted && Array.isArray(data.problems) && data.problems.length > 0) {
          setProblems(data.problems);
          setActiveProblem(data.problems[0]);
          setCode(data.problems[0].starterCode.Python);
        }
      } finally {
        if (mounted) setLoadingProblems(false);
      }
    }
    loadStarter();
    return () => {
      mounted = false;
    };
  }, []);

  function selectProblem(p: CodingProblem) {
    setActiveProblem(p);
    setCode(p.starterCode[language]);
    setEvaluation(null);
    setHintsShown([]);
    setError(null);
  }

  function handleLanguageSwitch(lang: CodingLanguage) {
    setLanguage(lang);
    if (activeProblem) {
      setCode(activeProblem.starterCode[lang]);
    }
    setEvaluation(null);
  }

  async function handleGenerateProblem() {
    if (!genTopic.trim()) return;
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/generate-coding-problem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: genTopic.trim(),
          difficulty: genDiff,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate coding challenge.');
      const newProb = data.problem as CodingProblem;
      setProblems((prev) => [newProb, ...prev.slice(0, 5)]);
      setActiveProblem(newProb);
      setCode(newProb.starterCode[language]);
      setEvaluation(null);
      setHintsShown([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate problem.');
    } finally {
      setGenerating(false);
    }
  }

  async function handleRequestHint() {
    if (!activeProblem || hintsShown.length >= 3) return;
    setHintLoading(true);
    setError(null);
    const nextLevel = hintsShown.length + 1;
    try {
      const res = await fetch('/api/ai/coding-hint', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          problemTitle: activeProblem.title,
          problemDescription: activeProblem.description,
          language,
          code,
          hintLevel: nextLevel,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to fetch hint.');
      setHintsShown((prev) => [...prev, String(data.hint || activeProblem.hints[nextLevel - 1] || '')]);
    } catch {
      const fallback = activeProblem.hints[nextLevel - 1] || 'Trace the loop invariant on the smallest example.';
      setHintsShown((prev) => [...prev, fallback]);
    } finally {
      setHintLoading(false);
    }
  }

  async function handleEvaluate() {
    if (!activeProblem) return;
    if (code.trim().length < 5) {
      setError('Please write your solution before submitting for review.');
      return;
    }
    setEvaluating(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/evaluate-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          problem: activeProblem,
          language,
          code,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Evaluation failed.');
      const evalResult = data.evaluation as CodeEvaluationResult;
      setEvaluation(evalResult);
      setEvalMode(data.mode);
      setSandboxNote(data.sandboxNote || '');

      const xp = Math.max(40, evalResult.passedTests * 40);
      await onRecordSubmission({
        problemTitle: activeProblem.title,
        topic: activeProblem.topic,
        difficulty: activeProblem.difficulty,
        language,
        code,
        mode: data.mode,
        passedTests: evalResult.passedTests,
        totalTests: evalResult.totalTests,
        feedbackSummary: evalResult.summary,
        xpEarned: xp,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to evaluate code.');
    } finally {
      setEvaluating(false);
    }
  }

  return (
    <div className="space-y-6">
      <AiModeBanner
        status={aiStatus}
        onRefresh={onRefreshAi}
        refreshing={refreshingAi}
      />

      {/* Coding Lab Header */}
      <section className="relative rounded-2xl overflow-hidden border border-slate-800/80 min-h-[135px] flex items-end">
        <SafeImage
          src={ASSETS.codingBanner}
          alt="AI Coding Lab sapphire optical prism"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#060A14] via-[#060A14]/85 to-transparent"
          aria-hidden="true"
        />
        <div className="relative z-10 p-6 w-full flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-xs text-cyan-300 font-medium">
              <ShieldCheck className="w-3.5 h-3.5" />
              Safe Static AI Review · Arbitrary code is never executed on the server
            </div>
            <h2 className="font-display text-2xl font-bold text-white">AI Coding Lab</h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={genTopic}
              onChange={(e) => setGenTopic(e.target.value)}
              placeholder="New topic (e.g. Graphs)"
              className="px-3 py-2 rounded-xl bg-slate-950/90 border border-slate-700 text-xs text-white focus:outline-none focus:border-cyan-400"
            />
            <select
              value={genDiff}
              onChange={(e) => setGenDiff(e.target.value as Difficulty)}
              className="px-3 py-2 rounded-xl bg-slate-950/90 border border-slate-700 text-xs text-white focus:outline-none focus:border-cyan-400"
            >
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
            <button
              type="button"
              onClick={handleGenerateProblem}
              disabled={generating}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Generate Problem
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          {error}
        </div>
      )}

      {/* Problem Selector Strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {problems.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => selectProblem(p)}
            className={`px-3.5 py-2 rounded-xl text-xs font-medium border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activeProblem?.id === p.id
                ? 'bg-indigo-600/20 border-indigo-400 text-white'
                : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            {p.title} · {p.difficulty}
          </button>
        ))}
      </div>

      {loadingProblems || !activeProblem ? (
        <div className="glass-panel rounded-2xl p-12 flex items-center justify-center gap-2 text-sm text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading coding challenges…
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left: Problem Description & Hints */}
          <div className="xl:col-span-5 glass-panel rounded-2xl p-6 space-y-5">
            <div className="space-y-1.5">
              <p className="text-xs text-cyan-300 font-medium">
                {activeProblem.topic} · {activeProblem.difficulty} · {activeProblem.expectedComplexity}
              </p>
              <h3 className="font-display text-xl font-bold text-white">{activeProblem.title}</h3>
              <p className="text-sm text-slate-300 leading-relaxed pt-1">
                {activeProblem.description}
              </p>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-slate-400">Constraints</h4>
              <ul className="space-y-1 text-xs font-mono text-slate-300 list-disc pl-4">
                {activeProblem.constraints.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-semibold text-slate-400">Examples</h4>
              {activeProblem.examples.map((ex, i) => (
                <div
                  key={i}
                  className="rounded-xl bg-slate-950/75 border border-slate-800/80 p-3.5 text-xs font-mono space-y-1"
                >
                  <p className="text-slate-300">
                    <span className="text-slate-500">Input: </span>
                    {ex.input}
                  </p>
                  <p className="text-emerald-300">
                    <span className="text-slate-500">Output: </span>
                    {ex.expectedOutput}
                  </p>
                  {ex.explanation && (
                    <p className="text-slate-400 font-sans pt-1">{ex.explanation}</p>
                  )}
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-slate-800/80 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">
                  Progressive Hints ({hintsShown.length}/3)
                </span>
                <button
                  type="button"
                  onClick={handleRequestHint}
                  disabled={hintLoading || hintsShown.length >= 3}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-200 text-xs font-medium cursor-pointer disabled:opacity-45"
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  {hintLoading ? 'Thinking…' : 'Get Hint'}
                </button>
              </div>
              {hintsShown.map((h, i) => (
                <div
                  key={i}
                  className="rounded-xl bg-amber-500/8 border border-amber-500/20 p-3 text-xs text-amber-100 leading-relaxed"
                >
                  <strong className="font-semibold">Hint {i + 1}: </strong>
                  {h}
                </div>
              ))}
            </div>
          </div>

          {/* Right: Code Editor & Evaluation Output */}
          <div className="xl:col-span-7 space-y-5">
            <div className="glass-panel rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-950 border border-slate-800">
                  {LANGUAGES.map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => handleLanguageSwitch(lang)}
                      className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                        language === lang
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {lang}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCode(activeProblem.starterCode[language])}
                    className="px-3 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white hover:bg-white/5 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset
                  </button>
                  <button
                    type="button"
                    onClick={handleEvaluate}
                    disabled={evaluating}
                    className="px-4 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {evaluating ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    {evaluating ? 'Reviewing…' : 'Evaluate Solution'}
                  </button>
                </div>
              </div>

              <textarea
                value={code}
                onChange={(e) => setCode(e.target.value)}
                spellCheck={false}
                rows={15}
                aria-label={`${language} code editor`}
                className="w-full p-5 bg-[#050912] text-slate-100 font-mono text-xs sm:text-sm leading-relaxed focus:outline-none resize-y"
              />
            </div>

            {/* Evaluation Results */}
            {evaluation && (
              <div className="glass-panel rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-400">
                      {sandboxNote || 'Static review'} · {evalMode === 'live' ? 'Live Gemma 4' : 'Demo Mode'}
                    </p>
                    <h4 className="font-display text-lg font-bold text-white mt-0.5">
                      {evaluation.overallStatus} — {evaluation.passedTests}/{evaluation.totalTests} test cases matched
                    </h4>
                  </div>
                  <div className="text-right text-xs font-mono text-cyan-300 tabular-nums">
                    <p>Time: {evaluation.complexity.time}</p>
                    <p className="text-slate-400">Space: {evaluation.complexity.space}</p>
                  </div>
                </div>

                <p className="text-sm text-slate-300 leading-relaxed">{evaluation.summary}</p>

                <div className="space-y-2">
                  {evaluation.testResults.map((t) => (
                    <div
                      key={t.caseNumber}
                      className="rounded-xl bg-slate-950/75 border border-slate-800/80 p-3 text-xs flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1 font-mono min-w-0">
                        <p className="text-slate-300 truncate">
                          Case {t.caseNumber}: {t.input}
                        </p>
                        <p className="text-slate-400">
                          Expected {t.expected} · Estimate {t.actualEstimate}
                        </p>
                        <p className="font-sans text-slate-400">{t.note}</p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 font-semibold shrink-0 ${
                          t.passed ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {t.passed ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" /> Pass
                          </>
                        ) : (
                          <>
                            <XCircle className="w-3.5 h-3.5" /> Review
                          </>
                        )}
                      </span>
                    </div>
                  ))}
                </div>

                {evaluation.errorExplanations.length > 0 && (
                  <div className="space-y-1.5">
                    <h5 className="text-xs font-semibold text-rose-300">Error Explanations</h5>
                    <ul className="list-disc pl-4 text-xs text-slate-300 space-y-1">
                      {evaluation.errorExplanations.map((e, i) => (
                        <li key={i}>{e}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {evaluation.suggestions.length > 0 && (
                  <div className="space-y-1.5">
                    <h5 className="text-xs font-semibold text-cyan-300">Improvement Suggestions</h5>
                    <ul className="list-disc pl-4 text-xs text-slate-300 space-y-1">
                      {evaluation.suggestions.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* Recent Coding Submissions */}
            {submissions.length > 0 && (
              <div className="glass-panel rounded-2xl p-5 space-y-3">
                <h4 className="font-display text-sm font-semibold text-white">
                  Recent Lab Submissions
                </h4>
                <div className="divide-y divide-slate-800/70 text-xs">
                  {submissions.slice(0, 4).map((sub) => (
                    <div key={sub.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-slate-200 font-medium truncate">{sub.problemTitle}</p>
                        <p className="text-slate-500">
                          {sub.language} · {sub.passedTests}/{sub.totalTests} cases ·{' '}
                          {sub.mode === 'live' ? 'Live' : 'Demo'}
                        </p>
                      </div>
                      <span className="font-mono text-emerald-400 tabular-nums shrink-0">
                        +{sub.xpEarned} XP
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
