import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut as firebaseSignOut } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import {
  auth,
  isFirebaseQuotaError,
  testFirestoreConnection,
} from './lib/firebase';
import {
  claimDailyChallengeInFirestore,
  createCampusDocument,
  ensureUserProfile,
  loadCampusDocuments,
  loadLeaderboard,
  loadUserDashboardData,
  recordCodingSubmission,
  recordQuizCompletion,
  removeCampusDocument,
  updateStudentProfileMeta,
} from './lib/dataService';
import {
  computeLevel,
  computeRecommendedDifficulty,
  computeStreak,
  evaluateUnlockedBadges,
  makeSafeId,
} from './lib/adaptive';
import {
  SAMPLE_DEMO_ACTIVITY,
  SAMPLE_DEMO_ATTEMPTS,
  SAMPLE_DEMO_MASTERY,
  SAMPLE_DEMO_PROFILE,
  SAMPLE_DEMO_SUBMISSIONS,
  SAMPLE_LEADERBOARD,
  SAMPLE_VERIFIED_DOCS,
} from './lib/demoSeed';
import type {
  ActivityEvent,
  AiStatusReport,
  ArenaPreset,
  CampusDocCategory,
  CampusDocument,
  CodingLanguage,
  CodingSubmission,
  Difficulty,
  LeaderboardEntry,
  NavSection,
  QuizAttempt,
  TopicMastery,
  UserProfile,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { AuthGateModal } from './components/AuthGateModal';
import { DashboardView } from './views/DashboardView';
import { ExamArenaView } from './views/ExamArenaView';
import { AdaptiveEngineView } from './views/AdaptiveEngineView';
import { CodingLabView } from './views/CodingLabView';
import { CampusAssistantView } from './views/CampusAssistantView';
import { GamificationView } from './views/GamificationView';
import { AnalyticsView } from './views/AnalyticsView';
import { ProfileView } from './views/ProfileView';

function WorkspaceApp() {
  const [active, setActive] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [isGuest, setIsGuest] = useState(true);

  const [aiStatus, setAiStatus] = useState<AiStatusReport | null>(null);
  const [refreshingAi, setRefreshingAi] = useState(false);

  const [profile, setProfile] = useState<UserProfile>(SAMPLE_DEMO_PROFILE);
  const [attempts, setAttempts] = useState<QuizAttempt[]>(SAMPLE_DEMO_ATTEMPTS);
  const [mastery, setMastery] = useState<TopicMastery[]>(SAMPLE_DEMO_MASTERY);
  const [activity, setActivity] = useState<ActivityEvent[]>(SAMPLE_DEMO_ACTIVITY);
  const [submissions, setSubmissions] = useState<CodingSubmission[]>(SAMPLE_DEMO_SUBMISSIONS);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>(SAMPLE_LEADERBOARD);
  const [campusDocs, setCampusDocs] = useState<CampusDocument[]>(SAMPLE_VERIFIED_DOCS);

  const [arenaPreset, setArenaPreset] = useState<ArenaPreset | null>(null);
  const [toast, setToast] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);

  const showToast = useCallback((kind: 'success' | 'error', message: string) => {
    setToast({ kind, message });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4000);
  }, []);

  const fetchAiStatus = useCallback(async (force = false) => {
    setRefreshingAi(true);
    try {
      const res = await fetch(`/api/ai/status${force ? '?refresh=1' : ''}`);
      if (res.ok) {
        const report = (await res.json()) as AiStatusReport;
        setAiStatus(report);
      }
    } catch {
      // keep previous state silently
    } finally {
      setRefreshingAi(false);
    }
  }, []);

  useEffect(() => {
    testFirestoreConnection();
    fetchAiStatus(false);
  }, [fetchAiStatus]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setIsGuest(true);
        setProfile(SAMPLE_DEMO_PROFILE);
        setAttempts(SAMPLE_DEMO_ATTEMPTS);
        setMastery(SAMPLE_DEMO_MASTERY);
        setActivity(SAMPLE_DEMO_ACTIVITY);
        setSubmissions(SAMPLE_DEMO_SUBMISSIONS);
        setLeaderboard(SAMPLE_LEADERBOARD);
        setCampusDocs(SAMPLE_VERIFIED_DOCS);
        setAuthReady(true);
        return;
      }

      if (!user.emailVerified) {
        setAuthReady(true);
        return;
      }

      try {
        const userProfile = await ensureUserProfile(user);
        setIsGuest(false);
        setProfile(userProfile);

        const [dash, board, docs] = await Promise.all([
          loadUserDashboardData(user.uid),
          loadLeaderboard(),
          loadCampusDocuments(userProfile.role === 'admin'),
        ]);

        setAttempts(dash.attempts);
        setMastery(dash.mastery);
        setActivity(dash.activity);
        setSubmissions(dash.submissions);
        setLeaderboard(board.length > 0 ? board : []);
        setCampusDocs(docs.length > 0 ? docs : SAMPLE_VERIFIED_DOCS);
      } catch (err) {
        if (isFirebaseQuotaError(err)) {
          showToast('error', 'Firestore daily free-tier quota exceeded. Resets at midnight Pacific.');
        } else {
          showToast('error', 'Unable to load cloud profile. Running in local preview.');
        }
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, [showToast]);

  const handleLaunchArenaPreset = useCallback((preset: ArenaPreset) => {
    setArenaPreset(preset);
    if (preset.autoBattle) {
      setActive('gamification');
    } else {
      setActive('arena');
    }
  }, []);

  const handleCompleteQuiz = useCallback(
    async (payload: {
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
    }) => {
      if (!isGuest) {
        try {
          const result = await recordQuizCompletion({
            profile,
            existingMastery: mastery,
            ...payload,
          });
          setProfile(result.updatedProfile);
          setAttempts((prev) => [result.newAttempt, ...prev]);
          setMastery((prev) => {
            const exists = prev.some((m) => m.id === result.updatedMastery.id);
            return exists
              ? prev.map((m) => (m.id === result.updatedMastery.id ? result.updatedMastery : m))
              : [result.updatedMastery, ...prev];
          });
          setActivity((prev) => [result.newActivity, ...prev]);
          const refreshedBoard = await loadLeaderboard();
          setLeaderboard(refreshedBoard);
          showToast('success', `Saved to cloud · Earned +${payload.xpEarned} XP`);
        } catch (err) {
          showToast(
            'error',
            isFirebaseQuotaError(err)
              ? 'Firestore quota exceeded — progress not saved.'
              : 'Could not save quiz attempt to Firestore.'
          );
        }
        return;
      }

      // Guest preview local state update
      const scorePercent = Math.round(
        (payload.correctCount / Math.max(1, payload.totalQuestions)) * 100
      );
      const { streakDays, today } = computeStreak(profile.lastActiveDate, profile.streakDays);
      const nextXp = profile.xp + payload.xpEarned;
      const tempProfile: UserProfile = {
        ...profile,
        xp: nextXp,
        level: computeLevel(nextXp),
        streakDays,
        longestStreak: Math.max(profile.longestStreak, streakDays),
        lastActiveDate: today,
        completedChallenges: profile.completedChallenges + 1,
        totalTimeMinutes: profile.totalTimeMinutes + Math.max(1, Math.round(payload.durationSeconds / 60)),
        totalQuizzes: profile.totalQuizzes + 1,
        totalCorrectAnswers: profile.totalCorrectAnswers + payload.correctCount,
        totalAnsweredQuestions: profile.totalAnsweredQuestions + payload.totalQuestions,
      };
      const earnedBadges = evaluateUnlockedBadges(tempProfile, { hadBattle: payload.isBattle });
      setProfile({ ...tempProfile, earnedBadges });

      const newAtt: QuizAttempt = {
        id: makeSafeId(`guest_q_${Date.now()}`),
        userId: profile.uid,
        subject: payload.subject,
        topic: payload.topic,
        difficulty: payload.difficulty,
        format: payload.format,
        mode: payload.mode,
        modelId: payload.modelId,
        totalQuestions: payload.totalQuestions,
        correctCount: payload.correctCount,
        scorePercent,
        xpEarned: payload.xpEarned,
        durationSeconds: payload.durationSeconds,
        isBattle: payload.isBattle,
        createdAtMs: Date.now(),
      };
      setAttempts((prev) => [newAtt, ...prev]);

      setMastery((prev) => {
        const existing = prev.find((m) => m.topic.toLowerCase() === payload.topic.toLowerCase());
        if (existing) {
          const totalQ = existing.totalQuestions + payload.totalQuestions;
          const totalC = existing.totalCorrect + payload.correctCount;
          const acc = Math.round((totalC / Math.max(1, totalQ)) * 100);
          return prev.map((m) =>
            m.id === existing.id
              ? {
                  ...m,
                  attempts: m.attempts + 1,
                  totalQuestions: totalQ,
                  totalCorrect: totalC,
                  previousAccuracy: m.accuracyPercent,
                  accuracyPercent: acc,
                  recommendedDifficulty: computeRecommendedDifficulty(acc, m.attempts + 1),
                  updatedAtMs: Date.now(),
                }
              : m
          );
        }
        return [
          {
            id: makeSafeId(`guest_m_${Date.now()}`),
            userId: profile.uid,
            subject: payload.subject,
            topic: payload.topic,
            attempts: 1,
            totalQuestions: payload.totalQuestions,
            totalCorrect: payload.correctCount,
            accuracyPercent: scorePercent,
            previousAccuracy: scorePercent,
            recommendedDifficulty: computeRecommendedDifficulty(scorePercent, 1),
            updatedAtMs: Date.now(),
          },
          ...prev,
        ];
      });

      setActivity((prev) => [
        {
          id: makeSafeId(`guest_act_${Date.now()}`),
          userId: profile.uid,
          type: payload.isBattle ? 'battle' : 'quiz',
          title: `${payload.topic} · ${scorePercent}%`,
          detail: `${payload.correctCount}/${payload.totalQuestions} correct · Guest Preview`,
          xpDelta: payload.xpEarned,
          createdAtMs: Date.now(),
        },
        ...prev,
      ]);
      showToast('success', `Preview updated (+${payload.xpEarned} XP). Sign in to save permanently.`);
    },
    [isGuest, profile, mastery, showToast]
  );

  const handleRecordSubmission = useCallback(
    async (payload: {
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
    }) => {
      if (!isGuest) {
        try {
          const result = await recordCodingSubmission({
            profile,
            existingCodingCount: submissions.length,
            ...payload,
          });
          setProfile(result.updatedProfile);
          setSubmissions((prev) => [result.submission, ...prev]);
          setActivity((prev) => [result.newActivity, ...prev]);
          showToast('success', `Coding review saved · +${payload.xpEarned} XP`);
        } catch {
          showToast('error', 'Could not persist coding submission to Firestore.');
        }
        return;
      }

      const nextXp = profile.xp + payload.xpEarned;
      setProfile((prev) => ({
        ...prev,
        xp: nextXp,
        level: computeLevel(nextXp),
        completedChallenges: prev.completedChallenges + 1,
        earnedBadges: evaluateUnlockedBadges(
          { ...prev, xp: nextXp },
          { codingCount: submissions.length + 1 }
        ),
      }));
      setSubmissions((prev) => [
        {
          id: makeSafeId(`guest_sub_${Date.now()}`),
          userId: profile.uid,
          ...payload,
          createdAtMs: Date.now(),
        },
        ...prev,
      ]);
      showToast('success', `Static check complete (+${payload.xpEarned} XP in preview).`);
    },
    [isGuest, profile, submissions.length, showToast]
  );

  const handleClaimChallenge = useCallback(
    async (challengeId: string, title: string, xpReward: number) => {
      if (profile.dailyChallengesCompleted.includes(challengeId)) return;
      if (!isGuest) {
        try {
          const res = await claimDailyChallengeInFirestore(profile, challengeId, title, xpReward);
          setProfile(res.updatedProfile);
          setActivity((prev) => [res.newActivity, ...prev]);
          const board = await loadLeaderboard();
          setLeaderboard(board);
          showToast('success', `Claimed +${xpReward} XP for ${title}`);
        } catch {
          showToast('error', 'Unable to claim challenge reward right now.');
        }
        return;
      }

      const nextXp = profile.xp + xpReward;
      setProfile((prev) => ({
        ...prev,
        xp: nextXp,
        level: computeLevel(nextXp),
        completedChallenges: prev.completedChallenges + 1,
        dailyChallengesCompleted: [...prev.dailyChallengesCompleted, challengeId],
      }));
      showToast('success', `Preview claimed +${xpReward} XP.`);
    },
    [isGuest, profile, showToast]
  );

  const handleAddCampusDoc = useCallback(
    async (input: {
      title: string;
      category: CampusDocCategory;
      content: string;
      sourceRef: string;
    }) => {
      const created = await createCampusDocument({
        ...input,
        uploadedBy: profile.uid,
      });
      setCampusDocs((prev) => [created, ...prev.filter((d) => !d.id.startsWith('sample_doc_'))]);
      showToast('success', 'Verified campus document published.');
    },
    [profile.uid, showToast]
  );

  const handleDeleteCampusDoc = useCallback(
    async (docId: string) => {
      await removeCampusDocument(docId);
      setCampusDocs((prev) => prev.filter((d) => d.id !== docId));
      showToast('success', 'Campus document removed.');
    },
    [showToast]
  );

  const handleSaveProfile = useCallback(
    async (updates: { displayName: string; major: string; year: string }) => {
      if (!isGuest) {
        await updateStudentProfileMeta(profile.uid, updates);
      }
      setProfile((prev) => ({
        ...prev,
        displayName: updates.displayName.trim() || prev.displayName,
        major: updates.major.trim(),
        year: updates.year.trim(),
      }));
      setLeaderboard((prev) =>
        prev.map((entry) =>
          entry.uid === profile.uid
            ? { ...entry, displayName: updates.displayName.trim() || entry.displayName, major: updates.major.trim() }
            : entry
        )
      );
    },
    [isGuest, profile.uid]
  );

  const handleSignOut = useCallback(async () => {
    await firebaseSignOut(auth);
    showToast('success', 'Signed out cleanly.');
  }, [showToast]);

  return (
    <div className="min-h-screen campus-backdrop text-slate-100 flex">
      <Sidebar
        active={active}
        onSelect={setActive}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        profile={profile}
        isGuest={isGuest}
        onOpenAuth={() => setAuthModalOpen(true)}
      />

      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        <TopBar
          active={active}
          aiStatus={aiStatus}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onQuickLaunchArena={() => setActive('arena')}
          onOpenStatusView={() => setActive('profile')}
        />

        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-8">
          {!authReady ? (
            <div className="py-24 text-center text-sm text-slate-400">
              Initializing CampusVerse workspace…
            </div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={active}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              >
                {active === 'dashboard' && (
                  <DashboardView
                    profile={profile}
                    attempts={attempts}
                    mastery={mastery}
                    activity={activity}
                    isGuest={isGuest}
                    onNavigate={setActive}
                    onLaunchArenaPreset={handleLaunchArenaPreset}
                    onOpenAuth={() => setAuthModalOpen(true)}
                  />
                )}
                {active === 'arena' && (
                  <ExamArenaView
                    aiStatus={aiStatus}
                    onRefreshAi={() => fetchAiStatus(true)}
                    refreshingAi={refreshingAi}
                    preset={arenaPreset}
                    onClearPreset={() => setArenaPreset(null)}
                    attempts={attempts}
                    onCompleteQuiz={handleCompleteQuiz}
                  />
                )}
                {active === 'adaptive' && (
                  <AdaptiveEngineView
                    profile={profile}
                    mastery={mastery}
                    aiStatus={aiStatus}
                    onRefreshAi={() => fetchAiStatus(true)}
                    refreshingAi={refreshingAi}
                    onLaunchArenaPreset={handleLaunchArenaPreset}
                  />
                )}
                {active === 'coding' && (
                  <CodingLabView
                    aiStatus={aiStatus}
                    onRefreshAi={() => fetchAiStatus(true)}
                    refreshingAi={refreshingAi}
                    submissions={submissions}
                    onRecordSubmission={handleRecordSubmission}
                  />
                )}
                {active === 'assistant' && (
                  <CampusAssistantView
                    profile={profile}
                    isGuest={isGuest}
                    campusDocs={campusDocs}
                    aiStatus={aiStatus}
                    onRefreshAi={() => fetchAiStatus(true)}
                    refreshingAi={refreshingAi}
                    onAddDocument={handleAddCampusDoc}
                    onDeleteDocument={handleDeleteCampusDoc}
                  />
                )}
                {active === 'gamification' && (
                  <GamificationView
                    profile={profile}
                    leaderboard={leaderboard}
                    isGuest={isGuest}
                    onClaimChallenge={handleClaimChallenge}
                    onNavigate={setActive}
                    onLaunchArenaPreset={handleLaunchArenaPreset}
                    onCompleteBattle={handleCompleteQuiz}
                  />
                )}
                {active === 'analytics' && (
                  <AnalyticsView
                    profile={profile}
                    attempts={attempts}
                    mastery={mastery}
                  />
                )}
                {active === 'profile' && (
                  <ProfileView
                    profile={profile}
                    isGuest={isGuest}
                    aiStatus={aiStatus}
                    refreshingAi={refreshingAi}
                    onRefreshAi={() => fetchAiStatus(true)}
                    onSaveProfile={handleSaveProfile}
                    onOpenAuth={() => setAuthModalOpen(true)}
                    onSignOut={handleSignOut}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          )}
        </main>
      </div>

      <AuthGateModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={(p) => {
          setProfile(p);
          setIsGuest(false);
          showToast('success', `Welcome back, ${p.displayName}!`);
        }}
        onContinueGuest={() => setIsGuest(true)}
      />

      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl border text-xs font-medium shadow-2xl flex items-center gap-2 backdrop-blur-md ${
            toast.kind === 'success'
              ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-100'
              : 'bg-rose-950/90 border-rose-500/40 text-rose-100'
          }`}
          role="status"
        >
          {toast.kind === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}
