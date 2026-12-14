import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  computeLevel,
  computeRecommendedDifficulty,
  computeStreak,
  evaluateUnlockedBadges,
  makeSafeId,
} from './adaptive';
import type {
  ActivityEvent,
  CampusDocCategory,
  CampusDocument,
  CodingSubmission,
  Difficulty,
  LeaderboardEntry,
  QuizAttempt,
  TopicMastery,
  UserProfile,
} from '../types';

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isFinite(parsed) ? parsed : Date.now();
  }
  return Date.now();
}

export async function ensureUserProfile(user: User, customName?: string): Promise<UserProfile> {
  const path = `userProfiles/${user.uid}`;
  const ref = doc(db, 'userProfiles', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    const isAdminUser =
      Boolean(user.emailVerified) &&
      (user.email ?? '').toLowerCase() === ADMIN_EMAIL.toLowerCase();

    const displayName = (customName || user.displayName || user.email?.split('@')[0] || 'Student').slice(0, 80);
    const today = new Date().toISOString().slice(0, 10);

    const newProfile: UserProfile = {
      uid: user.uid,
      email: (user.email || `${user.uid}@campusverse.local`).slice(0, 200),
      displayName,
      major: 'Computer Science',
      year: 'Undergraduate',
      photoURL: (user.photoURL || '').slice(0, 500),
      role: isAdminUser ? 'admin' : 'student',
      xp: 0,
      level: 1,
      streakDays: 1,
      longestStreak: 1,
      lastActiveDate: today,
      completedChallenges: 0,
      totalTimeMinutes: 0,
      totalQuizzes: 0,
      totalCorrectAnswers: 0,
      totalAnsweredQuestions: 0,
      earnedBadges: [],
      dailyChallengesCompleted: [],
    };

    const batch = writeBatch(db);
    batch.set(ref, {
      ...newProfile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'leaderboard', user.uid), {
      uid: user.uid,
      displayName,
      major: newProfile.major,
      xp: 0,
      weeklyXp: 0,
      level: 1,
      streakDays: 1,
      avgScore: 0,
      quizzesCompleted: 0,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return newProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateStudentProfileMeta(
  uid: string,
  updates: { displayName: string; major: string; year: string }
): Promise<void> {
  const path = `userProfiles/${uid}`;
  try {
    const cleanName = updates.displayName.trim().slice(0, 80) || 'Student';
    const cleanMajor = updates.major.trim().slice(0, 80);
    const cleanYear = updates.year.trim().slice(0, 40);
    const batch = writeBatch(db);
    batch.update(doc(db, 'userProfiles', uid), {
      displayName: cleanName,
      major: cleanMajor,
      year: cleanYear,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'leaderboard', uid), {
      displayName: cleanName,
      major: cleanMajor,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function loadUserDashboardData(uid: string): Promise<{
  attempts: QuizAttempt[];
  mastery: TopicMastery[];
  activity: ActivityEvent[];
  submissions: CodingSubmission[];
}> {
  try {
    const [attSnap, mastSnap, actSnap, subSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, 'quizAttempts'),
          where('userId', '==', uid),
          orderBy('createdAt', 'desc'),
          limit(40)
        )
      ),
      getDocs(
        query(collection(db, 'topicMastery'), where('userId', '==', uid), limit(40))
      ),
      getDocs(
        query(
          collection(db, 'activityEvents'),
          where('userId', '==', uid),
          orderBy('createdAt', 'desc'),
          limit(25)
        )
      ),
      getDocs(
        query(
          collection(db, 'codingSubmissions'),
          where('userId', '==', uid),
          orderBy('createdAt', 'desc'),
          limit(25)
        )
      ),
    ]);

    return {
      attempts: attSnap.docs.map((d) => {
        const data = d.data();
        return { ...(data as Omit<QuizAttempt, 'createdAtMs'>), createdAtMs: toMillis(data.createdAt) };
      }),
      mastery: mastSnap.docs.map((d) => {
        const data = d.data();
        return { ...(data as Omit<TopicMastery, 'updatedAtMs'>), updatedAtMs: toMillis(data.updatedAt) };
      }),
      activity: actSnap.docs.map((d) => {
        const data = d.data();
        return { ...(data as Omit<ActivityEvent, 'createdAtMs'>), createdAtMs: toMillis(data.createdAt) };
      }),
      submissions: subSnap.docs.map((d) => {
        const data = d.data();
        return { ...(data as Omit<CodingSubmission, 'createdAtMs'>), createdAtMs: toMillis(data.createdAt) };
      }),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'quizAttempts');
  }
}

export async function loadLeaderboard(): Promise<LeaderboardEntry[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'leaderboard'), orderBy('xp', 'desc'), limit(50))
    );
    return snap.docs.map((d) => d.data() as LeaderboardEntry);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'leaderboard');
  }
}

export async function loadCampusDocuments(isAdminUser: boolean): Promise<CampusDocument[]> {
  try {
    const q = isAdminUser
      ? query(collection(db, 'campusDocs'), limit(50))
      : query(collection(db, 'campusDocs'), where('verified', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          ...(data as Omit<CampusDocument, 'createdAtMs' | 'updatedAtMs'>),
          createdAtMs: toMillis(data.createdAt),
          updatedAtMs: toMillis(data.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'campusDocs');
  }
}

export async function createCampusDocument(input: {
  title: string;
  category: CampusDocCategory;
  content: string;
  sourceRef: string;
  uploadedBy: string;
}): Promise<CampusDocument> {
  const id = makeSafeId(`doc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const path = `campusDocs/${id}`;
  try {
    const payload = {
      id,
      title: input.title.trim().slice(0, 140),
      category: input.category,
      content: input.content.trim().slice(0, 6000),
      sourceRef: input.sourceRef.trim().slice(0, 200),
      uploadedBy: input.uploadedBy,
      verified: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'campusDocs', id), payload);
    const now = Date.now();
    return {
      ...payload,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function removeCampusDocument(docId: string): Promise<void> {
  const path = `campusDocs/${docId}`;
  try {
    await deleteDoc(doc(db, 'campusDocs', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function recordQuizCompletion(params: {
  profile: UserProfile;
  existingMastery: TopicMastery[];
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
}): Promise<{
  updatedProfile: UserProfile;
  newAttempt: QuizAttempt;
  updatedMastery: TopicMastery;
  newActivity: ActivityEvent;
}> {
  const { profile, existingMastery } = params;
  const scorePercent = Math.round((params.correctCount / Math.max(1, params.totalQuestions)) * 100);
  const attemptId = makeSafeId(`quiz_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const eventId = makeSafeId(`evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const masteryId = makeSafeId(`${profile.uid}_${params.topic.toLowerCase()}`);

  const prevMast = existingMastery.find((m) => m.id === masteryId || m.topic.toLowerCase() === params.topic.toLowerCase());
  const nextAttempts = (prevMast?.attempts ?? 0) + 1;
  const nextTotalQ = (prevMast?.totalQuestions ?? 0) + params.totalQuestions;
  const nextTotalC = (prevMast?.totalCorrect ?? 0) + params.correctCount;
  const nextAcc = Math.round((nextTotalC / Math.max(1, nextTotalQ)) * 100);
  const prevAcc = prevMast?.accuracyPercent ?? scorePercent;
  const recDiff = computeRecommendedDifficulty(nextAcc, nextAttempts);

  const { streakDays, today } = computeStreak(profile.lastActiveDate, profile.streakDays);
  const nextXp = profile.xp + params.xpEarned;
  const nextLevel = computeLevel(nextXp);
  const nextTotalQuizzes = profile.totalQuizzes + 1;
  const nextTotalCorrect = profile.totalCorrectAnswers + params.correctCount;
  const nextTotalAnswered = profile.totalAnsweredQuestions + params.totalQuestions;
  const nextAvg = Math.round((nextTotalCorrect / Math.max(1, nextTotalAnswered)) * 100);
  const nextTime = profile.totalTimeMinutes + Math.max(1, Math.round(params.durationSeconds / 60));

  const tempProfile: UserProfile = {
    ...profile,
    xp: nextXp,
    level: nextLevel,
    streakDays,
    longestStreak: Math.max(profile.longestStreak, streakDays),
    lastActiveDate: today,
    completedChallenges: profile.completedChallenges + 1,
    totalTimeMinutes: nextTime,
    totalQuizzes: nextTotalQuizzes,
    totalCorrectAnswers: nextTotalCorrect,
    totalAnsweredQuestions: nextTotalAnswered,
  };
  const earnedBadges = evaluateUnlockedBadges(tempProfile, { hadBattle: params.isBattle });
  const updatedProfile: UserProfile = { ...tempProfile, earnedBadges };

  const batch = writeBatch(db);
  batch.set(doc(db, 'quizAttempts', attemptId), {
    id: attemptId,
    userId: profile.uid,
    subject: params.subject.slice(0, 100),
    topic: params.topic.slice(0, 120),
    difficulty: params.difficulty,
    format: params.format.slice(0, 40),
    mode: params.mode,
    modelId: params.modelId.slice(0, 80),
    totalQuestions: params.totalQuestions,
    correctCount: params.correctCount,
    scorePercent,
    xpEarned: params.xpEarned,
    durationSeconds: Math.min(14400, Math.max(0, Math.round(params.durationSeconds))),
    isBattle: params.isBattle,
    createdAt: serverTimestamp(),
  });

  const targetMastId = prevMast?.id ?? masteryId;
  if (prevMast) {
    batch.update(doc(db, 'topicMastery', targetMastId), {
      attempts: nextAttempts,
      totalQuestions: nextTotalQ,
      totalCorrect: nextTotalC,
      accuracyPercent: nextAcc,
      previousAccuracy: prevAcc,
      recommendedDifficulty: recDiff,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(doc(db, 'topicMastery', targetMastId), {
      id: targetMastId,
      userId: profile.uid,
      subject: params.subject.slice(0, 100),
      topic: params.topic.slice(0, 120),
      attempts: nextAttempts,
      totalQuestions: nextTotalQ,
      totalCorrect: nextTotalC,
      accuracyPercent: nextAcc,
      previousAccuracy: prevAcc,
      recommendedDifficulty: recDiff,
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'activityEvents', eventId), {
    id: eventId,
    userId: profile.uid,
    type: params.isBattle ? 'battle' : 'quiz',
    title: `${params.topic.slice(0, 90)} · ${scorePercent}%`,
    detail: `${params.correctCount}/${params.totalQuestions} correct · ${params.difficulty}`,
    xpDelta: params.xpEarned,
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'userProfiles', profile.uid), {
    xp: nextXp,
    level: nextLevel,
    streakDays,
    longestStreak: updatedProfile.longestStreak,
    lastActiveDate: today,
    completedChallenges: updatedProfile.completedChallenges,
    totalTimeMinutes: nextTime,
    totalQuizzes: nextTotalQuizzes,
    totalCorrectAnswers: nextTotalCorrect,
    totalAnsweredQuestions: nextTotalAnswered,
    earnedBadges,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'leaderboard', profile.uid), {
    uid: profile.uid,
    displayName: profile.displayName.slice(0, 80),
    major: profile.major.slice(0, 80),
    xp: nextXp,
    weeklyXp: Math.min(1_000_000, params.xpEarned + Math.min(nextXp, 500)),
    level: nextLevel,
    streakDays,
    avgScore: nextAvg,
    quizzesCompleted: nextTotalQuizzes,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `quizAttempts/${attemptId}`);
  }

  const now = Date.now();
  return {
    updatedProfile,
    newAttempt: {
      id: attemptId,
      userId: profile.uid,
      subject: params.subject,
      topic: params.topic,
      difficulty: params.difficulty,
      format: params.format,
      mode: params.mode,
      modelId: params.modelId,
      totalQuestions: params.totalQuestions,
      correctCount: params.correctCount,
      scorePercent,
      xpEarned: params.xpEarned,
      durationSeconds: params.durationSeconds,
      isBattle: params.isBattle,
      createdAtMs: now,
    },
    updatedMastery: {
      id: targetMastId,
      userId: profile.uid,
      subject: params.subject,
      topic: params.topic,
      attempts: nextAttempts,
      totalQuestions: nextTotalQ,
      totalCorrect: nextTotalC,
      accuracyPercent: nextAcc,
      previousAccuracy: prevAcc,
      recommendedDifficulty: recDiff,
      updatedAtMs: now,
    },
    newActivity: {
      id: eventId,
      userId: profile.uid,
      type: params.isBattle ? 'battle' : 'quiz',
      title: `${params.topic} · ${scorePercent}%`,
      detail: `${params.correctCount}/${params.totalQuestions} correct · ${params.difficulty}`,
      xpDelta: params.xpEarned,
      createdAtMs: now,
    },
  };
}

export async function recordCodingSubmission(params: {
  profile: UserProfile;
  existingCodingCount: number;
  problemTitle: string;
  topic: string;
  difficulty: Difficulty;
  language: 'Python' | 'C++' | 'Java';
  code: string;
  mode: 'live' | 'demo';
  passedTests: number;
  totalTests: number;
  feedbackSummary: string;
  xpEarned: number;
}): Promise<{
  updatedProfile: UserProfile;
  submission: CodingSubmission;
  newActivity: ActivityEvent;
}> {
  const { profile } = params;
  const subId = makeSafeId(`code_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const evtId = makeSafeId(`evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);

  const { streakDays, today } = computeStreak(profile.lastActiveDate, profile.streakDays);
  const nextXp = profile.xp + params.xpEarned;
  const nextLevel = computeLevel(nextXp);
  const tempProfile: UserProfile = {
    ...profile,
    xp: nextXp,
    level: nextLevel,
    streakDays,
    longestStreak: Math.max(profile.longestStreak, streakDays),
    lastActiveDate: today,
    completedChallenges: profile.completedChallenges + 1,
    totalTimeMinutes: profile.totalTimeMinutes + 10,
  };
  const earnedBadges = evaluateUnlockedBadges(tempProfile, {
    codingCount: params.existingCodingCount + 1,
  });
  const updatedProfile: UserProfile = { ...tempProfile, earnedBadges };
  const avg =
    profile.totalAnsweredQuestions > 0
      ? Math.round((profile.totalCorrectAnswers / profile.totalAnsweredQuestions) * 100)
      : 0;

  const batch = writeBatch(db);
  batch.set(doc(db, 'codingSubmissions', subId), {
    id: subId,
    userId: profile.uid,
    problemTitle: params.problemTitle.slice(0, 140),
    topic: params.topic.slice(0, 100),
    difficulty: params.difficulty,
    language: params.language,
    code: params.code.slice(0, 12000),
    mode: params.mode,
    passedTests: params.passedTests,
    totalTests: params.totalTests,
    feedbackSummary: params.feedbackSummary.slice(0, 1200),
    xpEarned: params.xpEarned,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'activityEvents', evtId), {
    id: evtId,
    userId: profile.uid,
    type: 'coding',
    title: `${params.problemTitle.slice(0, 90)}`,
    detail: `${params.language} · ${params.passedTests}/${params.totalTests} cases matched`,
    xpDelta: params.xpEarned,
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'userProfiles', profile.uid), {
    xp: nextXp,
    level: nextLevel,
    streakDays,
    longestStreak: updatedProfile.longestStreak,
    lastActiveDate: today,
    completedChallenges: updatedProfile.completedChallenges,
    totalTimeMinutes: updatedProfile.totalTimeMinutes,
    earnedBadges,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'leaderboard', profile.uid), {
    uid: profile.uid,
    displayName: profile.displayName.slice(0, 80),
    major: profile.major.slice(0, 80),
    xp: nextXp,
    weeklyXp: Math.min(1_000_000, params.xpEarned + Math.min(nextXp, 500)),
    level: nextLevel,
    streakDays,
    avgScore: avg,
    quizzesCompleted: profile.totalQuizzes,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `codingSubmissions/${subId}`);
  }

  const now = Date.now();
  return {
    updatedProfile,
    submission: {
      id: subId,
      userId: profile.uid,
      problemTitle: params.problemTitle,
      topic: params.topic,
      difficulty: params.difficulty,
      language: params.language,
      code: params.code,
      mode: params.mode,
      passedTests: params.passedTests,
      totalTests: params.totalTests,
      feedbackSummary: params.feedbackSummary,
      xpEarned: params.xpEarned,
      createdAtMs: now,
    },
    newActivity: {
      id: evtId,
      userId: profile.uid,
      type: 'coding',
      title: params.problemTitle,
      detail: `${params.language} · ${params.passedTests}/${params.totalTests} cases matched`,
      xpDelta: params.xpEarned,
      createdAtMs: now,
    },
  };
}

export async function claimDailyChallengeInFirestore(
  profile: UserProfile,
  challengeId: string,
  title: string,
  xpReward: number
): Promise<{ updatedProfile: UserProfile; newActivity: ActivityEvent }> {
  const nextDaily = Array.from(new Set([...profile.dailyChallengesCompleted, challengeId])).slice(0, 30);
  const nextXp = profile.xp + xpReward;
  const nextLevel = computeLevel(nextXp);
  const evtId = makeSafeId(`chg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  const avg =
    profile.totalAnsweredQuestions > 0
      ? Math.round((profile.totalCorrectAnswers / profile.totalAnsweredQuestions) * 100)
      : 0;

  const batch = writeBatch(db);
  batch.update(doc(db, 'userProfiles', profile.uid), {
    xp: nextXp,
    level: nextLevel,
    completedChallenges: profile.completedChallenges + 1,
    dailyChallengesCompleted: nextDaily,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'activityEvents', evtId), {
    id: evtId,
    userId: profile.uid,
    type: 'challenge',
    title: `Completed: ${title.slice(0, 90)}`,
    detail: 'Daily learning challenge reward claimed',
    xpDelta: xpReward,
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'leaderboard', profile.uid), {
    xp: nextXp,
    level: nextLevel,
    avgScore: avg,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `userProfiles/${profile.uid}`);
  }

  return {
    updatedProfile: {
      ...profile,
      xp: nextXp,
      level: nextLevel,
      completedChallenges: profile.completedChallenges + 1,
      dailyChallengesCompleted: nextDaily,
    },
    newActivity: {
      id: evtId,
      userId: profile.uid,
      type: 'challenge',
      title: `Completed: ${title}`,
      detail: 'Daily learning challenge reward claimed',
      xpDelta: xpReward,
      createdAtMs: Date.now(),
    },
  };
}
