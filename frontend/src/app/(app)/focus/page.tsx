'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Coins,
  Flame,
  Layers,
  Pause,
  Play,
  Plus,
  ShieldCheck,
  Sparkles,
  Timer as TimerIcon,
  XCircle,
} from 'lucide-react';
import { useToast } from '@/components/providers/AppProviders';
import { CircularProgressRing } from '@/components/ui/UiElements';
import { extractApiError, focusApi, learningApi, tasksApi } from '@/lib/api';
import type { TaskCategory } from '@/types/habiterra';

const PRESETS = [15, 25, 30, 50];

function FocusPageContent() {
  const searchParams = useSearchParams();
  const initialTaskParam = searchParams.get('taskId') || '';
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const [mode, setMode] = useState<'timer' | 'learning'>('timer');
  const [plannedMinutes, setPlannedMinutes] = useState(15);
  const [customMinutes, setCustomMinutes] = useState(20);
  const [selectedTaskId, setSelectedTaskId] = useState(initialTaskParam);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [lastOutcome, setLastOutcome] = useState<{
    type: 'completed' | 'interrupted';
    taskTitle: string;
    minutes: number;
    coinsAwarded: number;
    message: string;
  } | null>(null);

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

  const availableTasks = useMemo(
    () => (tasksQuery.data || []).filter((t) => t.status === 'pending'),
    [tasksQuery.data]
  );

  const effectiveSelectedTaskId = useMemo(() => {
    if (selectedTaskId && availableTasks.some((t) => t._id === selectedTaskId)) {
      return selectedTaskId;
    }
    return availableTasks[0]?._id || '';
  }, [selectedTaskId, availableTasks]);

  const selectedTask = useMemo(
    () => availableTasks.find((t) => t._id === effectiveSelectedTaskId) || null,
    [availableTasks, effectiveSelectedTaskId]
  );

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
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
    queryClient.invalidateQueries({ queryKey: ['consistency'] });
    queryClient.invalidateQueries({ queryKey: ['wallet'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['analytics-weekly'] });
    queryClient.invalidateQueries({ queryKey: ['analytics-intelligence'] });
  };

  const startMutation = useMutation({
    mutationFn: focusApi.start,
    onSuccess: () => {
      setLastOutcome(null);
      setNowMs(Date.now());
      invalidate();
      pushToast('Focus session started! Complete the full timer without exiting early.');
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const pauseMutation = useMutation({
    mutationFn: focusApi.pause,
    onSuccess: () => {
      invalidate();
      pushToast('Session paused (timer progress preserved).', 'info');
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
      setLastOutcome({
        type: 'completed',
        taskTitle: res.task?.title || res.session.title,
        minutes: res.session.actualDuration || res.session.actualMinutes || res.session.plannedMinutes,
        coinsAwarded: res.coinsAwarded,
        message: res.message,
      });
      pushToast(res.message, res.coinsAwarded > 0 ? 'success' : 'info');
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) =>
      focusApi.cancel(id, 'Student exited focus session before countdown finished'),
    onSuccess: (res) => {
      invalidate();
      setLastOutcome({
        type: 'interrupted',
        taskTitle: res.session.title,
        minutes: res.session.actualDuration || res.session.actualMinutes || 0,
        coinsAwarded: 0,
        message: res.message,
      });
      pushToast('Session interrupted early. 0 coins earned.', 'info');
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
  const timerFinished = Boolean(activeSession && remainingSeconds === 0);

  const mins = String(Math.floor(remainingSeconds / 60)).padStart(2, '0');
  const secs = String(remainingSeconds % 60).padStart(2, '0');

  const handleSelectTask = (taskId: string) => {
    setSelectedTaskId(taskId);
    const found = availableTasks.find((t) => t._id === taskId);
    if (found?.taskType === 'consistency' && found.requiredDailyFocusMinutes) {
      setPlannedMinutes(found.requiredDailyFocusMinutes);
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
                  : 'Task-Linked Focus Session'}
              </span>
            </div>

            {lastOutcome && !activeSession && (
              <div
                className={`w-full max-w-md rounded-2xl border p-4 text-left space-y-1.5 ${
                  lastOutcome.type === 'completed'
                    ? 'border-[#244B3C] bg-[#A8B9A0]/25'
                    : 'border-[#EBC8C8] bg-[#F3DEDC]/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#244B3C]">
                    {lastOutcome.type === 'completed' ? (
                      <CheckCircle2 className="h-4 w-4 text-[#244B3C]" />
                    ) : (
                      <XCircle className="h-4 w-4 text-[#9b4444]" />
                    )}
                    {lastOutcome.type === 'completed'
                      ? 'Focus Session Verified!'
                      : 'Session Interrupted — 0 Coins Earned'}
                  </span>
                  {lastOutcome.coinsAwarded > 0 && (
                    <span className="rounded-full bg-[#244B3C] px-2.5 py-0.5 text-xs font-bold text-[#FFFDF9]">
                      +{lastOutcome.coinsAwarded} Coins
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#594536]">
                  Linked Task: <strong>{lastOutcome.taskTitle}</strong> · {lastOutcome.minutes}m recorded
                </p>
                <p className="text-xs text-[#594536]">{lastOutcome.message}</p>
              </div>
            )}

            <CircularProgressRing
              percentage={activeSession ? progressPercent : 0}
              size={230}
              strokeWidth={14}
              label={`${mins}:${secs}`}
              sublabel={
                activeSession
                  ? timerFinished
                    ? 'Complete!'
                    : activeSession.status === 'paused'
                    ? 'Paused'
                    : 'Remaining'
                  : `${plannedMinutes} min session`
              }
            />

            {!activeSession ? (
              <div className="w-full max-w-md space-y-4 text-left">
                <div>
                  <label className="block text-xs font-bold uppercase text-[#594536] mb-1">
                    1. Select Task (Required)
                  </label>
                  {availableTasks.length === 0 ? (
                    <div className="rounded-2xl border border-[#D6BFA5] bg-[#F7F1E8] p-3.5 text-xs text-[#594536] flex items-center justify-between gap-2">
                      <span>Create a Normal or Daily Consistency task first to run a focus session.</span>
                      <Link
                        href="/tasks"
                        className="shrink-0 rounded-xl bg-[#244B3C] px-3 py-1.5 font-bold text-[#FFFDF9]"
                      >
                        Go to Tasks
                      </Link>
                    </div>
                  ) : (
                    <select
                      value={effectiveSelectedTaskId}
                      onChange={(e) => handleSelectTask(e.target.value)}
                      className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-3.5 py-2.5 text-sm"
                    >
                      {availableTasks.map((t) => (
                        <option key={t._id} value={t._id}>
                          {t.taskType === 'consistency'
                            ? `[Daily Consistency · +10] ${t.title}`
                            : `[Normal Task · +2] ${t.title}`}
                        </option>
                      ))}
                    </select>
                  )}
                  {selectedTask && (
                    <div className="mt-2 rounded-xl bg-[#F7F1E8] px-3 py-2 text-[11px] text-[#594536] flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 font-semibold">
                        {selectedTask.taskType === 'consistency' ? (
                          <>
                            <Flame className="h-3.5 w-3.5 text-[#244B3C]" />
                            Daily Consistency: {selectedTask.todayFocusMinutes || 0}/
                            {selectedTask.requiredDailyFocusMinutes || 15}m today
                          </>
                        ) : (
                          'Normal Task: updates focus progress (complete task separately for +2 coins)'
                        )}
                      </span>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-[#594536] mb-1.5">
                    2. Focus Duration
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
                      <span className="text-xs text-[#907B67]">
                        Full countdown required on server before completion
                      </span>
                    </div>
                  )}
                </div>

                <button
                  onClick={() => {
                    if (!selectedTask) return;
                    startMutation.mutate({
                      taskId: selectedTask._id,
                      title: selectedTask.title,
                      category: selectedTask.category,
                      plannedMinutes,
                    });
                  }}
                  disabled={!selectedTask || startMutation.isPending}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#244B3C] px-6 py-3.5 text-sm font-bold text-[#FFFDF9] hover:bg-[#19392E] disabled:opacity-50 cursor-pointer"
                >
                  <Play className="h-4 w-4" />
                  Start {plannedMinutes}-Min Focus Session
                </button>
              </div>
            ) : (
              <div className="space-y-4 w-full max-w-md">
                <div className="rounded-2xl bg-[#F7F1E8] px-4 py-3 text-left space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold text-[#244B3C]">
                    <span>
                      Linked Task:{' '}
                      {typeof activeSession.taskId === 'object' && activeSession.taskId
                        ? activeSession.taskId.title
                        : activeSession.title}
                    </span>
                    <span>
                      {typeof activeSession.taskId === 'object' &&
                      activeSession.taskId?.taskType === 'consistency'
                        ? 'Daily Consistency'
                        : 'Normal Task'}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#FFFDF9] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#244B3C] transition-all duration-500"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[#594536] flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#244B3C] shrink-0" />
                    Server-verified timer ({Math.floor(elapsedSeconds / 60)}m {elapsedSeconds % 60}s /{' '}
                    {activeSession.plannedMinutes}m). Rewards process only when countdown reaches 00:00.
                  </p>
                </div>

                <div className="flex flex-wrap justify-center gap-3">
                  {!timerFinished ? (
                    <>
                      {activeSession.status === 'active' ? (
                        <button
                          onClick={() => pauseMutation.mutate(activeSession._id)}
                          disabled={pauseMutation.isPending}
                          className="inline-flex items-center gap-2 rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-5 py-3 text-sm font-semibold text-[#594536] cursor-pointer"
                        >
                          <Pause className="h-4 w-4" />
                          Pause
                        </button>
                      ) : (
                        <button
                          onClick={() => resumeMutation.mutate(activeSession._id)}
                          disabled={resumeMutation.isPending}
                          className="inline-flex items-center gap-2 rounded-2xl bg-[#A8B9A0]/35 px-5 py-3 text-sm font-semibold text-[#19392E] cursor-pointer"
                        >
                          <Play className="h-4 w-4" />
                          Resume
                        </button>
                      )}

                      <button
                        onClick={() => cancelMutation.mutate(activeSession._id)}
                        disabled={cancelMutation.isPending}
                        className="inline-flex items-center gap-2 rounded-2xl border border-[#EBC8C8] px-4 py-3 text-sm font-semibold text-[#9b4444] cursor-pointer"
                        title="Exiting early interrupts the session with 0 coins"
                      >
                        <AlertTriangle className="h-4 w-4" />
                        Interrupt / Exit Early (0 Coins)
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => completeMutation.mutate(activeSession._id)}
                      disabled={completeMutation.isPending}
                      className="inline-flex items-center gap-2 rounded-2xl bg-[#244B3C] px-6 py-3.5 text-sm font-bold text-[#FFFDF9] hover:bg-[#19392E] shadow-lg cursor-pointer"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Finish Verified Session
                    </button>
                  )}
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
                  ['Complete a Normal Task', '+2 Coins (once)'],
                  ['Meet Daily Consistency Requirement', '+10 Coins / day'],
                  ['Focus Session on Normal Task', 'Logs progress (+0 extra)'],
                  ['Interrupted / Incomplete Session', '0 Coins'],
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
                          {s.category} · {s.actualDuration || s.actualMinutes}m / {s.plannedMinutes}m ·{' '}
                          <span
                            className={`capitalize font-semibold ${
                              s.status === 'interrupted' || s.status === 'cancelled'
                                ? 'text-[#9b4444]'
                                : 'text-[#244B3C]'
                            }`}
                          >
                            {s.status}
                          </span>
                        </p>
                        {(s.status === 'interrupted' || s.status === 'cancelled') && (
                          <p className="text-[11px] text-[#9b4444]">0 coins earned</p>
                        )}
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

export default function FocusPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-64 items-center justify-center text-sm text-[#907B67]">
          Loading focus timer...
        </div>
      }
    >
      <FocusPageContent />
    </Suspense>
  );
}
