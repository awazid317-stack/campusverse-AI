import { GoogleGenAI, Type } from '@google/genai';
import {
  CodeEvaluationSchema,
  CodingProblemSchema,
  GeneratedQuizSchema,
  GradeAnswerResultSchema,
  SUPPORTED_GEMMA_MODELS,
  type GemmaModelId,
} from './schemas.ts';

export type AiStatusReport = {
  apiKeyConfigured: boolean;
  defaultModel: GemmaModelId;
  activeModel: GemmaModelId | null;
  available: boolean;
  mode: 'live' | 'demo';
  checkedAt: string;
  latencyMs: number | null;
  reason: string;
  models: Array<{
    id: GemmaModelId;
    label: string;
    architecture: string;
    available: boolean;
    error?: string;
  }>;
};

const MODEL_META: Record<GemmaModelId, { label: string; architecture: string }> = {
  'gemma-4-31b-it': {
    label: 'Gemma 4 31B IT',
    architecture: 'Dense · 256K context · Structured JSON & Multimodal',
  },
  'gemma-4-26b-a4b-it': {
    label: 'Gemma 4 26B A4B IT',
    architecture: 'Mixture-of-Experts (4B active) · Fast inference',
  },
};

let cachedStatus: { report: AiStatusReport; expiresAt: number } | null = null;

function createAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function getPreferredModel(requested?: string): GemmaModelId {
  if (requested && (SUPPORTED_GEMMA_MODELS as readonly string[]).includes(requested)) {
    return requested as GemmaModelId;
  }
  const envModel = process.env.GEMMA_MODEL_ID?.trim();
  if (envModel && (SUPPORTED_GEMMA_MODELS as readonly string[]).includes(envModel)) {
    return envModel as GemmaModelId;
  }
  return 'gemma-4-31b-it';
}

export function extractErrorMessage(err: unknown): { message: string; status?: number } {
  if (err instanceof Error) {
    const anyErr = err as { status?: number; code?: number };
    return {
      message: err.message.slice(0, 260),
      status: typeof anyErr.status === 'number' ? anyErr.status : undefined,
    };
  }
  return { message: String(err).slice(0, 260) };
}

export async function verifyGemma4Availability(forceRefresh = false): Promise<AiStatusReport> {
  if (!forceRefresh && cachedStatus && Date.now() < cachedStatus.expiresAt) {
    return cachedStatus.report;
  }

  const defaultModel = getPreferredModel();
  const ai = createAiClient();
  const started = Date.now();

  if (!ai) {
    const report: AiStatusReport = {
      apiKeyConfigured: false,
      defaultModel,
      activeModel: null,
      available: false,
      mode: 'demo',
      checkedAt: new Date().toISOString(),
      latencyMs: null,
      reason: 'GEMINI_API_KEY is not configured on the server. Running in clearly labelled Demo Mode.',
      models: SUPPORTED_GEMMA_MODELS.map((id) => ({
        id,
        label: MODEL_META[id].label,
        architecture: MODEL_META[id].architecture,
        available: false,
        error: 'Server API key not configured',
      })),
    };
    cachedStatus = { report, expiresAt: Date.now() + 20_000 };
    return report;
  }

  const modelChecks = await Promise.all(
    SUPPORTED_GEMMA_MODELS.map(async (id) => {
      try {
        await ai.models.get({ model: `models/${id}` });
        return {
          id,
          label: MODEL_META[id].label,
          architecture: MODEL_META[id].architecture,
          available: true,
        };
      } catch (err) {
        const info = extractErrorMessage(err);
        return {
          id,
          label: MODEL_META[id].label,
          architecture: MODEL_META[id].architecture,
          available: false,
          error: info.message,
        };
      }
    })
  );

  const latencyMs = Date.now() - started;
  const preferredAvailable = modelChecks.find((m) => m.id === defaultModel && m.available);
  const anyAvailable = preferredAvailable ?? modelChecks.find((m) => m.available) ?? null;

  const report: AiStatusReport = {
    apiKeyConfigured: true,
    defaultModel,
    activeModel: anyAvailable ? anyAvailable.id : null,
    available: Boolean(anyAvailable),
    mode: anyAvailable ? 'live' : 'demo',
    checkedAt: new Date().toISOString(),
    latencyMs,
    reason: anyAvailable
      ? `Verified live Google AI API access for ${anyAvailable.id}.`
      : `Gemma 4 models (${SUPPORTED_GEMMA_MODELS.join(', ')}) were not reachable via the configured Google AI API key. No model was silently substituted; running in clearly labelled Demo Mode.`,
    models: modelChecks,
  };

  cachedStatus = { report, expiresAt: Date.now() + 60_000 };
  return report;
}

function parseJsonSafe(raw: string | undefined): unknown {
  if (!raw) throw new Error('Empty response returned by Gemma 4.');
  const trimmed = raw.trim();
  const fenceStripped = trimmed
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(fenceStripped);
}

async function callWithGemma4Retry<T>(
  primaryModel: GemmaModelId,
  fn: (modelId: GemmaModelId) => Promise<T>
): Promise<{ result: T; usedModel: GemmaModelId }> {
  try {
    const result = await fn(primaryModel);
    return { result, usedModel: primaryModel };
  } catch (err) {
    const info = extractErrorMessage(err);
    const isTransient = info.message.includes('503') || info.message.includes('UNAVAILABLE');
    const altModel: GemmaModelId =
      primaryModel === 'gemma-4-31b-it' ? 'gemma-4-26b-a4b-it' : 'gemma-4-31b-it';
    if (isTransient) {
      const result = await fn(altModel);
      return { result, usedModel: altModel };
    }
    throw err;
  }
}

export async function generateQuizWithGemma4(params: {
  subject: string;
  topic: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  questionCount: number;
  format: string;
  modelId: GemmaModelId;
  weakAreas?: string[];
}): Promise<{ quiz: ReturnType<typeof GeneratedQuizSchema.parse>; usedModel: GemmaModelId }> {
  const ai = createAiClient();
  if (!ai) throw new Error('GEMINI_API_KEY is not configured.');

  const weakContext =
    params.weakAreas && params.weakAreas.length > 0
      ? `Reinforce these weak concepts if relevant: ${params.weakAreas.join(', ')}.`
      : '';

  const prompt = `Generate a high-craft university-level practice assessment.
Subject: ${params.subject}
Topic: ${params.topic}
Difficulty: ${params.difficulty}
Number of questions: ${params.questionCount}
Question format: ${params.format === 'Mixed' ? 'A balanced mix of MCQ, Short Answer, Conceptual, Numerical, and Coding questions' : params.format}
${weakContext}

Rules:
- Every MCQ MUST have exactly 4 distinct options, and correctAnswer MUST match one option verbatim.
- Every question MUST include a clear, accurate explanation.
- Numerical questions should specify expectedUnits and a concise numeric correctAnswer.
- Short Answer, Conceptual, and Coding questions should include 3-5 keyPoints for rubric evaluation.
- Use accurate, rigorous STEM/academic content with zero fluff.`;

  const { result, usedModel } = await callWithGemma4Retry(params.modelId, async (modelId) => {
    const response = await ai.models.generateContent({
      model: modelId,
      contents: prompt,
      config: {
        systemInstruction:
          'You are an expert university professor and curriculum architect. Return strictly valid JSON matching the requested schema.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            subject: { type: Type.STRING },
            topic: { type: Type.STRING },
            difficulty: { type: Type.STRING, enum: ['Beginner', 'Intermediate', 'Advanced'] },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  type: { type: Type.STRING, enum: ['MCQ', 'Coding', 'Short Answer', 'Conceptual', 'Numerical'] },
                  question: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  correctAnswer: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                  topic: { type: Type.STRING },
                  difficulty: { type: Type.STRING, enum: ['Beginner', 'Intermediate', 'Advanced'] },
                  codeSnippet: { type: Type.STRING },
                  expectedUnits: { type: Type.STRING },
                  keyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['id', 'type', 'question', 'correctAnswer', 'explanation', 'topic', 'difficulty'],
              },
            },
          },
          required: ['title', 'subject', 'topic', 'difficulty', 'questions'],
        },
      },
    });
    const parsed = parseJsonSafe(response.text);
    return GeneratedQuizSchema.parse(parsed);
  });

  return { quiz: result, usedModel };
}

export async function gradeAnswerWithGemma4(params: {
  question: string;
  questionType: string;
  expectedAnswer: string;
  studentAnswer: string;
  keyPoints?: string[];
  modelId: GemmaModelId;
}) {
  const ai = createAiClient();
  if (!ai) throw new Error('GEMINI_API_KEY is not configured.');

  const prompt = `Grade the student's ${params.questionType} answer fairly and constructively.
Question: ${params.question}
Expected Answer: ${params.expectedAnswer}
Key Concepts: ${(params.keyPoints ?? []).join(', ') || 'Core correctness'}
Student Answer: ${params.studentAnswer || '(blank)'}

Score 0-100. Mark isCorrect true if score >= 65.`;

  const response = await ai.models.generateContent({
    model: params.modelId,
    contents: prompt,
    config: {
      systemInstruction:
        'You are a fair, rigorous academic grader. Output strictly valid JSON matching the schema.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          isCorrect: { type: Type.BOOLEAN },
          score: { type: Type.NUMBER },
          feedback: { type: Type.STRING },
          keyConceptsMissed: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['isCorrect', 'score', 'feedback', 'keyConceptsMissed'],
      },
    },
  });

  const parsed = parseJsonSafe(response.text);
  return GradeAnswerResultSchema.parse(parsed);
}

export async function generateCodingProblemWithGemma4(params: {
  topic: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  modelId: GemmaModelId;
}) {
  const ai = createAiClient();
  if (!ai) throw new Error('GEMINI_API_KEY is not configured.');

  const prompt = `Design an original, well-scoped coding interview/lab problem.
Topic: ${params.topic}
Difficulty: ${params.difficulty}
Provide:
- Clear problem description
- 2-4 constraints
- 2 input/output examples with explanations
- 2 hidden test cases
- Clean starter code stubs in Python, C++, and Java
- 3 progressive hints (nudge, approach, algorithm detail)
- Expected Big-O time and space complexity`;

  const response = await ai.models.generateContent({
    model: params.modelId,
    contents: prompt,
    config: {
      systemInstruction:
        'You are a senior algorithms instructor. Output strictly valid JSON matching the requested schema.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          title: { type: Type.STRING },
          topic: { type: Type.STRING },
          difficulty: { type: Type.STRING, enum: ['Beginner', 'Intermediate', 'Advanced'] },
          description: { type: Type.STRING },
          constraints: { type: Type.ARRAY, items: { type: Type.STRING } },
          examples: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                input: { type: Type.STRING },
                expectedOutput: { type: Type.STRING },
                explanation: { type: Type.STRING },
              },
              required: ['input', 'expectedOutput'],
            },
          },
          hiddenTests: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                input: { type: Type.STRING },
                expectedOutput: { type: Type.STRING },
              },
              required: ['input', 'expectedOutput'],
            },
          },
          starterCode: {
            type: Type.OBJECT,
            properties: {
              Python: { type: Type.STRING },
              'C++': { type: Type.STRING },
              Java: { type: Type.STRING },
            },
            required: ['Python', 'C++', 'Java'],
          },
          hints: { type: Type.ARRAY, items: { type: Type.STRING } },
          expectedComplexity: { type: Type.STRING },
        },
        required: [
          'id',
          'title',
          'topic',
          'difficulty',
          'description',
          'constraints',
          'examples',
          'hiddenTests',
          'starterCode',
          'hints',
          'expectedComplexity',
        ],
      },
    },
  });

  const parsed = parseJsonSafe(response.text);
  return CodingProblemSchema.parse(parsed);
}

export async function evaluateCodeWithGemma4(params: {
  problem: {
    title: string;
    description: string;
    constraints: string[];
    examples: Array<{ input: string; expectedOutput: string }>;
    hiddenTests: Array<{ input: string; expectedOutput: string }>;
    expectedComplexity: string;
  };
  language: string;
  code: string;
  modelId: GemmaModelId;
}) {
  const ai = createAiClient();
  if (!ai) throw new Error('GEMINI_API_KEY is not configured.');

  const tests = [...params.problem.examples, ...params.problem.hiddenTests];
  const prompt = `Perform a careful static dry-run evaluation (NO code execution) of the student's ${params.language} submission.
Problem: ${params.problem.title}
Description: ${params.problem.description}
Constraints: ${params.problem.constraints.join('; ')}
Test Cases:
${tests.map((t, i) => `Case ${i + 1}: Input=${t.input} | Expected=${t.expectedOutput}`).join('\n')}

Student Code (${params.language}):
\`\`\`${params.language.toLowerCase()}
${params.code}
\`\`\`

Trace the exact logic by hand for each test case, identify any bugs or edge-case issues, estimate time and space complexity, and return JSON.`;

  const response = await ai.models.generateContent({
    model: params.modelId,
    contents: prompt,
    config: {
      systemInstruction:
        'You are a careful code reviewer performing static analysis only. Never hallucinate execution guarantees. Return strictly valid JSON matching the schema.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          overallStatus: {
            type: Type.STRING,
            enum: ['Accepted', 'Partial', 'Needs Work', 'Syntax Issue'],
          },
          passedTests: { type: Type.INTEGER },
          totalTests: { type: Type.INTEGER },
          summary: { type: Type.STRING },
          errorExplanations: { type: Type.ARRAY, items: { type: Type.STRING } },
          complexity: {
            type: Type.OBJECT,
            properties: {
              time: { type: Type.STRING },
              space: { type: Type.STRING },
            },
            required: ['time', 'space'],
          },
          testResults: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                caseNumber: { type: Type.INTEGER },
                input: { type: Type.STRING },
                expected: { type: Type.STRING },
                actualEstimate: { type: Type.STRING },
                passed: { type: Type.BOOLEAN },
                note: { type: Type.STRING },
              },
              required: ['caseNumber', 'input', 'expected', 'actualEstimate', 'passed', 'note'],
            },
          },
          suggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'overallStatus',
          'passedTests',
          'totalTests',
          'summary',
          'errorExplanations',
          'complexity',
          'testResults',
          'suggestions',
        ],
      },
    },
  });

  const parsed = parseJsonSafe(response.text);
  return CodeEvaluationSchema.parse(parsed);
}

export async function generateCodingHintWithGemma4(params: {
  problemTitle: string;
  problemDescription: string;
  language: string;
  code: string;
  hintLevel: number;
  modelId: GemmaModelId;
}) {
  const ai = createAiClient();
  if (!ai) throw new Error('GEMINI_API_KEY is not configured.');

  const levelDesc =
    params.hintLevel === 1
      ? 'a subtle directional nudge without revealing the data structure'
      : params.hintLevel === 2
        ? 'a clear explanation of the optimal approach and data structure'
        : 'step-by-step pseudocode outline without giving copy-paste final code';

  const response = await ai.models.generateContent({
    model: params.modelId,
    contents: `Problem: ${params.problemTitle}\n${params.problemDescription}\nLanguage: ${params.language}\nStudent attempt:\n${params.code}\n\nProvide ${levelDesc}. Keep it concise (2-5 sentences).`,
    config: {
      systemInstruction: 'You are a supportive coding mentor. Do not dump the full final solution.',
    },
  });

  return (response.text ?? '').trim();
}

export async function answerCampusQuestionWithGemma4(params: {
  question: string;
  documents: Array<{ id: string; title: string; category: string; content: string; sourceRef: string }>;
  modelId: GemmaModelId;
}) {
  const ai = createAiClient();
  if (!ai) throw new Error('GEMINI_API_KEY is not configured.');

  const contextBlock =
    params.documents.length === 0
      ? 'NO VERIFIED DOCUMENTS AVAILABLE.'
      : params.documents
          .map(
            (d) =>
              `[DOC_ID: ${d.id}] [TITLE: ${d.title}] [CATEGORY: ${d.category}] [SOURCE: ${d.sourceRef || 'Admin Upload'}]\n${d.content}`
          )
          .join('\n\n---\n\n');

  const response = await ai.models.generateContent({
    model: params.modelId,
    contents: `Verified Campus Knowledge Base:\n${contextBlock}\n\nStudent Question: ${params.question}`,
    config: {
      systemInstruction: `You are CampusVerse AI's strictly grounded Campus Assistant.
CRITICAL ANTI-HALLUCINATION RULE:
1. Answer ONLY using facts explicitly stated in the Verified Campus Knowledge Base above.
2. NEVER invent dates, fees, contact details, office hours, policies, room numbers, or events.
3. If the answer is NOT explicitly verified in the provided documents, set verified: false and state clearly: "I could not verify that information from the campus knowledge base."
4. When verified: true, cite the exact docId, title, and sourceRef used. Return strictly valid JSON.`,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          answer: { type: Type.STRING },
          verified: { type: Type.BOOLEAN },
          citations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                docId: { type: Type.STRING },
                title: { type: Type.STRING },
                sourceRef: { type: Type.STRING },
              },
              required: ['docId', 'title', 'sourceRef'],
            },
          },
          confidenceNote: { type: Type.STRING },
        },
        required: ['answer', 'verified', 'citations', 'confidenceNote'],
      },
    },
  });

  const parsed = parseJsonSafe(response.text) as {
    answer: string;
    verified: boolean;
    citations: Array<{ docId: string; title: string; sourceRef: string }>;
    confidenceNote: string;
  };
  return parsed;
}

export async function generateAdaptiveCoachSummary(params: {
  weakTopics: string[];
  strongTopics: string[];
  recentAverageScore: number;
  streakDays: number;
  modelId: GemmaModelId;
}) {
  const ai = createAiClient();
  if (!ai) throw new Error('GEMINI_API_KEY is not configured.');

  const response = await ai.models.generateContent({
    model: params.modelId,
    contents: `Student metrics: Recent avg score ${params.recentAverageScore}%, Streak ${params.streakDays} days.
Weak topics: ${params.weakTopics.join(', ') || 'None yet'}.
Strong topics: ${params.strongTopics.join(', ') || 'Building baseline'}.
Write a crisp 2-sentence study strategy explaining what to tackle next and why.`,
    config: {
      systemInstruction: 'You are an encouraging academic coach. Be concrete, specific, and concise.',
    },
  });

  return (response.text ?? '').trim();
}
