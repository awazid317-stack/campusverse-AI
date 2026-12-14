import type {
  CodingLanguage,
  CodingProblem,
  Difficulty,
  GeneratedQuiz,
  QuestionFormat,
  QuizQuestion,
} from './schemas.ts';

function slug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'topic';
}

const DEMO_QUESTION_BANK: QuizQuestion[] = [
  {
    id: 'ds-1',
    type: 'MCQ',
    question: 'What is the worst-case time complexity of searching for an element in a balanced Binary Search Tree (such as an AVL tree) with n nodes?',
    options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
    correctAnswer: 'O(log n)',
    explanation: 'AVL trees maintain a strict height balance factor in [-1, 1], guaranteeing tree height is O(log n). Each comparison eliminates roughly half the remaining subtree.',
    topic: 'Trees & BST',
    difficulty: 'Beginner',
  },
  {
    id: 'ds-2',
    type: 'MCQ',
    question: 'Which graph algorithm correctly computes single-source shortest paths when edge weights may be negative (assuming no negative cycles)?',
    options: ['Dijkstra’s Algorithm', 'Prim’s Algorithm', 'Bellman-Ford Algorithm', 'Depth-First Search'],
    correctAnswer: 'Bellman-Ford Algorithm',
    explanation: 'Dijkstra assumes non-negative edges when greedily finalizing vertices. Bellman-Ford relaxes every edge V-1 times, safely handling negative weights and detecting negative cycles.',
    topic: 'Graph Algorithms',
    difficulty: 'Intermediate',
  },
  {
    id: 'ds-3',
    type: 'MCQ',
    question: 'Using a hash table with uniform hashing and load factor α = n / m under separate chaining, what is the expected time complexity of an unsuccessful search?',
    options: ['O(1 + α)', 'O(log α)', 'O(α²)', 'O(n)'],
    correctAnswer: 'O(1 + α)',
    explanation: 'Computing the hash index takes O(1) and traversing the chain takes expected length α = n/m, yielding Θ(1 + α).',
    topic: 'Hash Tables',
    difficulty: 'Intermediate',
  },
  {
    id: 'ds-4',
    type: 'MCQ',
    question: 'In dynamic programming, which two structural properties indicate that a problem can be solved efficiently with memoization or tabulation?',
    options: [
      'Greedy choice and disjoint sets',
      'Optimal substructure and overlapping subproblems',
      'Bipartiteness and topological ordering',
      'Amortized doubling and path compression',
    ],
    correctAnswer: 'Optimal substructure and overlapping subproblems',
    explanation: 'Optimal substructure lets us build global optima from subproblem optima, while overlapping subproblems ensures caching avoids redundant recomputation.',
    topic: 'Dynamic Programming',
    difficulty: 'Beginner',
  },
  {
    id: 'ds-5',
    type: 'MCQ',
    question: 'What is the amortized time complexity per operation of a sequence of m Union and Find operations using both union by rank and path compression?',
    options: ['O(log n)', 'O(√n)', 'O(α(n))', 'O(n)'],
    correctAnswer: 'O(α(n))',
    explanation: 'With union by rank and path compression, Disjoint Set Union achieves O(α(n)) amortized time per operation, where α is the inverse Ackermann function (≤ 4 for all practical n).',
    topic: 'Disjoint Sets',
    difficulty: 'Advanced',
  },
  {
    id: 'os-1',
    type: 'MCQ',
    question: 'Which of the following is NOT one of the four Coffman conditions required for a deadlock to occur?',
    options: ['Mutual Exclusion', 'Hold and Wait', 'Circular Wait', 'Preemptive Scheduling'],
    correctAnswer: 'Preemptive Scheduling',
    explanation: 'Deadlock requires Non-Preemption (not Preemptive Scheduling), alongside Mutual Exclusion, Hold and Wait, and Circular Wait.',
    topic: 'Deadlocks',
    difficulty: 'Beginner',
  },
  {
    id: 'os-2',
    type: 'MCQ',
    question: 'Which page replacement algorithm suffers from Belady’s anomaly, where allocating more frames can increase page faults?',
    options: ['LRU (Least Recently Used)', 'Optimal (Belady)', 'FIFO (First-In First-Out)', 'LFU with Aging'],
    correctAnswer: 'FIFO (First-In First-Out)',
    explanation: 'FIFO is not a stack algorithm, so increasing page frame count does not strictly preserve previously loaded pages and can increase fault rates.',
    topic: 'Virtual Memory',
    difficulty: 'Intermediate',
  },
  {
    id: 'ml-1',
    type: 'MCQ',
    question: 'In Transformer self-attention, why is the dot product QKᵀ divided by √d_k before applying softmax?',
    options: [
      'To enforce causal masking on future tokens',
      'To keep gradient variance bounded and prevent softmax saturation',
      'To convert embeddings into orthogonal unit vectors',
      'To reduce attention complexity from O(n²) to O(n log n)',
    ],
    correctAnswer: 'To keep gradient variance bounded and prevent softmax saturation',
    explanation: 'For large dimension d_k, dot products grow in variance proportional to d_k, pushing softmax into flat regions with vanishingly small gradients. Dividing by √d_k restores unit variance.',
    topic: 'Transformers & Attention',
    difficulty: 'Advanced',
  },
  {
    id: 'ml-2',
    type: 'MCQ',
    question: 'What is the primary effect of increasing the L2 regularization penalty λ in Ridge Regression?',
    options: [
      'Increases variance and reduces bias',
      'Shrinks coefficients smoothly toward zero, reducing variance while slightly increasing bias',
      'Sets almost all coefficients to exact zero for feature selection',
      'Eliminates the need to standardize features',
    ],
    correctAnswer: 'Shrinks coefficients smoothly toward zero, reducing variance while slightly increasing bias',
    explanation: 'L2 adds λ‖w‖²₂ which penalizes large weights smoothly without forcing exact sparsity (unlike L1 Lasso), lowering model variance.',
    topic: 'Regularization',
    difficulty: 'Intermediate',
  },
  {
    id: 'db-1',
    type: 'MCQ',
    question: 'Which SQL isolation level guarantees protection against dirty reads and non-repeatable reads, while potentially allowing phantom reads in standard SQL-92?',
    options: ['READ UNCOMMITTED', 'READ COMMITTED', 'REPEATABLE READ', 'SERIALIZABLE'],
    correctAnswer: 'REPEATABLE READ',
    explanation: 'Standard SQL-92 REPEATABLE READ prevents dirty reads and non-repeatable reads, leaving phantom reads to be fully eliminated by SERIALIZABLE.',
    topic: 'Transactions & Concurrency',
    difficulty: 'Intermediate',
  },
  {
    id: 'cn-1',
    type: 'MCQ',
    question: 'During TCP slow start, how does the congestion window (cwnd) grow with each round-trip time (RTT) when all segments are acknowledged cleanly?',
    options: ['Linearly (+1 MSS per RTT)', 'Exponentially (doubles each RTT)', 'Logarithmically', 'Remains constant until packet loss'],
    correctAnswer: 'Exponentially (doubles each RTT)',
    explanation: 'In slow start, cwnd increases by 1 MSS for each ACK received, effectively doubling the window every RTT until reaching ssthresh.',
    topic: 'TCP Congestion Control',
    difficulty: 'Beginner',
  },
];

export function buildDemoQuiz(params: {
  subject: string;
  topic: string;
  difficulty: Difficulty;
  questionCount: number;
  format: QuestionFormat;
}): GeneratedQuiz {
  const { subject, topic, difficulty, questionCount, format } = params;
  const baseTopic = topic.trim() || subject;
  const prefix = slug(baseTopic);

  const combinedQuery = `${subject} ${baseTopic}`.toLowerCase();
  const isDsa = /data|struct|algo|tree|bst|graph|hash|dp|dynamic|disjoint|array|sort/.test(combinedQuery);
  const isOs = /operat|os\b|deadlock|memory|virtual|process|thread|schedul/.test(combinedQuery);
  const isMl = /machine|ml\b|ai\b|neural|transform|attention|regress|deep|model/.test(combinedQuery);
  const isDb = /data\s*base|db\b|sql|transaction|concur|acid|index/.test(combinedQuery);
  const isNet = /network|tcp|udp|http|congestion|socket|routing/.test(combinedQuery);

  const relevantBank = DEMO_QUESTION_BANK.filter((item) => {
    const id = item.id;
    if (isDsa && id.startsWith('ds-')) return true;
    if (isOs && id.startsWith('os-')) return true;
    if (isMl && id.startsWith('ml-')) return true;
    if (isDb && id.startsWith('db-')) return true;
    if (isNet && id.startsWith('cn-')) return true;
    return false;
  });

  const questions: QuizQuestion[] = [];
  for (let i = 0; i < questionCount; i++) {
    const idx = i + 1;
    const effectiveFormat: QuizQuestion['type'] =
      format === 'Mixed'
        ? (['MCQ', 'Short Answer', 'Conceptual', 'Numerical', 'Coding'][i % 5] as QuizQuestion['type'])
        : format;

    if (effectiveFormat === 'MCQ') {
      if (i < relevantBank.length) {
        const bankItem = relevantBank[i];
        questions.push({
          ...bankItem,
          id: `${prefix}-demo-mcq-${idx}`,
          topic: baseTopic,
          difficulty,
        });
      } else {
        questions.push({
          id: `${prefix}-demo-mcq-${idx}`,
          type: 'MCQ',
          question: `[Demo Mode · ${baseTopic}] Question ${idx}: Which practice most effectively improves correctness and scalability when solving ${difficulty.toLowerCase()} problems in ${baseTopic}?`,
          options: [
            `Decompose ${baseTopic} into invariant-checked subproblems and verify boundary cases`,
            'Skip complexity analysis and rely exclusively on ad-hoc brute force',
            'Hardcode sample test values instead of general state transitions',
            'Ignore worst-case constraints when input size grows',
          ],
          correctAnswer: `Decompose ${baseTopic} into invariant-checked subproblems and verify boundary cases`,
          explanation: `In ${subject}, breaking ${baseTopic} down using clear invariants and testing edge cases yields reliable ${difficulty.toLowerCase()}-level solutions.`,
          topic: baseTopic,
          difficulty,
        });
      }
    } else if (effectiveFormat === 'Short Answer') {
      questions.push({
        id: `${prefix}-demo-sa-${idx}`,
        type: 'Short Answer',
        question: `Briefly explain the core trade-off between time efficiency and space efficiency when designing a ${difficulty.toLowerCase()} ${baseTopic} solution in ${subject}.`,
        correctAnswer: 'Caching intermediate results or maintaining auxiliary indexes reduces recomputation time at the expense of extra memory usage.',
        explanation: 'Optimal engineering chooses the trade-off based on input constraints: memory-bound environments favor in-place computation, while latency-bound systems favor auxiliary structures like hash maps or DP tables.',
        topic: baseTopic,
        difficulty,
        keyPoints: ['memory', 'time', 'trade-off', 'cache', 'index', 'complexity'],
      });
    } else if (effectiveFormat === 'Conceptual') {
      questions.push({
        id: `${prefix}-demo-con-${idx}`,
        type: 'Conceptual',
        question: `Describe why invariants matter in ${baseTopic} (${subject}), and give one example of a failure mode when an invariant is violated.`,
        correctAnswer: 'Invariants define properties that remain true across every step of an algorithm or system transition; violating them causes corrupted state, incorrect results, or non-termination.',
        explanation: 'Examples include losing balance in an AVL tree, breaking the heap property during extraction, or creating a race condition in concurrent memory access.',
        topic: baseTopic,
        difficulty,
        keyPoints: ['invariant', 'correctness', 'edge', 'state', 'failure'],
      });
    } else if (effectiveFormat === 'Numerical') {
      const n = 16 * (i + 1);
      const ops = Math.round(Math.log2(n));
      questions.push({
        id: `${prefix}-demo-num-${idx}`,
        type: 'Numerical',
        question: `Assume a balanced binary decision structure in ${baseTopic} holds ${n} sorted records. How many comparisons are needed in the worst case for a single lookup (rounded to the nearest integer, assuming ⌊log₂(n)⌋ + 1)?`,
        correctAnswer: String(ops + 1),
        explanation: `With n = ${n}, log₂(${n}) = ${ops}. In the worst case, a balanced binary lookup inspects the root and descends up to ${ops} more levels, totaling ${ops + 1} comparisons.`,
        topic: baseTopic,
        difficulty,
        expectedUnits: 'comparisons',
      });
    } else {
      questions.push({
        id: `${prefix}-demo-code-${idx}`,
        type: 'Coding',
        question: `Write a clean function signature and core loop logic in Python or pseudocode to solve a frequency-counting task related to ${baseTopic} in O(n) time.`,
        codeSnippet: `def count_frequencies(items):\n    # Return a dict mapping each item to its count\n    pass`,
        correctAnswer: 'Use a hash map / dictionary to iterate through items once, incrementing counts[item] = counts.get(item, 0) + 1 in O(n) time and O(k) space.',
        explanation: 'A single-pass dictionary avoids O(n²) nested scans and scales linearly with input size.',
        topic: baseTopic,
        difficulty,
        keyPoints: ['dict', 'map', 'for', 'count', 'get', 'return'],
      });
    }
  }

  return {
    title: `${baseTopic} · ${difficulty} Practice`,
    subject,
    topic: baseTopic,
    difficulty,
    questions,
  };
}

export function buildDemoCodingProblems(): CodingProblem[] {
  return [
    {
      id: 'two-sum-optimal',
      title: 'Two Sum Indices',
      topic: 'Hash Tables & Arrays',
      difficulty: 'Beginner',
      description:
        'Given an integer array nums and an integer target, return the indices [i, j] (i < j) of the two distinct elements whose sum equals target. You may assume exactly one valid pair exists.',
      constraints: [
        '2 <= nums.length <= 10^5',
        '-10^9 <= nums[i] <= 10^9',
        'Target runtime complexity: O(n)',
      ],
      examples: [
        {
          input: 'nums = [2, 7, 11, 15], target = 9',
          expectedOutput: '[0, 1]',
          explanation: 'nums[0] + nums[1] = 2 + 7 = 9.',
        },
        {
          input: 'nums = [3, 2, 4], target = 6',
          expectedOutput: '[1, 2]',
          explanation: 'nums[1] + nums[2] = 2 + 4 = 6.',
        },
      ],
      hiddenTests: [
        { input: 'nums = [3, 3], target = 6', expectedOutput: '[0, 1]' },
        { input: 'nums = [-4, 1, 7, 10], target = 6', expectedOutput: '[0, 3]' },
      ],
      starterCode: {
        Python: `def two_sum(nums: list[int], target: int) -> list[int]:\n    seen = {}\n    for i, num in enumerate(nums):\n        complement = target - num\n        if complement in seen:\n            return [seen[complement], i]\n        seen[num] = i\n    return []\n`,
        'C++': `#include <vector>\n#include <unordered_map>\nusing namespace std;\n\nvector<int> twoSum(vector<int>& nums, int target) {\n    unordered_map<int, int> seen;\n    for (int i = 0; i < (int)nums.size(); i++) {\n        int need = target - nums[i];\n        if (seen.count(need)) return {seen[need], i};\n        seen[nums[i]] = i;\n    }\n    return {};\n}\n`,
        Java: `import java.util.HashMap;\nimport java.util.Map;\n\nclass Solution {\n    public int[] twoSum(int[] nums, int target) {\n        Map<Integer, Integer> seen = new HashMap<>();\n        for (int i = 0; i < nums.length; i++) {\n            int need = target - nums[i];\n            if (seen.containsKey(need)) {\n                return new int[]{seen.get(need), i};\n            }\n            seen.put(nums[i], i);\n        }\n        return new int[]{};\n    }\n}\n`,
      },
      hints: [
        'Think about what number you need to pair with the current element nums[i].',
        'Store each visited value and its index in a hash map for O(1) complement lookups.',
        'Loop once: check if (target - nums[i]) already exists in the map before inserting nums[i].',
      ],
      expectedComplexity: 'O(n) time · O(n) space',
    },
    {
      id: 'longest-unique-substring',
      title: 'Longest Substring Without Repeats',
      topic: 'Sliding Window',
      difficulty: 'Intermediate',
      description:
        'Given a string s, compute the length of the longest contiguous substring that contains no duplicate characters.',
      constraints: [
        '0 <= s.length <= 5 * 10^4',
        's consists of printable ASCII characters',
        'Target runtime complexity: O(n)',
      ],
      examples: [
        {
          input: 's = "abcabcbb"',
          expectedOutput: '3',
          explanation: 'The longest substring without repeats is "abc", length 3.',
        },
        {
          input: 's = "bbbbb"',
          expectedOutput: '1',
          explanation: 'Only "b" can be formed without repeating.',
        },
      ],
      hiddenTests: [
        { input: 's = ""', expectedOutput: '0' },
        { input: 's = "pwwkew"', expectedOutput: '3' },
      ],
      starterCode: {
        Python: `def length_of_longest_substring(s: str) -> int:\n    # Maintain a sliding window with last-seen character indices\n    last_seen = {}\n    left = 0\n    best = 0\n    for right, ch in enumerate(s):\n        if ch in last_seen and last_seen[ch] >= left:\n            left = last_seen[ch] + 1\n        last_seen[ch] = right\n        best = max(best, right - left + 1)\n    return best\n`,
        'C++': `#include <string>\n#include <unordered_map>\n#include <algorithm>\nusing namespace std;\n\nint lengthOfLongestSubstring(string s) {\n    unordered_map<char, int> last;\n    int left = 0, best = 0;\n    for (int right = 0; right < (int)s.size(); right++) {\n        if (last.count(s[right]) && last[s[right]] >= left) {\n            left = last[s[right]] + 1;\n        }\n        last[s[right]] = right;\n        best = max(best, right - left + 1);\n    }\n    return best;\n}\n`,
        Java: `import java.util.HashMap;\nimport java.util.Map;\n\nclass Solution {\n    public int lengthOfLongestSubstring(String s) {\n        Map<Character, Integer> last = new HashMap<>();\n        int left = 0, best = 0;\n        for (int right = 0; right < s.length(); right++) {\n            char ch = s.charAt(right);\n            if (last.containsKey(ch) && last.get(ch) >= left) {\n                left = last.get(ch) + 1;\n            }\n            last.put(ch, right);\n            best = Math.max(best, right - left + 1);\n        }\n        return best;\n    }\n}\n`,
      },
      hints: [
        'Use two pointers (left and right) defining a valid duplicate-free window.',
        'Record the most recent index of each character to jump left forward efficiently.',
        'Ensure left never moves backward: only update when lastSeen[ch] >= left.',
      ],
      expectedComplexity: 'O(n) time · O(min(n, Σ)) space',
    },
    {
      id: 'course-schedule-cycle',
      title: 'Course Prerequisite Order Check',
      topic: 'Graphs & Topological Sort',
      difficulty: 'Advanced',
      description:
        'There are numCourses courses labeled 0 to numCourses - 1. Given prerequisite pairs [a, b] meaning you must take b before a, return true if it is possible to complete all courses (no cyclic dependency).',
      constraints: [
        '1 <= numCourses <= 2000',
        '0 <= prerequisites.length <= 5000',
        'Target runtime complexity: O(V + E)',
      ],
      examples: [
        {
          input: 'numCourses = 2, prerequisites = [[1, 0]]',
          expectedOutput: 'true',
          explanation: 'Take course 0 first, then course 1.',
        },
        {
          input: 'numCourses = 2, prerequisites = [[1, 0], [0, 1]]',
          expectedOutput: 'false',
          explanation: 'A cycle exists between course 0 and course 1.',
        },
      ],
      hiddenTests: [
        { input: 'numCourses = 4, prerequisites = [[1,0],[2,1],[3,2]]', expectedOutput: 'true' },
        { input: 'numCourses = 3, prerequisites = [[0,1],[1,2],[2,0]]', expectedOutput: 'false' },
      ],
      starterCode: {
        Python: `from collections import deque\n\ndef can_finish(num_courses: int, prerequisites: list[list[int]]) -> bool:\n    # Implement Kahn's algorithm (BFS topological sort)\n    pass\n`,
        'C++': `#include <vector>\n#include <queue>\nusing namespace std;\n\nbool canFinish(int numCourses, vector<vector<int>>& prerequisites) {\n    // Implement Kahn's algorithm\n    return false;\n}\n`,
        Java: `import java.util.*;\n\nclass Solution {\n    public boolean canFinish(int numCourses, int[][] prerequisites) {\n        // Implement Kahn's algorithm\n        return false;\n    }\n}\n`,
      },
      hints: [
        'Model courses as vertices and each [a, b] as a directed edge b -> a.',
        'Compute in-degree for every course and push all 0-indegree nodes into a queue.',
        'Count popped vertices; if visited == numCourses, the graph is acyclic (DAG).',
      ],
      expectedComplexity: 'O(V + E) time · O(V + E) space',
    },
  ];
}

export function buildDemoCodingProblem(topic: string, difficulty: Difficulty): CodingProblem {
  const bank = buildDemoCodingProblems();
  const match = bank.find((p) => p.difficulty === difficulty) ?? bank[0];
  return {
    ...match,
    id: `${slug(topic)}-${difficulty.toLowerCase()}-demo`,
    title: `${match.title} (${topic})`,
    topic,
    difficulty,
  };
}

export function buildDemoCodeEvaluation(params: {
  problem: CodingProblem;
  language: CodingLanguage;
  code: string;
}) {
  const { problem, code, language } = params;
  const trimmed = code.trim();
  const allTests = [...problem.examples, ...problem.hiddenTests];
  const hasPassStub = /pass\s*$|return false;\s*\}|return \{\};\s*\}/m.test(trimmed) && trimmed.length < 240;
  const hasLoop = /(for|while)\s*[\(\w]/.test(trimmed);
  const hasReturn = /return\s+/.test(trimmed);
  const hasDataStruct = /(seen|dict|map|Map|unordered_map|set|deque|queue|Queue|left|right)/.test(trimmed);

  let passedCount = 0;
  if (!hasPassStub && hasReturn && hasLoop && hasDataStruct) {
    passedCount = allTests.length;
  } else if (hasReturn && hasLoop) {
    passedCount = Math.max(1, allTests.length - 1);
  } else if (hasReturn && trimmed.length > 60) {
    passedCount = 1;
  }

  const overallStatus =
    passedCount === allTests.length
      ? 'Accepted'
      : passedCount >= 2
        ? 'Partial'
        : trimmed.length < 30
          ? 'Syntax Issue'
          : 'Needs Work';

  return {
    overallStatus,
    passedTests: passedCount,
    totalTests: allTests.length,
    summary: `Demo Static Review (${language}): Arbitrary student code is never executed on the server. Heuristic structure check matched ${passedCount}/${allTests.length} test cases.`,
    errorExplanations:
      passedCount === allTests.length
        ? []
        : [
            hasPassStub
              ? 'Starter stub detected — replace placeholder code with your core algorithm.'
              : 'Double-check edge cases such as empty input, duplicate values, and boundary indices.',
          ],
    complexity: {
      time: hasLoop ? 'Estimated O(n) – O(n log n)' : 'Undetermined',
      space: hasDataStruct ? 'Estimated O(n)' : 'Estimated O(1)',
    },
    testResults: allTests.map((t, idx) => ({
      caseNumber: idx + 1,
      input: t.input,
      expected: t.expectedOutput,
      actualEstimate: idx < passedCount ? t.expectedOutput : 'Mismatch / Incomplete logic',
      passed: idx < passedCount,
      note: idx < passedCount ? 'Matched static logic review (Demo Mode)' : 'Review loop & boundary condition',
    })),
    suggestions: [
      'Configure live Gemma 4 API access for line-by-line semantic code tracing and complexity proofs.',
      `Verify ${problem.expectedComplexity} against worst-case constraints.`,
    ],
  };
}
