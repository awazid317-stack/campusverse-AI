import { z } from 'zod';

export const SUPPORTED_GEMMA_MODELS = ['gemma-4-31b-it', 'gemma-4-26b-a4b-it'] as const;
export type GemmaModelId = (typeof SUPPORTED_GEMMA_MODELS)[number];

export const DifficultySchema = z.enum(['Beginner', 'Intermediate', 'Advanced']);
export type Difficulty = z.infer<typeof DifficultySchema>;

export const QuestionFormatSchema = z.enum([
  'MCQ',
  'Coding',
  'Short Answer',
  'Conceptual',
  'Numerical',
  'Mixed',
]);
export type QuestionFormat = z.infer<typeof QuestionFormatSchema>;

export const QuizQuestionSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['MCQ', 'Coding', 'Short Answer', 'Conceptual', 'Numerical']),
  question: z.string().min(5),
  options: z.array(z.string()).optional(),
  correctAnswer: z.string().min(1),
  explanation: z.string().min(5),
  topic: z.string().min(1),
  difficulty: DifficultySchema,
  codeSnippet: z.string().optional(),
  expectedUnits: z.string().optional(),
  keyPoints: z.array(z.string()).optional(),
});
export type QuizQuestion = z.infer<typeof QuizQuestionSchema>;

export const GeneratedQuizSchema = z.object({
  title: z.string().min(1),
  subject: z.string().min(1),
  topic: z.string().min(1),
  difficulty: DifficultySchema,
  questions: z.array(QuizQuestionSchema).min(1).max(12),
});
export type GeneratedQuiz = z.infer<typeof GeneratedQuizSchema>;

export const GenerateQuizRequestSchema = z.object({
  subject: z.string().trim().min(2).max(100),
  topic: z.string().trim().min(2).max(120),
  difficulty: DifficultySchema,
  questionCount: z.number().int().min(1).max(10),
  format: QuestionFormatSchema,
  modelId: z.enum(SUPPORTED_GEMMA_MODELS).optional(),
  weakAreas: z.array(z.string().max(120)).max(5).optional(),
});

export const GradeAnswerRequestSchema = z.object({
  question: z.string().min(3).max(1500),
  questionType: z.enum(['Short Answer', 'Conceptual', 'Numerical', 'Coding']),
  expectedAnswer: z.string().min(1).max(1500),
  studentAnswer: z.string().max(4000),
  keyPoints: z.array(z.string()).max(10).optional(),
  modelId: z.enum(SUPPORTED_GEMMA_MODELS).optional(),
});

export const GradeAnswerResultSchema = z.object({
  isCorrect: z.boolean(),
  score: z.number().min(0).max(100),
  feedback: z.string().min(1),
  keyConceptsMissed: z.array(z.string()).max(6),
});

export const CodingLanguageSchema = z.enum(['Python', 'C++', 'Java']);
export type CodingLanguage = z.infer<typeof CodingLanguageSchema>;

export const CodingTestCaseSchema = z.object({
  input: z.string(),
  expectedOutput: z.string(),
  explanation: z.string().optional(),
});

export const CodingProblemSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(2),
  topic: z.string().min(2),
  difficulty: DifficultySchema,
  description: z.string().min(10),
  constraints: z.array(z.string()).min(1).max(8),
  examples: z.array(CodingTestCaseSchema).min(1).max(4),
  hiddenTests: z.array(CodingTestCaseSchema).min(1).max(4),
  starterCode: z.object({
    Python: z.string(),
    'C++': z.string(),
    Java: z.string(),
  }),
  hints: z.array(z.string()).min(1).max(4),
  expectedComplexity: z.string(),
});
export type CodingProblem = z.infer<typeof CodingProblemSchema>;

export const GenerateCodingRequestSchema = z.object({
  topic: z.string().trim().min(2).max(100),
  difficulty: DifficultySchema,
  modelId: z.enum(SUPPORTED_GEMMA_MODELS).optional(),
});

export const EvaluateCodeRequestSchema = z.object({
  problem: CodingProblemSchema,
  language: CodingLanguageSchema,
  code: z.string().min(1).max(12000),
  modelId: z.enum(SUPPORTED_GEMMA_MODELS).optional(),
});

export const CodeEvaluationSchema = z.object({
  overallStatus: z.enum(['Accepted', 'Partial', 'Needs Work', 'Syntax Issue']),
  passedTests: z.number().int().min(0),
  totalTests: z.number().int().min(1),
  summary: z.string().min(1),
  errorExplanations: z.array(z.string()).max(6),
  complexity: z.object({
    time: z.string(),
    space: z.string(),
  }),
  testResults: z.array(
    z.object({
      caseNumber: z.number().int().min(1),
      input: z.string(),
      expected: z.string(),
      actualEstimate: z.string(),
      passed: z.boolean(),
      note: z.string(),
    })
  ),
  suggestions: z.array(z.string()).max(5),
});

export const CodingHintRequestSchema = z.object({
  problemTitle: z.string().min(1).max(140),
  problemDescription: z.string().min(5).max(3000),
  language: CodingLanguageSchema,
  code: z.string().max(12000),
  hintLevel: z.number().int().min(1).max(3),
  modelId: z.enum(SUPPORTED_GEMMA_MODELS).optional(),
});

export const CampusDocInputSchema = z.object({
  id: z.string().max(128),
  title: z.string().max(140),
  category: z.string().max(60),
  content: z.string().max(6000),
  sourceRef: z.string().max(200),
});

export const CampusAssistantRequestSchema = z.object({
  question: z.string().trim().min(2).max(1000),
  documents: z.array(CampusDocInputSchema).max(40),
  modelId: z.enum(SUPPORTED_GEMMA_MODELS).optional(),
});

export const CampusAssistantResponseSchema = z.object({
  answer: z.string().min(1),
  verified: z.boolean(),
  citations: z.array(
    z.object({
      docId: z.string(),
      title: z.string(),
      sourceRef: z.string(),
    })
  ),
  confidenceNote: z.string(),
});

export const AdaptivePlanRequestSchema = z.object({
  topics: z
    .array(
      z.object({
        subject: z.string(),
        topic: z.string(),
        attempts: z.number(),
        accuracyPercent: z.number(),
        previousAccuracy: z.number(),
        recommendedDifficulty: DifficultySchema,
      })
    )
    .max(40),
  recentAverageScore: z.number().min(0).max(100),
  streakDays: z.number().min(0),
  modelId: z.enum(SUPPORTED_GEMMA_MODELS).optional(),
});
