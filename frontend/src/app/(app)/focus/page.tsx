'use client';

import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  CheckCircle2,
  Coins,
  Layers,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Timer as TimerIcon,
} from 'lucide-react';
import { useToast } from '@/components/providers/AppProviders';
import { CircularProgressRing } from '@/components/ui/UiElements';
import { extractApiError, focusApi, learningApi, tasksApi } from '@/lib/api';
import type { TaskCategory } from '@/types/habiterra';

const PRESETS = [15, 25, 30, 50];

export default function FocusPage() {
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const [mode, setMode] = useState<'timer' | 'learning'>('timer');
  const [plannedMinutes, setPlannedMinutes] = useState(25);
  const [customMinutes, setCustomMinutes] = useState(20);
  const [title, setTitle] = useState('Deep Study Sprint');
  const [category, setCategory] = useState<TaskCategory>('Academics');
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Learning & SM-2 Flashcards state
  const [newSubject, setNewSubject] = useState('DSA');
  const [newTopic, setNewTopic] = useState('');
  const [activeTopicId, setActiveTopicId] = useState<string>('');
  const [cardFront, setCardFront] = useState('');
  const [cardBack, setCardBack] = useState('');
  const [flippedCardId, setFlippedCardId] = useState<string | null>(null);
  const [quizType, setQuizType] = useState<'immediate' | 'delayed'>('immediate');
  const [quizTotal, setQuizTotal] = useState(10);
  const [quizCorrect, setQuizCorrect] = useState(8);

  const focusQuery = useQuery({
    queryKey: ['focus'],
    queryFn: focusApi.getState,
  });

  const tasksQuery = useQuery({
    queryKey: ['tasks', 'pending-for-focus'],
    queryFn: () => tasksApi.list({ status: 'pending' }),
  });

  const learningQuery = useQuery({
    queryKey: ['learning-topics'],
    queryFn: learningApi.getTopics,
  });

  const activeSession = focusQuery.data?.activeSession ?? null;

  useEffect(() => {
    if (!activeSession || activeSession.status !== 'active') return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [activeSession]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['focus'] });
    queryClient.invalidateQueries({ queryKey: ['wallet'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['analytics-weekly'] });
    queryClient.invalidateQueries({ queryKey: ['analytics-intelligence'] });
  };

  const startMutation = useMutation({
    mutationFn: focusApi.start,
    onSuccess: () => {
      setNowMs(Date.now());
      invalidate();
      pushToast('Focus session started! Stay calm and steady.');
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const pauseMutation = useMutation({
    mutationFn: focusApi.pause,
    onSuccess: () => {
      invalidate();
      pushToast('Session paused (interruption logged).', 'info');
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const resumeMutation = useMutation({
    mutationFn: focusApi.resume,
    onSuccess: () => {
      setNowMs(Date.now());
      invalidate();
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const completeMutation = useMutation({
    mutationFn: focusApi.complete,
    onSuccess: (res) => {
      invalidate();
      pushToast(res.message, res.rewardEligible ? 'success' : 'info');
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const cancelMutation = useMutation({
    mutationFn: focusApi.cancel,
    onSuccess: () => {
      invalidate();
      pushToast('Session reset.', 'info');
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const createTopicMutation = useMutation({
    mutationFn: () => learningApi.createTopic({ subject: newSubject, topic: newTopic }),
    onSuccess: (created) => {
      setNewTopic('');
      setActiveTopicId(created._id);
      queryClient.invalidateQueries({ queryKey: ['learning-topics'] });
      pushToast(`Topic "${created.topic}" added!`);
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const addCardMutation = useMutation({
    mutationFn: (topicId: string) =>
      learningApi.addFlashcard(topicId, { front: cardFront, back: cardBack }),
    onSuccess: () => {
      setCardFront('');
      setCardBack('');
      queryClient.invalidateQueries({ queryKey: ['learning-topics'] });
      pushToast('Flashcard added to SM-2 deck!');
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const reviewCardMutation = useMutation({
    mutationFn: ({ topicId, cardId, quality }: { topicId: string; cardId: string; quality: number }) =>
      learningApi.reviewFlashcard(topicId, cardId, quality),
    onSuccess: (res) => {
      setFlippedCardId(null);
      queryClient.invalidateQueries({ queryKey: ['learning-topics'] });
      queryClient.invalidateQueries({ queryKey: ['analytics-intelligence'] });
      pushToast(`SM-2 updated: next review in ${res.sm2.intervalDays} day(s).`);
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const recordQuizMutation = useMutation({
    mutationFn: (topicId: string) =>
      learningApi.recordQuiz(topicId, {
        quizType,
        totalQuestions: quizTotal,
        correctCount: quizCorrect,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['learning-topics'] });
      queryClient.invalidateQueries({ queryKey: ['analytics-intelligence'] });
      pushToast('Quiz score logged for retention analysis!');
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  let elapsedSeconds = 0;
  if (activeSession) {
    if (activeSession.status === 'paused') {
      elapsedSeconds = activeSession.accumulatedActiveSeconds;
    } else {
      const resumedAt = new Date(activeSession.lastResumedAt).getTime();
      const delta = Math.max(0, Math.floor((nowMs - resumedAt) / 1000));
      elapsedSeconds = activeSession.accumulatedActiveSeconds + delta;
    }
  }

  const totalTargetSeconds = (activeSession?.plannedMinutes ?? plannedMinutes) * 60;
  const remainingSeconds = Math.max(0, totalTargetSeconds - elapsedSeconds);
  const progressPercent = Math.min(100, (elapsedSeconds / Math.max(1, totalTargetSeconds)) * 100);

  const mins = String(Math.floor(remainingSeconds / 60)).padStart(2, '0');
  const secs = String(remainingSeconds % 60).padStart(2, '0');

  const handleSelectTask = (taskId: string) => {
    setSelectedTaskId(taskId);
    const found = tasksQuery.data?.find((t) => t._id === taskId);
    if (found) {
      setTitle(found.title);
      setCategory(found.category);
    }
  };

  const topics = learningQuery.data?.topics || [];
  const selectedTopic = topics.find((t) => t._id === activeTopicId) || topics[0] || null;
  const retention = learningQuery.data?.retention;

  return (
    <div className="space-y-6">
      {/* Sub-mode Pill Switcher inside Focus Sessions tab */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-full bg-[#FFFDF9] border border-[#D6BFA5]/60 p-1">
          <button
            onClick={() => setMode('timer')}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition cursor-pointer ${
              mode === 'timer' ? 'bg-[#244B3C] text-[#FFFDF9]' : 'text-[#594536]'
            }`}
          >
            <TimerIcon className="h-3.5 w-3.5" />
            Focus Timer
          </button>
          <button
            onClick={() => setMode('learning')}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition cursor-pointer ${
              mode === 'learning' ? 'bg-[#244B3C] text-[#FFFDF9]' : 'text-[#594536]'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Study & Flashcards (SM-2)
            {(retention?.dueCardsCount || 0) > 0 && (
              <span className="rounded-full bg-[#EBC8C8] px-2 py-0.5 text-[10px] text-[#594536]">
                {retention?.dueCardsCount} due
              </span>
            )}
          </button>
        </div>
      </div>

      {mode === 'timer' ? (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Main Interactive Focus Ring */}
          <div className="lg:col-span-7 habiterra-panel p-6 sm:p-8 flex flex-col items-center text-center space-y-6">
            <div className="flex items-center gap-2 rounded-full bg-[#F7F1E8] px-4 py-1.5 text-xs font-bold text-[#244B3C]">
              <TimerIcon className="h-4 w-4" />
              <span>
                {activeSession
                  ? `${activeSession.category} · ${activeSession.title}`
                  : 'Prepare Your Focus Block'}
              </span>
            </div>

            <CircularProgressRing
              percentage={activeSession ? progressPercent : 0}
              size={230}
              strokeWidth={14}
              label={`${mins}:${secs}`}
              sublabel={
                activeSession
                  ? activeSession.status === 'paused'
                    ? 'Paused'
                    : 'Remaining'
                  : `${plannedMinutes} min sprint`
              }
            />

            {!activeSession ? (
              <div className="w-full max-w-md space-y-4 text-left">
                <div>
                  <label className="block text-xs font-bold uppercase text-[#594536] mb-1.5">
                    Preset Duration
                  </label>
                  <div className="grid grid-cols-5 gap-2">
                    {PRESETS.map((p) => (
                      <button
                        type="button"
                        key={p}
                        onClick={() => setPlannedMinutes(p)}
                        className={`rounded-2xl border py-2.5 text-xs font-bold cursor-pointer ${
                          plannedMinutes === p
                            ? 'border-[#244B3C] bg-[#244B3C] text-[#FFFDF9]'
                            : 'border-[#D6BFA5] bg-[#F7F1E8]/60 text-[#594536]'
                        }`}
                      >
                        {p}m
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setPlannedMinutes(customMinutes)}
                      className={`rounded-2xl border py-2.5 text-xs font-bold cursor-pointer ${
                        !PRESETS.includes(plannedMinutes)
                          ? 'border-[#244B3C] bg-[#244B3C] text-[#FFFDF9]'
                          : 'border-[#D6BFA5] bg-[#F7F1E8]/60 text-[#594536]'
                      }`}
                    >
                      Custom
                    </button>
                  </div>
                  {!PRESETS.includes(plannedMinutes) && (
                    <div className="mt-2 flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        max={180}
                        value={customMinutes}
                        onChange={(e) => {
                          const val = Math.max(1, Math.min(180, Number(e.target.value) || 15));
                          setCustomMinutes(val);
                          setPlannedMinutes(val);
                        }}
                        className="w-28 rounded-xl border border-[#D6BFA5] bg-[#FFFDF9] px-3 py-1.5 text-sm"
                      />
                      <span className="text-xs text-[#907B67]">minutes (10+ min earns coins)</span>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-[#594536] mb-1">
                    Connect to a Task (Optional)
                  </label>
                  <select
                    value={selectedTaskId}
                    onChange={(e) => handleSelectTask(e.target.value)}
                    className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-3.5 py-2.5 text-sm"
                  >
                    <option value="">Standalone Focus Session</option>
                    {(tasksQuery.data || []).map((t) => (
                      <option key={t._id} value={t._id}>
                        {t.title} ({t.category})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold uppercase text-[#594536] mb-1">
                      Session Focus
                    </label>
                    <input
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-[#594536] mb-1">
                      Category
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as TaskCategory)}
                      className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-3.5 py-2.5 text-sm"
                    >
                      {['Academics', 'DSA', 'Development', 'Aptitude', 'Projects', 'Personal'].map(
                        (c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                </div>

                <button
                  onClick={() =>
                    startMutation.mutate({
                      taskId: selectedTaskId || undefined,
                      title: title.trim() || 'Deep Study Sprint',
                      category,
                      plannedMinutes,
                    })
                  }
                  disabled={startMutation.isPending}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#244B3C] px-6 py-3.5 text-sm font-bold text-[#FFFDF9] hover:bg-[#19392E] cursor-pointer"
                >
                  <Play className="h-4 w-4" />
                  Start Focus Session
                </button>
              </div>
            ) : (
              <div className="space-y-4 w-full max-w-md">
                <p className="text-xs text-[#907B67]">
                  Timestamp-synced ({Math.floor(elapsedSeconds / 60)}m {elapsedSeconds % 60}s elapsed ·{' '}
                  {activeSession.interruptionsCount || 0} interruption(s)).
                </p>
                <div className="flex flex-wrap justify-center gap-3">
                  {activeSession.status === 'active' ? (
                    <button
                      onClick={() => pauseMutation.mutate(activeSession._id)}
                      className="inline-flex items-center gap-2 rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-5 py-3 text-sm font-semibold text-[#594536] cursor-pointer"
                    >
                      <Pause className="h-4 w-4" />
                      Pause
                    </button>
                  ) : (
                    <button
                      onClick={() => resumeMutation.mutate(activeSession._id)}
                      className="inline-flex items-center gap-2 rounded-2xl bg-[#A8B9A0]/35 px-5 py-3 text-sm font-semibold text-[#19392E] cursor-pointer"
                    >
                      <Play className="h-4 w-4" />
                      Resume
                    </button>
                  )}

                  <button
                    onClick={() => completeMutation.mutate(activeSession._id)}
                    className="inline-flex items-center gap-2 rounded-2xl bg-[#244B3C] px-6 py-3 text-sm font-semibold text-[#FFFDF9] hover:bg-[#19392E] cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Complete Session
                  </button>

                  <button
                    onClick={() => cancelMutation.mutate(activeSession._id)}
                    className="inline-flex items-center gap-2 rounded-2xl border border-[#EBC8C8] px-4 py-3 text-sm font-semibold text-[#9b4444] cursor-pointer"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Reset
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Reward Rules & Session History */}
          <div className="lg:col-span-5 space-y-6">
            <div className="habiterra-card p-6 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#244B3C]">
                <Coins className="h-4 w-4" />
                <span>Server-Verified Focus Rewards</span>
              </div>
              <div className="space-y-2 text-xs">
                {[
                  ['15-minute focus sprint', '+10 Coins'],
                  ['25-minute Pomodoro sprint', '+18 Coins'],
                  ['30-minute DSA session', '+25 Coins'],
                  ['50-minute deep work block', '+40 Coins'],
                ].map(([label, reward]) => (
                  <div key={label} className="flex justify-between rounded-xl bg-[#F7F1E8] px-3.5 py-2">
                    <span className="text-[#594536]">{label}</span>
                    <span className="font-bold text-[#244B3C]">{reward}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="habiterra-panel p-6">
              <h3 className="text-base font-bold text-[#244B3C] mb-3">Recent Focus History</h3>
              {(focusQuery.data?.history || []).length === 0 ? (
                <div className="rounded-2xl bg-[#F7F1E8] p-6 text-center text-xs text-[#907B67]">
                  <Sparkles className="mx-auto h-6 w-6 mb-2 text-[#A8B9A0]" />
                  Complete your first focus session to see your study log here.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                  {(focusQuery.data?.history || []).map((s) => (
                    <div
                      key={s._id}
                      className="flex items-center justify-between rounded-2xl bg-[#F7F1E8] px-4 py-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-[#244B3C] truncate">{s.title}</p>
                        <p className="text-[#907B67]">
                          {s.category} · {s.actualMinutes}m ·{' '}
                          <span className="capitalize">{s.status}</span>
                        </p>
                      </div>
                      {s.coinsAwarded > 0 && (
                        <span className="rounded-full bg-[#A8B9A0]/30 px-2.5 py-1 font-bold text-[#19392E] shrink-0">
                          +{s.coinsAwarded}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Learning Effectiveness System (SM-2 Spaced Repetition + Quizzes + Mastery) */
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Subject/Topic List + Retention Recommendations */}
          <div className="lg:col-span-4 space-y-4">
            <div className="habiterra-panel p-5 space-y-3">
              <h3 className="font-bold text-[#244B3C] inline-flex items-center gap-2">
                <Layers className="h-4 w-4" />
                Subjects & Topics
              </h3>
              <div className="space-y-2">
                <input
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  placeholder="Subject (e.g., DSA, Java)"
                  className="w-full rounded-xl border border-[#D6BFA5] bg-[#FFFDF9] px-3 py-2 text-xs"
                />
                <div className="flex gap-2">
                  <input
                    value={newTopic}
                    onChange={(e) => setNewTopic(e.target.value)}
                    placeholder="Topic name..."
                    className="flex-1 rounded-xl border border-[#D6BFA5] bg-[#FFFDF9] px-3 py-2 text-xs"
                  />
                  <button
                    disabled={!newTopic.trim() || createTopicMutation.isPending}
                    onClick={() => createTopicMutation.mutate()}
                    className="rounded-xl bg-[#244B3C] px-3 py-2 text-xs font-bold text-[#FFFDF9] cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="space-y-2 pt-2">
                {topics.map((t) => (
                  <button
                    key={t._id}
                    onClick={() => setActiveTopicId(t._id)}
                    className={`w-full rounded-2xl border p-3 text-left transition cursor-pointer ${
                      selectedTopic?._id === t._id
                        ? 'border-[#244B3C] bg-[#A8B9A0]/20'
                        : 'border-[#D6BFA5]/50 bg-[#F7F1E8]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#244B3C]">{t.topic}</span>
                      <span className="rounded-full bg-[#FFFDF9] px-2 py-0.5 text-[10px] font-bold text-[#594536]">
                        {t.masteryScore}%
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#907B67]">
                      {t.subject} · {t.flashcards.length} cards · {t.quizAttempts.length} quizzes
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {retention && retention.recommendations.length > 0 && (
              <div className="habiterra-card p-5 space-y-2.5 bg-[#F3DEDC]/45">
                <p className="text-xs font-bold uppercase text-[#594536]">
                  Revision Recommendations
                </p>
                {retention.recommendations.map((rec, i) => (
                  <p key={i} className="text-xs text-[#594536]">
                    • <strong>{rec.topic}:</strong> {rec.reason}
                  </p>
                ))}
              </div>
            )}
          </div>

          {/* Right: SM-2 Flashcard Deck + Quiz Logger */}
          <div className="lg:col-span-8 space-y-6">
            {!selectedTopic ? (
              <div className="habiterra-panel p-10 text-center text-sm text-[#907B67]">
                Create your first study topic on the left to start building SM-2 flashcards and tracking quiz retention.
              </div>
            ) : (
              <>
                <div className="habiterra-panel p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="rounded-full bg-[#F7F1E8] px-3 py-1 text-xs font-bold text-[#907B67]">
                        {selectedTopic.subject}
                      </span>
                      <h3 className="mt-1 text-xl font-bold text-[#244B3C]">
                        {selectedTopic.topic}
                      </h3>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-[#907B67]">Topic Mastery</p>
                      <p className="text-2xl font-extrabold text-[#244B3C]">
                        {selectedTopic.masteryScore}%
                      </p>
                    </div>
                  </div>

                  {/* Add Flashcard */}
                  <div className="grid sm:grid-cols-2 gap-2.5 pt-2">
                    <input
                      value={cardFront}
                      onChange={(e) => setCardFront(e.target.value)}
                      placeholder="Flashcard question / prompt..."
                      className="rounded-xl border border-[#D6BFA5] bg-[#FFFDF9] px-3 py-2 text-xs"
                    />
                    <div className="flex gap-2">
                      <input
                        value={cardBack}
                        onChange={(e) => setCardBack(e.target.value)}
                        placeholder="Answer..."
                        className="flex-1 rounded-xl border border-[#D6BFA5] bg-[#FFFDF9] px-3 py-2 text-xs"
                      />
                      <button
                        disabled={!cardFront.trim() || !cardBack.trim() || addCardMutation.isPending}
                        onClick={() => addCardMutation.mutate(selectedTopic._id)}
                        className="rounded-xl bg-[#244B3C] px-4 py-2 text-xs font-bold text-[#FFFDF9] cursor-pointer"
                      >
                        Add Card
                      </button>
                    </div>
                  </div>

                  {/* Flashcards List with SM-2 Grading */}
                  <div className="space-y-3 pt-2">
                    {selectedTopic.flashcards.map((card) => {
                      const flipped = flippedCardId === card._id;
                      const isDue = new Date(card.nextReviewAt).getTime() <= nowMs;
                      return (
                        <div
                          key={card._id}
                          className="rounded-2xl border border-[#D6BFA5]/60 bg-[#F7F1E8]/75 p-4 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span
                              className={`rounded-full px-2.5 py-0.5 font-bold ${
                                isDue
                                  ? 'bg-[#F3DEDC] text-[#594536]'
                                  : 'bg-[#A8B9A0]/30 text-[#19392E]'
                              }`}
                            >
                              {isDue
                                ? 'Due for review'
                                : `Next in ${card.intervalDays}d (EF ${card.easeFactor})`}
                            </span>
                            <button
                              onClick={() => setFlippedCardId(flipped ? null : card._id)}
                              className="font-bold text-[#244B3C] hover:underline cursor-pointer"
                            >
                              {flipped ? 'Hide Answer' : 'Reveal Answer'}
                            </button>
                          </div>
                          <p className="text-sm font-bold text-[#244B3C]">{card.front}</p>
                          {flipped && (
                            <div className="space-y-3 pt-1">
                              <p className="rounded-xl bg-[#FFFDF9] p-3 text-sm text-[#594536]">
                                {card.back}
                              </p>
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                <span className="text-[#907B67] font-semibold mr-1">
                                  SM-2 Recall Grade:
                                </span>
                                {[
                                  { q: 1, label: '1 Forgot' },
                                  { q: 3, label: '3 Hard' },
                                  { q: 4, label: '4 Good' },
                                  { q: 5, label: '5 Easy' },
                                ].map((btn) => (
                                  <button
                                    key={btn.q}
                                    onClick={() =>
                                      reviewCardMutation.mutate({
                                        topicId: selectedTopic._id,
                                        cardId: card._id,
                                        quality: btn.q,
                                      })
                                    }
                                    className="rounded-xl border border-[#D6BFA5] bg-[#FFFDF9] px-3 py-1 font-bold text-[#244B3C] hover:bg-[#A8B9A0]/25 cursor-pointer"
                                  >
                                    {btn.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Immediate vs Delayed Quiz Retention Logger */}
                <div className="habiterra-panel p-6 space-y-4">
                  <h4 className="font-bold text-[#244B3C]">
                    Quiz Performance & Retention Comparison
                  </h4>
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <select
                      value={quizType}
                      onChange={(e) => setQuizType(e.target.value as 'immediate' | 'delayed')}
                      className="rounded-xl border border-[#D6BFA5] bg-[#FFFDF9] px-3 py-2"
                    >
                      <option value="immediate">Immediate Quiz (right after study)</option>
                      <option value="delayed">Delayed Quiz (24h+ later)</option>
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={quizCorrect}
                      onChange={(e) => setQuizCorrect(Number(e.target.value))}
                      className="w-20 rounded-xl border border-[#D6BFA5] bg-[#FFFDF9] px-3 py-2"
                    />
                    <span>/</span>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={quizTotal}
                      onChange={(e) => setQuizTotal(Number(e.target.value))}
                      className="w-20 rounded-xl border border-[#D6BFA5] bg-[#FFFDF9] px-3 py-2"
                    />
                    <button
                      onClick={() => recordQuizMutation.mutate(selectedTopic._id)}
                      className="rounded-xl bg-[#244B3C] px-4 py-2 font-bold text-[#FFFDF9] cursor-pointer"
                    >
                      Log Quiz Result
                    </button>
                  </div>

                  {selectedTopic.quizAttempts.length > 0 && (
                    <div className="grid sm:grid-cols-3 gap-2.5 text-xs">
                      {selectedTopic.quizAttempts.slice(-6).map((q) => (
                        <div key={q._id} className="rounded-xl bg-[#F7F1E8] px-3 py-2">
                          <p className="font-bold text-[#244B3C] capitalize">
                            {q.quizType} · {q.scorePercent}%
                          </p>
                          <p className="text-[#907B67]">
                            {q.correctCount}/{q.totalQuestions} correct
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
