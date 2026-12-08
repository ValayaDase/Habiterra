'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calendar as CalendarIcon,
  CalendarClock,
  CheckCircle2,
  Circle,
  Clock,
  Edit3,
  Flame,
  GitBranch,
  Layers,
  Loader2,
  Lock,
  Plus,
  Repeat,
  Search,
  Sparkles,
  Timer as TimerIcon,
  Trash2,
  X,
} from 'lucide-react';
import { useToast } from '@/components/providers/AppProviders';
import { extractApiError, tasksApi } from '@/lib/api';
import type {
  ProposedScheduleBlock,
  SubtaskSuggestion,
  TaskCategory,
  TaskItem,
  TaskPriority,
  TaskType,
} from '@/types/habiterra';

const CATEGORIES: Array<'All' | TaskCategory> = [
  'All',
  'Academics',
  'DSA',
  'Development',
  'Aptitude',
  'Projects',
  'Personal',
];

const VIEWS = [
  { id: 'all', label: 'All Tasks' },
  { id: 'today', label: 'Today' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'completed', label: 'Completed' },
  { id: 'calendar', label: 'Calendar' },
  { id: 'schedule', label: 'Smart Schedule' },
] as const;

export default function TasksPage() {
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const [view, setView] = useState<(typeof VIEWS)[number]['id']>('all');
  const [category, setCategory] = useState<'All' | TaskCategory>('All');
  const [priorityFilter, setPriorityFilter] = useState<'All' | TaskPriority>('All');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('smart');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [deleteConfirmTask, setDeleteConfirmTask] = useState<TaskItem | null>(null);

  // AI Task Decomposition Review Modal
  const [decomposeParent, setDecomposeParent] = useState<{ id: string; title: string; source: string } | null>(null);
  const [draftSubtasks, setDraftSubtasks] = useState<SubtaskSuggestion[]>([]);

  // Smart Schedule Proposal State
  const [scheduleProposal, setScheduleProposal] = useState<{
    blocks: ProposedScheduleBlock[];
    unscheduled: Array<{ taskId: string; title: string; reason: string }>;
    totalScheduledMinutes: number;
    availableBudgetMinutes: number;
  } | null>(null);

  // Form fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [formCategory, setFormCategory] = useState<TaskCategory>('Academics');
  const [formPriority, setFormPriority] = useState<TaskPriority>('medium');
  const [taskType, setTaskType] = useState<TaskType>('normal');
  const [requiredDailyFocusMinutes, setRequiredDailyFocusMinutes] = useState(15);
  const [requiredDailySessions, setRequiredDailySessions] = useState(1);
  const [userPriorityOverride, setUserPriorityOverride] = useState(false);
  const [dependsOnTaskId, setDependsOnTaskId] = useState('');
  const [dueDate, setDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [estimatedMinutes, setEstimatedMinutes] = useState(30);
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurrencePattern, setRecurrencePattern] = useState<'daily' | 'weekdays' | 'weekly'>('daily');
  const [isProjectMilestone, setIsProjectMilestone] = useState(false);

  const tasksQuery = useQuery({
    queryKey: ['tasks', view, category, priorityFilter, search, sort],
    queryFn: () =>
      tasksApi.list({
        view: view === 'calendar' || view === 'schedule' ? 'all' : view,
        category,
        priority: priorityFilter,
        search,
        sort,
      }),
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['wallet'] });
    queryClient.invalidateQueries({ queryKey: ['analytics-weekly'] });
    queryClient.invalidateQueries({ queryKey: ['analytics-intelligence'] });
  };

  const createMutation = useMutation({
    mutationFn: tasksApi.create,
    onSuccess: () => {
      invalidateAll();
      setModalOpen(false);
      pushToast('Task added to your planner!');
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<TaskItem> }) =>
      tasksApi.update(id, payload),
    onSuccess: () => {
      invalidateAll();
      setModalOpen(false);
      setEditingTask(null);
      pushToast('Task updated.');
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const completeMutation = useMutation({
    mutationFn: tasksApi.complete,
    onSuccess: (res) => {
      invalidateAll();
      if (!res.alreadyCompleted) {
        if (res.coinsAwarded > 0) {
          pushToast(`Completed! +${res.coinsAwarded} HABITERRA Coins earned.`);
        } else {
          pushToast('Task marked complete (reward already claimed).', 'info');
        }
      }
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const postponeMutation = useMutation({
    mutationFn: (id: string) => tasksApi.postpone(id, 1),
    onSuccess: (res) => {
      invalidateAll();
      pushToast(res.message, 'info');
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const decomposeMutation = useMutation({
    mutationFn: (id: string) => tasksApi.decompose(id),
    onSuccess: (res) => {
      setDecomposeParent({ id: res.parentTaskId, title: res.parentTitle, source: res.source });
      setDraftSubtasks(res.subtasks);
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const approveSubtasksMutation = useMutation({
    mutationFn: () => tasksApi.approveSubtasks(decomposeParent!.id, draftSubtasks),
    onSuccess: (res) => {
      invalidateAll();
      setDecomposeParent(null);
      setDraftSubtasks([]);
      pushToast(res.message);
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const proposeScheduleMutation = useMutation({
    mutationFn: () => tasksApi.proposeSchedule(),
    onSuccess: (res) => {
      setScheduleProposal({
        blocks: res.blocks,
        unscheduled: res.unscheduled,
        totalScheduledMinutes: res.totalScheduledMinutes,
        availableBudgetMinutes: res.availableBudgetMinutes,
      });
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const applyScheduleMutation = useMutation({
    mutationFn: () =>
      tasksApi.applySchedule(
        (scheduleProposal?.blocks || []).map((b) => ({
          taskId: b.taskId,
          scheduledStart: b.scheduledStart,
          scheduledEnd: b.scheduledEnd,
        }))
      ),
    onSuccess: (res) => {
      invalidateAll();
      setScheduleProposal(null);
      pushToast(res.message);
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: tasksApi.delete,
    onSuccess: () => {
      invalidateAll();
      setDeleteConfirmTask(null);
      pushToast('Task deleted.', 'info');
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const openNewModal = () => {
    setEditingTask(null);
    setTitle('');
    setDescription('');
    setFormCategory('Academics');
    setFormPriority('medium');
    setTaskType('normal');
    setRequiredDailyFocusMinutes(15);
    setRequiredDailySessions(1);
    setUserPriorityOverride(false);
    setDependsOnTaskId('');
    setDueDate(new Date().toISOString().slice(0, 10));
    setEstimatedMinutes(30);
    setIsRecurring(false);
    setRecurrencePattern('daily');
    setIsProjectMilestone(false);
    setModalOpen(true);
  };

  const openEditModal = (task: TaskItem) => {
    setEditingTask(task);
    setTitle(task.title);
    setDescription(task.description);
    setFormCategory(task.category);
    setFormPriority(task.priority);
    setTaskType(task.taskType || 'normal');
    setRequiredDailyFocusMinutes(task.requiredDailyFocusMinutes || 15);
    setRequiredDailySessions(task.requiredDailySessions || 1);
    setUserPriorityOverride(Boolean(task.userPriorityOverride));
    setDependsOnTaskId(task.dependsOnTaskId || '');
    setDueDate(new Date(task.dueDate).toISOString().slice(0, 10));
    setEstimatedMinutes(task.estimatedMinutes);
    setIsRecurring(task.isRecurring);
    setRecurrencePattern(
      task.recurrencePattern === 'none' ? 'daily' : task.recurrencePattern
    );
    setIsProjectMilestone(task.isProjectMilestone);
    setModalOpen(true);
  };

  const handleSaveTask = (e: React.FormEvent) => {
    e.preventDefault();
    const isConsistency = taskType === 'consistency';
    const payload = {
      title,
      description,
      category: formCategory,
      priority: formPriority,
      taskType,
      requiredDailyFocusMinutes: isConsistency ? Number(requiredDailyFocusMinutes) : 15,
      requiredDailySessions: isConsistency ? Number(requiredDailySessions) : 1,
      userPriorityOverride,
      dependsOnTaskId: dependsOnTaskId || null,
      dueDate: new Date(`${dueDate}T12:00:00`).toISOString(),
      estimatedMinutes: Number(estimatedMinutes),
      isRecurring: isConsistency ? true : isRecurring,
      recurrencePattern: isConsistency
        ? ('daily' as const)
        : isRecurring
        ? recurrencePattern
        : ('none' as const),
      isProjectMilestone,
    };

    if (editingTask) {
      updateMutation.mutate({ id: editingTask._id, payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const calendarGroups = useMemo(() => {
    const map = new Map<string, TaskItem[]>();
    for (const t of tasksQuery.data || []) {
      const key = new Date(t.dueDate).toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      });
      map.set(key, [...(map.get(key) || []), t]);
    }
    return Array.from(map.entries());
  }, [tasksQuery.data]);

  const tasks = tasksQuery.data || [];
  const pendingOptions = tasks.filter((t) => t.status === 'pending' && t._id !== editingTask?._id);

  return (
    <div className="space-y-6">
      {/* Top Toolbar */}
      <div className="habiterra-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {VIEWS.map((v) => (
              <button
                key={v.id}
                onClick={() => {
                  setView(v.id);
                  if (v.id === 'schedule' && !scheduleProposal) {
                    proposeScheduleMutation.mutate();
                  }
                }}
                className={`rounded-full px-4 py-2 text-xs font-bold transition cursor-pointer ${
                  view === v.id
                    ? 'bg-[#244B3C] text-[#FFFDF9]'
                    : 'bg-[#F7F1E8] text-[#594536] hover:bg-[#D6BFA5]/35'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>

          <button
            onClick={openNewModal}
            className="inline-flex items-center gap-2 rounded-2xl bg-[#244B3C] px-5 py-2.5 text-sm font-semibold text-[#FFFDF9] hover:bg-[#19392E] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            New Task
          </button>
        </div>

        {view !== 'schedule' && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#907B67]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tasks..."
                className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] pl-10 pr-4 py-2.5 text-sm"
              />
            </div>

            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as 'All' | TaskCategory)}
              className="rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-3.5 py-2.5 text-sm"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  Category: {c}
                </option>
              ))}
            </select>

            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as 'All' | TaskPriority)}
              className="rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-3.5 py-2.5 text-sm"
            >
              <option value="All">Priority: All</option>
              <option value="high">High Priority</option>
              <option value="medium">Medium Priority</option>
              <option value="low">Low Priority</option>
            </select>

            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-3.5 py-2.5 text-sm"
            >
              <option value="smart">Sort: Smart Priority Engine</option>
              <option value="dueDate">Sort: Due Date</option>
              <option value="duration">Sort: Longest Duration</option>
              <option value="newest">Sort: Recently Created</option>
            </select>
          </div>
        )}
      </div>

      {/* Smart Schedule Sub-Tab */}
      {view === 'schedule' ? (
        <div className="habiterra-panel p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#244B3C] inline-flex items-center gap-2">
                <CalendarClock className="h-5 w-5" />
                Greedy Interval Smart Scheduler
              </h2>
              <p className="text-xs text-[#907B67]">
                Respects your daily study availability, existing scheduled blocks, dependencies, and 10-minute breaks. Proposals require your approval.
              </p>
            </div>
            <button
              onClick={() => proposeScheduleMutation.mutate()}
              disabled={proposeScheduleMutation.isPending}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#244B3C] px-4 py-2.5 text-xs font-bold text-[#FFFDF9] cursor-pointer"
            >
              {proposeScheduleMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              Generate Proposed Schedule
            </button>
          </div>

          {scheduleProposal && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#F7F1E8] px-4 py-3 text-xs font-semibold text-[#594536] flex flex-wrap justify-between gap-2">
                <span>
                  Proposed Load: <strong>{scheduleProposal.totalScheduledMinutes} min</strong> /{' '}
                  {scheduleProposal.availableBudgetMinutes} min daily study budget
                </span>
                <span>{scheduleProposal.blocks.length} conflict-free block(s)</span>
              </div>

              {scheduleProposal.blocks.length === 0 ? (
                <p className="text-sm text-[#907B67]">
                  No eligible unblocked tasks fit into today’s remaining schedule window.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {scheduleProposal.blocks.map((block) => (
                    <div
                      key={block.taskId}
                      className="rounded-2xl border border-[#D6BFA5]/60 bg-[#FFFDF9] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="rounded-full bg-[#244B3C] px-2.5 py-0.5 text-[11px] font-bold text-[#FFFDF9]">
                            {new Date(block.scheduledStart).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}{' '}
                            –{' '}
                            {new Date(block.scheduledEnd).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          <span className="font-bold text-sm text-[#244B3C]">{block.title}</span>
                        </div>
                        <p className="mt-1 text-xs text-[#907B67]">
                          {block.durationMinutes}m + {block.breakMinutesAfter}m break · {block.reason}
                        </p>
                      </div>
                      <span className="rounded-full bg-[#A8B9A0]/25 px-3 py-1 text-xs font-bold text-[#19392E]">
                        Priority {block.priorityScore}
                      </span>
                    </div>
                  ))}

                  <div className="flex justify-end gap-3 pt-2">
                    <button
                      onClick={() => setScheduleProposal(null)}
                      className="rounded-2xl border border-[#D6BFA5] px-4 py-2.5 text-xs font-bold text-[#594536]"
                    >
                      Discard Proposal
                    </button>
                    <button
                      onClick={() => applyScheduleMutation.mutate()}
                      disabled={applyScheduleMutation.isPending}
                      className="rounded-2xl bg-[#244B3C] px-5 py-2.5 text-xs font-bold text-[#FFFDF9] cursor-pointer"
                    >
                      Approve & Apply Schedule
                    </button>
                  </div>
                </div>
              )}

              {scheduleProposal.unscheduled.length > 0 && (
                <div className="rounded-2xl bg-[#F3DEDC]/60 p-4 space-y-1.5 text-xs">
                  <p className="font-bold text-[#594536]">Deferred / Excluded from Today’s Blocks:</p>
                  {scheduleProposal.unscheduled.map((u) => (
                    <p key={u.taskId} className="text-[#594536]">
                      • <strong>{u.title}</strong> — {u.reason}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ) : tasks.length === 0 ? (
        <div className="habiterra-panel p-12 text-center space-y-3">
          <Sparkles className="mx-auto h-9 w-9 text-[#A8B9A0]" />
          <h3 className="text-lg font-bold text-[#244B3C]">No tasks match this view</h3>
          <p className="text-sm text-[#907B67]">
            Create a realistic study commitment to earn coins and energize your town.
          </p>
          <button
            onClick={openNewModal}
            className="mt-2 inline-flex items-center gap-2 rounded-2xl bg-[#244B3C] px-5 py-2.5 text-sm font-semibold text-[#FFFDF9] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Create Task
          </button>
        </div>
      ) : view === 'calendar' ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {calendarGroups.map(([dateLabel, dayTasks]) => (
            <div key={dateLabel} className="habiterra-card p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#244B3C]">
                <CalendarIcon className="h-4 w-4" />
                <span>{dateLabel}</span>
              </div>
              <div className="space-y-2">
                {dayTasks.map((t) => (
                  <div
                    key={t._id}
                    className="rounded-xl bg-[#F7F1E8] px-3 py-2 text-xs flex items-center justify-between gap-2"
                  >
                    <span
                      className={`font-semibold truncate ${
                        t.status === 'completed' ? 'line-through text-[#907B67]' : 'text-[#594536]'
                      }`}
                    >
                      {t.title}
                    </span>
                    <span className="rounded-full bg-[#FFFDF9] px-2 py-0.5 text-[10px] font-bold text-[#244B3C]">
                      {t.category}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {tasks.map((task) => {
            const isConsistency = task.taskType === 'consistency';
            const done = isConsistency
              ? Boolean(task.completedToday)
              : task.status === 'completed';
            const todayFocusMin = task.todayFocusMinutes || 0;
            const reqFocusMin = task.requiredDailyFocusMinutes || 15;
            const todaySess = task.todaySessionsCount || 0;
            const reqSess = task.requiredDailySessions || 1;
            const progressPct = Math.min(100, Math.round((todayFocusMin / Math.max(1, reqFocusMin)) * 100));
            return (
              <div
                key={task._id}
                className={`habiterra-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  done ? 'opacity-80' : ''
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <button
                    disabled={done || completeMutation.isPending}
                    onClick={() => completeMutation.mutate(task._id)}
                    className="mt-0.5 shrink-0 cursor-pointer disabled:cursor-default"
                    title={
                      isConsistency && !done
                        ? `Requires ${reqFocusMin}m across ${reqSess} focus session(s) today`
                        : undefined
                    }
                    aria-label={`Mark ${task.title} complete`}
                  >
                    {done ? (
                      <CheckCircle2 className="h-6 w-6 text-[#244B3C]" />
                    ) : (
                      <Circle className="h-6 w-6 text-[#907B67] hover:text-[#244B3C]" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3
                        className={`font-bold text-base ${
                          done ? 'line-through text-[#907B67]' : 'text-[#244B3C]'
                        }`}
                      >
                        {task.title}
                      </h3>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          isConsistency
                            ? 'bg-[#244B3C] text-[#FFFDF9]'
                            : 'bg-[#F7F1E8] border border-[#D6BFA5]/70 text-[#594536]'
                        }`}
                      >
                        {isConsistency && <Flame className="h-3 w-3" />}
                        {isConsistency
                          ? 'Daily Consistency — +10 Coins'
                          : 'Normal Task — +2 Coins'}
                      </span>
                      {!done && task.priorityScore !== undefined && (
                        <span className="rounded-full bg-[#A8B9A0]/30 px-2.5 py-0.5 text-[10px] font-bold text-[#19392E]">
                          Score {task.priorityScore}
                        </span>
                      )}
                      {task.blockedByTitle && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F3DEDC] px-2.5 py-0.5 text-[10px] font-bold text-[#9b4444]">
                          <Lock className="h-3 w-3" />
                          Blocked by {task.blockedByTitle}
                        </span>
                      )}
                      {task.isRecurring && !isConsistency && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#A8B9A0]/25 px-2.5 py-0.5 text-[10px] font-bold text-[#19392E]">
                          <Repeat className="h-3 w-3" />
                          {task.recurrencePattern}
                        </span>
                      )}
                    </div>
                    {isConsistency && (
                      <div className="mt-2 max-w-md space-y-1">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-[#594536]">
                          <span>
                            Today&apos;s Daily Progress: {todayFocusMin}/{reqFocusMin}m · {todaySess}/{reqSess} session(s)
                          </span>
                          <span className={done ? 'text-[#244B3C] font-bold' : 'text-[#907B67]'}>
                            {done ? 'Qualified Today' : `${Math.max(0, reqFocusMin - todayFocusMin)}m left`}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[#F7F1E8] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#244B3C] transition-all"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                      </div>
                    )}
                    {!done && task.priorityReason && (
                      <p className="mt-1 text-[11px] font-medium text-[#244B3C]">
                        {task.priorityReason}
                      </p>
                    )}
                    {task.description && (
                      <p className="mt-0.5 text-xs text-[#907B67] line-clamp-2">
                        {task.description}
                      </p>
                    )}
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-full bg-[#F7F1E8] px-2.5 py-0.5 font-semibold text-[#244B3C]">
                        {task.category}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-semibold capitalize ${
                          task.priority === 'high'
                            ? 'bg-[#F3DEDC] text-[#594536]'
                            : 'bg-[#F7F1E8] text-[#907B67]'
                        }`}
                      >
                        {task.priority}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#907B67]">
                        <Clock className="h-3.5 w-3.5" />
                        {task.estimatedMinutes}m est{(task.actualMinutes || 0) > 0 ? ` · ${task.actualMinutes}m focused` : ''}
                      </span>
                      <span className="text-[#907B67]">
                        Due {new Date(task.dueDate).toLocaleDateString()}
                      </span>
                      {task.scheduledStart && (
                        <span className="rounded-full bg-[#A8B9A0]/25 px-2.5 py-0.5 text-[11px] font-bold text-[#19392E]">
                          Scheduled{' '}
                          {new Date(task.scheduledStart).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 self-end sm:self-center shrink-0">
                  {!done && (
                    <>
                      <Link
                        href={`/focus?taskId=${task._id}`}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#244B3C] px-2.5 py-1.5 text-[11px] font-bold text-[#FFFDF9] hover:bg-[#19392E]"
                        title="Start a linked focus session for this task"
                      >
                        <TimerIcon className="h-3.5 w-3.5" />
                        Focus
                      </Link>
                      <button
                        onClick={() => decomposeMutation.mutate(task._id)}
                        disabled={decomposeMutation.isPending}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#A8B9A0] bg-[#A8B9A0]/15 px-2.5 py-1.5 text-[11px] font-bold text-[#19392E] hover:bg-[#A8B9A0]/30 cursor-pointer"
                        title="Break into subtasks"
                      >
                        <Layers className="h-3.5 w-3.5" />
                        Break Down
                      </button>
                      <button
                        onClick={() => postponeMutation.mutate(task._id)}
                        className="rounded-xl border border-[#D6BFA5] px-2.5 py-1.5 text-[11px] font-semibold text-[#594536] hover:bg-[#F7F1E8] cursor-pointer"
                        title="Postpone due date by 1 day"
                      >
                        +1d
                      </button>
                    </>
                  )}
                  {done && (
                    <span className="rounded-full bg-[#A8B9A0]/30 px-3 py-1 text-xs font-bold text-[#19392E]">
                      {isConsistency ? '+10 Daily Coins' : task.coinsAwarded > 0 ? `+${task.coinsAwarded} coins` : 'Completed'}
                    </span>
                  )}
                  <button
                    onClick={() => openEditModal(task)}
                    className="rounded-xl border border-[#D6BFA5] p-2 text-[#594536] hover:bg-[#F7F1E8] cursor-pointer"
                    aria-label="Edit task"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => setDeleteConfirmTask(task)}
                    className="rounded-xl border border-[#EBC8C8] p-2 text-[#9b4444] hover:bg-[#F3DEDC]/60 cursor-pointer"
                    aria-label="Delete task"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Task Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#19392E]/40 p-4 backdrop-blur-xs">
          <div className="habiterra-panel w-full max-w-lg p-6 sm:p-7 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-xl font-bold text-[#244B3C]">
                {editingTask ? 'Edit Task' : 'Create Productivity Task'}
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                className="rounded-full p-1.5 text-[#907B67] hover:bg-[#F7F1E8]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTask} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase text-[#594536] mb-1.5">
                  Task Type &amp; Coin Reward
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setTaskType('normal')}
                    className={`rounded-2xl border p-3 text-left transition cursor-pointer ${
                      taskType === 'normal'
                        ? 'border-[#244B3C] bg-[#A8B9A0]/20 ring-1 ring-[#244B3C]'
                        : 'border-[#D6BFA5] bg-[#FFFDF9]'
                    }`}
                  >
                    <p className="text-xs font-bold text-[#244B3C]">Normal Task — +2 Coins</p>
                    <p className="mt-0.5 text-[11px] text-[#907B67]">
                      One-time reward when completed.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTaskType('consistency')}
                    className={`rounded-2xl border p-3 text-left transition cursor-pointer ${
                      taskType === 'consistency'
                        ? 'border-[#244B3C] bg-[#A8B9A0]/20 ring-1 ring-[#244B3C]'
                        : 'border-[#D6BFA5] bg-[#FFFDF9]'
                    }`}
                  >
                    <p className="text-xs font-bold text-[#244B3C]">Daily Consistency — +10 Coins</p>
                    <p className="mt-0.5 text-[11px] text-[#907B67]">
                      Once/day via qualifying focus.
                    </p>
                  </button>
                </div>
              </div>

              {taskType === 'consistency' && (
                <div className="grid grid-cols-2 gap-3 rounded-2xl bg-[#F7F1E8] p-3.5">
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-[#594536] mb-1">
                      Daily Focus Required (min)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={480}
                      value={requiredDailyFocusMinutes}
                      onChange={(e) => setRequiredDailyFocusMinutes(Math.max(1, Number(e.target.value) || 15))}
                      className="w-full rounded-xl border border-[#D6BFA5] bg-[#FFFDF9] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-[#594536] mb-1">
                      Required Sessions / Day
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={requiredDailySessions}
                      onChange={(e) => setRequiredDailySessions(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full rounded-xl border border-[#D6BFA5] bg-[#FFFDF9] px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold uppercase text-[#594536] mb-1">
                  Title
                </label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Prepare for a Java full-stack interview"
                  className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-4 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-[#594536] mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Notes, chapters, or acceptance criteria..."
                  className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-4 py-2.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-[#594536] mb-1">
                    Category
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as TaskCategory)}
                    className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-3 py-2.5 text-sm"
                  >
                    {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-[#594536] mb-1">
                    Priority
                  </label>
                  <select
                    value={formPriority}
                    onChange={(e) => {
                      setFormPriority(e.target.value as TaskPriority);
                      setUserPriorityOverride(true);
                    }}
                    className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-3 py-2.5 text-sm"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-[#594536] mb-1 inline-flex items-center gap-1">
                  <GitBranch className="h-3.5 w-3.5" />
                  Prerequisite Dependency (Optional)
                </label>
                <select
                  value={dependsOnTaskId}
                  onChange={(e) => setDependsOnTaskId(e.target.value)}
                  className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-3 py-2.5 text-sm"
                >
                  <option value="">No dependency</option>
                  {pendingOptions.map((opt) => (
                    <option key={opt._id} value={opt._id}>
                      Requires: {opt.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-[#594536] mb-1">
                    Due Date
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-3 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-[#594536] mb-1">
                    Est. Minutes
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={480}
                    value={estimatedMinutes}
                    onChange={(e) => setEstimatedMinutes(Number(e.target.value))}
                    className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-3 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-4 pt-1 text-xs font-semibold text-[#594536]">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={userPriorityOverride}
                    onChange={(e) => setUserPriorityOverride(e.target.checked)}
                    className="accent-[#244B3C]"
                  />
                  Override suggested priority
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isRecurring}
                    onChange={(e) => setIsRecurring(e.target.checked)}
                    className="accent-[#244B3C]"
                  />
                  Recurring habit
                </label>

                {isRecurring && (
                  <select
                    value={recurrencePattern}
                    onChange={(e) =>
                      setRecurrencePattern(e.target.value as 'daily' | 'weekdays' | 'weekly')
                    }
                    className="rounded-xl border border-[#D6BFA5] bg-[#FFFDF9] px-2.5 py-1 text-xs"
                  >
                    <option value="daily">Daily</option>
                    <option value="weekdays">Weekdays</option>
                    <option value="weekly">Weekly</option>
                  </select>
                )}

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isProjectMilestone}
                    onChange={(e) => setIsProjectMilestone(e.target.checked)}
                    className="accent-[#244B3C]"
                  />
                  Project Milestone
                </label>
              </div>

              <div className="flex justify-end gap-2.5 pt-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-2xl border border-[#D6BFA5] px-5 py-2.5 text-sm font-semibold text-[#594536]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-2xl bg-[#244B3C] px-6 py-2.5 text-sm font-semibold text-[#FFFDF9] hover:bg-[#19392E] cursor-pointer"
                >
                  {editingTask ? 'Save Changes' : 'Create Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* AI Task Decomposition Review & Approval Modal */}
      {decomposeParent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#19392E]/40 p-4 backdrop-blur-xs">
          <div className="habiterra-panel w-full max-w-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <span className="rounded-full bg-[#A8B9A0]/30 px-2.5 py-0.5 text-[10px] font-bold text-[#19392E]">
                  Review Subtasks ({decomposeParent.source})
                </span>
                <h3 className="mt-1 text-lg font-bold text-[#244B3C]">
                  Break Down: “{decomposeParent.title}”
                </h3>
              </div>
              <button
                onClick={() => setDecomposeParent(null)}
                className="rounded-full p-1.5 text-[#907B67] hover:bg-[#F7F1E8]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2.5">
              {draftSubtasks.map((sub, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl bg-[#F7F1E8] p-3 flex items-center gap-2.5"
                >
                  <input
                    value={sub.title}
                    onChange={(e) =>
                      setDraftSubtasks((prev) =>
                        prev.map((s, i) => (i === idx ? { ...s, title: e.target.value } : s))
                      )
                    }
                    className="flex-1 rounded-xl border border-[#D6BFA5] bg-[#FFFDF9] px-3 py-1.5 text-xs font-semibold"
                  />
                  <input
                    type="number"
                    min={5}
                    max={180}
                    value={sub.estimatedMinutes}
                    onChange={(e) =>
                      setDraftSubtasks((prev) =>
                        prev.map((s, i) =>
                          i === idx ? { ...s, estimatedMinutes: Number(e.target.value) || 20 } : s
                        )
                      )
                    }
                    className="w-16 rounded-xl border border-[#D6BFA5] bg-[#FFFDF9] px-2 py-1.5 text-xs text-center"
                  />
                  <button
                    onClick={() => setDraftSubtasks((prev) => prev.filter((_, i) => i !== idx))}
                    className="rounded-lg p-1.5 text-[#9b4444] hover:bg-[#F3DEDC]"
                    title="Remove subtask"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                onClick={() => setDecomposeParent(null)}
                className="rounded-2xl border border-[#D6BFA5] px-4 py-2 text-xs font-semibold text-[#594536]"
              >
                Cancel
              </button>
              <button
                disabled={draftSubtasks.length === 0 || approveSubtasksMutation.isPending}
                onClick={() => approveSubtasksMutation.mutate()}
                className="rounded-2xl bg-[#244B3C] px-5 py-2 text-xs font-bold text-[#FFFDF9] cursor-pointer"
              >
                Approve & Add {draftSubtasks.length} Subtasks
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {deleteConfirmTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#19392E]/40 p-4 backdrop-blur-xs">
          <div className="habiterra-panel w-full max-w-sm p-6 space-y-4">
            <h3 className="text-lg font-bold text-[#244B3C]">Delete Task?</h3>
            <p className="text-sm text-[#594536]">
              Remove <span className="font-semibold">“{deleteConfirmTask.title}”</span> from your planner?
            </p>
            <div className="flex justify-end gap-2.5">
              <button
                onClick={() => setDeleteConfirmTask(null)}
                className="rounded-2xl border border-[#D6BFA5] px-4 py-2 text-xs font-semibold text-[#594536]"
              >
                Keep Task
              </button>
              <button
                onClick={() => deleteMutation.mutate(deleteConfirmTask._id)}
                className="rounded-2xl bg-[#9b4444] px-4 py-2 text-xs font-semibold text-[#FFFDF9] cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
