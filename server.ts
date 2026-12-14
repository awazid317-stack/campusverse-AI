import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  AdaptivePlanRequestSchema,
  CampusAssistantRequestSchema,
  CodingHintRequestSchema,
  EvaluateCodeRequestSchema,
  GenerateCodingRequestSchema,
  GenerateQuizRequestSchema,
  GradeAnswerRequestSchema,
} from './server/schemas.ts';
import {
  buildDemoCodeEvaluation,
  buildDemoCodingProblem,
  buildDemoCodingProblems,
  buildDemoQuiz,
} from './server/demoEngine.ts';
import {
  answerCampusQuestionWithGemma4,
  evaluateCodeWithGemma4,
  extractErrorMessage,
  generateAdaptiveCoachSummary,
  generateCodingHintWithGemma4,
  generateCodingProblemWithGemma4,
  generateQuizWithGemma4,
  getPreferredModel,
  gradeAnswerWithGemma4,
  verifyGemma4Availability,
} from './server/gemmaService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

app.use(express.json({ limit: '1mb' }));

// Health endpoint
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'campusverse-ai', timestamp: new Date().toISOString() });
});

// Verify Gemma 4 availability explicitly against Google AI Studio API
app.get('/api/ai/status', async (req, res) => {
  try {
    const forceRefresh = req.query.refresh === '1';
    const status = await verifyGemma4Availability(forceRefresh);
    res.json(status);
  } catch (err) {
    const info = extractErrorMessage(err);
    res.status(500).json({ error: info.message });
  }
});

// Curated starter coding problems (always safe & available)
app.get('/api/coding/starter-problems', (_req, res) => {
  res.json({ problems: buildDemoCodingProblems() });
});

// Generate structured exam arena quiz via Gemma 4 (with transparent Demo Mode fallback)
app.post('/api/ai/generate-quiz', async (req, res) => {
  const parsed = GenerateQuizRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid quiz request', issues: parsed.error.issues });
    return;
  }

  const preferred = getPreferredModel(parsed.data.modelId);
  const status = await verifyGemma4Availability(false);
  const modelToUse = status.available ? (status.models.find((m) => m.id === preferred && m.available)?.id ?? status.activeModel!) : preferred;

  if (status.available) {
    try {
      const { quiz, usedModel } = await generateQuizWithGemma4({
        ...parsed.data,
        modelId: modelToUse,
      });
      res.json({
        mode: 'live',
        modelId: usedModel,
        quiz,
      });
      return;
    } catch (err) {
      const info = extractErrorMessage(err);
      const demoQuiz = buildDemoQuiz(parsed.data);
      res.json({
        mode: 'demo',
        modelId: modelToUse,
        fallbackReason: `Live Gemma 4 call failed (${info.message}). Showing clearly labelled Demo Mode questions.`,
        quiz: demoQuiz,
      });
      return;
    }
  }

  const demoQuiz = buildDemoQuiz(parsed.data);
  res.json({
    mode: 'demo',
    modelId: modelToUse,
    fallbackReason: status.reason,
    quiz: demoQuiz,
  });
});

// Grade open-ended Short Answer / Conceptual / Numerical / Coding quiz items
app.post('/api/ai/grade-answer', async (req, res) => {
  const parsed = GradeAnswerRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid grading request', issues: parsed.error.issues });
    return;
  }

  const { questionType, expectedAnswer, studentAnswer, keyPoints } = parsed.data;
  const cleanStudent = studentAnswer.trim();

  // Exact numerical check works deterministically
  if (questionType === 'Numerical') {
    const expNum = Number(expectedAnswer.replace(/[^0-9.\-]/g, ''));
    const stuNum = Number(cleanStudent.replace(/[^0-9.\-]/g, ''));
    if (cleanStudent.length > 0 && Number.isFinite(expNum) && Number.isFinite(stuNum)) {
      const diff = Math.abs(expNum - stuNum);
      const tol = Math.max(0.05, Math.abs(expNum) * 0.02);
      const isCorrect = diff <= tol;
      res.json({
        mode: 'live',
        modelId: 'deterministic-numeric',
        result: {
          isCorrect,
          score: isCorrect ? 100 : 0,
          feedback: isCorrect
            ? `Exact match! Your answer (${cleanStudent}) aligns with the expected value (${expectedAnswer}).`
            : `Expected approximately ${expectedAnswer}, received ${cleanStudent}. Review the calculation steps in the explanation.`,
          keyConceptsMissed: isCorrect ? [] : ['Numerical derivation accuracy'],
        },
      });
      return;
    }
  }

  const status = await verifyGemma4Availability(false);
  const preferred = getPreferredModel(parsed.data.modelId);
  const modelToUse = status.available ? (status.models.find((m) => m.id === preferred && m.available)?.id ?? status.activeModel!) : preferred;

  if (status.available && cleanStudent.length > 0) {
    try {
      const result = await gradeAnswerWithGemma4({
        ...parsed.data,
        modelId: modelToUse,
      });
      res.json({ mode: 'live', modelId: modelToUse, result });
      return;
    } catch {
      // Fall through to transparent heuristic demo check
    }
  }

  const lower = cleanStudent.toLowerCase();
  const points = (keyPoints && keyPoints.length > 0 ? keyPoints : expectedAnswer.toLowerCase().split(/\W+/).filter((w) => w.length > 5).slice(0, 5));
  const matched = points.filter((kp) => lower.includes(kp.toLowerCase()));
  const missed = points.filter((kp) => !lower.includes(kp.toLowerCase()));
  const ratio = points.length > 0 ? matched.length / points.length : (cleanStudent.length > 15 ? 0.7 : 0);
  const score = cleanStudent.length === 0 ? 0 : Math.min(100, Math.round(ratio * 100));

  res.json({
    mode: 'demo',
    modelId: modelToUse,
    fallbackReason: status.available ? 'Fallback rubric match used' : status.reason,
    result: {
      isCorrect: score >= 50,
      score,
      feedback:
        cleanStudent.length === 0
          ? 'No answer submitted. Review the model explanation to strengthen this concept.'
          : `Demo Rubric Match: Covered ${matched.length} of ${points.length} core keyword concepts.`,
      keyConceptsMissed: missed.slice(0, 4),
    },
  });
});

// Generate a coding lab challenge
app.post('/api/ai/generate-coding-problem', async (req, res) => {
  const parsed = GenerateCodingRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid coding problem request', issues: parsed.error.issues });
    return;
  }

  const status = await verifyGemma4Availability(false);
  const preferred = getPreferredModel(parsed.data.modelId);
  const modelToUse = status.available ? (status.models.find((m) => m.id === preferred && m.available)?.id ?? status.activeModel!) : preferred;

  if (status.available) {
    try {
      const problem = await generateCodingProblemWithGemma4({
        ...parsed.data,
        modelId: modelToUse,
      });
      res.json({ mode: 'live', modelId: modelToUse, problem });
      return;
    } catch (err) {
      const info = extractErrorMessage(err);
      res.json({
        mode: 'demo',
        modelId: modelToUse,
        fallbackReason: `Live Gemma 4 call failed (${info.message}). Showing Demo Mode coding lab challenge.`,
        problem: buildDemoCodingProblem(parsed.data.topic, parsed.data.difficulty),
      });
      return;
    }
  }

  res.json({
    mode: 'demo',
    modelId: modelToUse,
    fallbackReason: status.reason,
    problem: buildDemoCodingProblem(parsed.data.topic, parsed.data.difficulty),
  });
});

// Safe static evaluation — NEVER executes arbitrary student code on the server
app.post('/api/ai/evaluate-code', async (req, res) => {
  const parsed = EvaluateCodeRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid code evaluation payload', issues: parsed.error.issues });
    return;
  }

  const status = await verifyGemma4Availability(false);
  const preferred = getPreferredModel(parsed.data.modelId);
  const modelToUse = status.available ? (status.models.find((m) => m.id === preferred && m.available)?.id ?? status.activeModel!) : preferred;

  if (status.available) {
    try {
      const evaluation = await evaluateCodeWithGemma4({
        ...parsed.data,
        modelId: modelToUse,
      });
      res.json({
        mode: 'live',
        modelId: modelToUse,
        sandboxNote: 'Static AI dry-run evaluation via Gemma 4. Arbitrary student code is never executed on the server.',
        evaluation,
      });
      return;
    } catch (err) {
      const info = extractErrorMessage(err);
      res.json({
        mode: 'demo',
        modelId: modelToUse,
        sandboxNote: 'Demo static review only. Arbitrary student code is never executed on the server.',
        fallbackReason: `Live Gemma 4 review failed (${info.message}). Showing Demo Mode static check.`,
        evaluation: buildDemoCodeEvaluation(parsed.data),
      });
      return;
    }
  }

  res.json({
    mode: 'demo',
    modelId: modelToUse,
    sandboxNote: 'Demo static review only. Arbitrary student code is never executed on the server.',
    fallbackReason: status.reason,
    evaluation: buildDemoCodeEvaluation(parsed.data),
  });
});

// Progressive coding hint
app.post('/api/ai/coding-hint', async (req, res) => {
  const parsed = CodingHintRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid hint request', issues: parsed.error.issues });
    return;
  }

  const status = await verifyGemma4Availability(false);
  const preferred = getPreferredModel(parsed.data.modelId);
  const modelToUse = status.available ? (status.models.find((m) => m.id === preferred && m.available)?.id ?? status.activeModel!) : preferred;

  if (status.available) {
    try {
      const hint = await generateCodingHintWithGemma4({
        ...parsed.data,
        modelId: modelToUse,
      });
      res.json({ mode: 'live', modelId: modelToUse, hint });
      return;
    } catch {
      // Fall through to demo hint
    }
  }

  const demoHints: Record<number, string> = {
    1: 'Demo Hint 1: Start by identifying the repeated work in a naive nested loop and ask what single lookup table or pointer invariant removes it.',
    2: 'Demo Hint 2: Track previously seen states in a Hash Map (O(1) lookup) or narrow a contiguous range using two pointers / a queue.',
    3: 'Demo Hint 3: Initialize auxiliary state, iterate once while checking the validity condition before updating state, then handle empty/boundary inputs explicitly.',
  };

  res.json({
    mode: 'demo',
    modelId: modelToUse,
    fallbackReason: status.reason,
    hint: demoHints[parsed.data.hintLevel] ?? demoHints[1],
  });
});

// Strictly grounded Campus AI Assistant
app.post('/api/ai/campus-assistant', async (req, res) => {
  const parsed = CampusAssistantRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid assistant request', issues: parsed.error.issues });
    return;
  }

  const { question, documents } = parsed.data;
  const status = await verifyGemma4Availability(false);
  const preferred = getPreferredModel(parsed.data.modelId);
  const modelToUse = status.available ? (status.models.find((m) => m.id === preferred && m.available)?.id ?? status.activeModel!) : preferred;

  if (documents.length === 0) {
    res.json({
      mode: status.available ? 'live' : 'demo',
      modelId: modelToUse,
      response: {
        answer: 'I could not verify that information because no verified campus documents have been uploaded yet. Please ask an administrator to add official college records in the Admin Knowledge Base tab.',
        verified: false,
        citations: [],
        confidenceNote: 'Strict grounding enabled — zero unverified details fabricated.',
      },
    });
    return;
  }

  if (status.available) {
    try {
      const response = await answerCampusQuestionWithGemma4({
        question,
        documents,
        modelId: modelToUse,
      });
      res.json({ mode: 'live', modelId: modelToUse, response });
      return;
    } catch (err) {
      const info = extractErrorMessage(err);
      // Perform conservative keyword match against verified docs only
      const qWords = question.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
      const scored = documents
        .map((d) => {
          const hay = `${d.title} ${d.category} ${d.content}`.toLowerCase();
          const hits = qWords.filter((w) => hay.includes(w)).length;
          return { doc: d, hits };
        })
        .filter((s) => s.hits >= 2 || (qWords.length <= 2 && s.hits >= 1))
        .sort((a, b) => b.hits - a.hits);

      if (scored.length === 0) {
        res.json({
          mode: 'demo',
          modelId: modelToUse,
          fallbackReason: info.message,
          response: {
            answer: 'I could not verify that information from the uploaded campus knowledge base.',
            verified: false,
            citations: [],
            confidenceNote: 'Demo retrieval fallback — no matching verified record found.',
          },
        });
        return;
      }

      const top = scored[0].doc;
      res.json({
        mode: 'demo',
        modelId: modelToUse,
        fallbackReason: info.message,
        response: {
          answer: `According to "${top.title}": ${top.content}`,
          verified: true,
          citations: [{ docId: top.id, title: top.title, sourceRef: top.sourceRef || 'Admin Upload' }],
          confidenceNote: 'Retrieved verbatim from verified campus documents (Demo fallback).',
        },
      });
      return;
    }
  }

  // Transparent Demo retrieval when Gemma 4 is unavailable
  const qWords = question.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
  const scored = documents
    .map((d) => {
      const hay = `${d.title} ${d.category} ${d.content}`.toLowerCase();
      const hits = qWords.filter((w) => hay.includes(w)).length;
      return { doc: d, hits };
    })
    .filter((s) => s.hits >= 1)
    .sort((a, b) => b.hits - a.hits);

  if (scored.length === 0) {
    res.json({
      mode: 'demo',
      modelId: modelToUse,
      fallbackReason: status.reason,
      response: {
        answer: 'I could not verify that information from the campus knowledge base. No uploaded document matched your question, and CampusVerse AI never fabricates college dates, fees, policies, or contacts.',
        verified: false,
        citations: [],
        confidenceNote: 'Strict grounding check — unverified query declined.',
      },
    });
    return;
  }

  const top = scored[0].doc;
  res.json({
    mode: 'demo',
    modelId: modelToUse,
    fallbackReason: status.reason,
    response: {
      answer: `Based on the verified record "${top.title}": ${top.content}`,
      verified: true,
      citations: [{ docId: top.id, title: top.title, sourceRef: top.sourceRef || 'Admin Upload' }],
      confidenceNote: 'Verbatim match from verified documents (Demo Mode retrieval).',
    },
  });
});

// Deterministic Adaptive Learning Engine + optional Gemma 4 coaching narrative
app.post('/api/ai/adaptive-plan', async (req, res) => {
  const parsed = AdaptivePlanRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid adaptive plan request', issues: parsed.error.issues });
    return;
  }

  const { topics, recentAverageScore, streakDays } = parsed.data;
  const sorted = [...topics].sort((a, b) => a.accuracyPercent - b.accuracyPercent);
  const weakTopics = sorted.filter((t) => t.accuracyPercent < 65).map((t) => t.topic);
  const strongTopics = sorted.filter((t) => t.accuracyPercent >= 80).map((t) => t.topic);

  const recommendations = sorted.slice(0, 4).map((t) => {
    const nextDifficulty =
      t.accuracyPercent >= 82 && t.attempts >= 2
        ? 'Advanced'
        : t.accuracyPercent >= 58
          ? 'Intermediate'
          : 'Beginner';
    const action =
      t.accuracyPercent < 60
        ? 'Rebuild fundamentals with focused Beginner drills before escalating.'
        : t.accuracyPercent < 82
          ? 'Consolidate retention with mixed Intermediate questions and error review.'
          : 'Ready to stretch accuracy under timed Advanced exam conditions.';
    return {
      subject: t.subject,
      topic: t.topic,
      currentAccuracy: t.accuracyPercent,
      trendDelta: t.accuracyPercent - t.previousAccuracy,
      recommendedDifficulty: nextDifficulty,
      action,
    };
  });

  const status = await verifyGemma4Availability(false);
  const preferred = getPreferredModel(parsed.data.modelId);
  const modelToUse = status.available ? (status.models.find((m) => m.id === preferred && m.available)?.id ?? status.activeModel!) : preferred;

  if (status.available && topics.length > 0) {
    try {
      const summary = await generateAdaptiveCoachSummary({
        weakTopics,
        strongTopics,
        recentAverageScore,
        streakDays,
        modelId: modelToUse,
      });
      res.json({ mode: 'live', modelId: modelToUse, coachSummary: summary, recommendations });
      return;
    } catch {
      // fall through to deterministic summary
    }
  }

  const coachSummary =
    weakTopics.length > 0
      ? `Focus your next session on ${weakTopics.slice(0, 2).join(' and ')} at the recommended difficulty tier to lift your ${recentAverageScore}% average. Keep your ${streakDays}-day streak going with one targeted 5-question retry round.`
      : topics.length > 0
        ? `Strong momentum across ${strongTopics.length} mastered topic${strongTopics.length === 1 ? '' : 's'} with a ${recentAverageScore}% average. Step up to Advanced timed sets or a Quiz Battle to earn bonus XP.`
        : 'Complete your first AI Exam Arena quiz to unlock personalized adaptive difficulty adjustments driven by real performance metrics.';

  res.json({
    mode: 'demo',
    modelId: modelToUse,
    coachSummary,
    recommendations,
  });
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CAMPUSVERSE AI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
