import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { createApp } from '../app';
import { InventoryItem } from '../models/InventoryItem';
import { Task } from '../models/Task';
import { World } from '../models/World';
import { evaluateConsistencyMilestones } from '../services/consistencyService';
import { computeSm2Update } from '../services/learningService';
import {
  dbscanAnomalies,
  exponentialMovingAverage,
  kMeansCluster,
  linearRegression,
  movingAverage,
} from '../services/productivityIntelligenceService';
import { seedMarketplaceCatalog } from '../services/seedService';
import { proposeSmartSchedule, scoreAndPrioritizeTasks } from '../services/taskIntelligenceService';

const TEST_MONGO_URI = 'mongodb://127.0.0.1:27017/habiterra_intel_test';

async function runAlgorithmUnitTests() {
  // 1. SM-2 Algorithm unit test
  const r1 = computeSm2Update({ repetitions: 0, intervalDays: 0, easeFactor: 2.5 }, 4);
  assert.equal(r1.repetitions, 1);
  assert.equal(r1.intervalDays, 1);
  const r2 = computeSm2Update(r1, 4);
  assert.equal(r2.repetitions, 2);
  assert.equal(r2.intervalDays, 6);
  const r3 = computeSm2Update(r2, 5);
  assert.equal(r3.repetitions, 3);
  assert.ok(r3.intervalDays >= 14, 'SM-2 3rd interval should scale by easeFactor');
  const fail = computeSm2Update(r3, 2);
  assert.equal(fail.repetitions, 0);
  assert.equal(fail.intervalDays, 1);
  assert.ok(fail.easeFactor >= 1.3);

  // 2. Statistical helpers unit tests
  assert.deepEqual(movingAverage([10, 20, 30, 40], 2), [10, 15, 25, 35]);
  const ema = exponentialMovingAverage([10, 20, 30], 0.5);
  assert.deepEqual(ema, [10, 15, 22.5]);

  const reg = linearRegression([
    { x: 10, y: 12 },
    { x: 20, y: 24 },
    { x: 30, y: 36 },
  ]);
  assert.equal(reg.slope, 1.2);
  assert.equal(reg.intercept, 0);

  const km = kMeansCluster(
    [
      [1, 1],
      [2, 1],
      [20, 20],
      [21, 22],
      [50, 50],
    ],
    3
  );
  assert.equal(km.assignments.length, 5);

  const db = dbscanAnomalies(
    [
      [10, 10],
      [12, 11],
      [11, 12],
      [100, 100],
    ],
    10,
    2
  );
  assert.deepEqual(db.anomalyIndices, [3]);

  // 3. Priority scoring + dependency unit test
  const idA = new mongoose.Types.ObjectId();
  const idB = new mongoose.Types.ObjectId();
  const now = new Date();
  const mockTasks = [
    {
      _id: idA,
      title: 'Setup Database Schema',
      category: 'DSA',
      priority: 'medium',
      status: 'pending',
      dueDate: now,
      estimatedMinutes: 25,
      isProjectMilestone: false,
      postponedCount: 0,
    },
    {
      _id: idB,
      title: 'Build API Controller',
      category: 'Development',
      priority: 'high',
      status: 'pending',
      dueDate: now,
      estimatedMinutes: 45,
      isProjectMilestone: false,
      dependsOnTaskId: idA,
      postponedCount: 0,
    },
  ] as unknown as InstanceType<typeof Task>[];

  const scores = scoreAndPrioritizeTasks(mockTasks, { goals: ['DSA and coding'] }, now);
  const sA = scores.get(idA.toString())!;
  const sB = scores.get(idB.toString())!;
  assert.ok(sA.priorityScore > sB.priorityScore, 'Prerequisite task must outrank blocked dependent task');
  assert.equal(sB.blockedByTitle, 'Setup Database Schema');

  // 4. Greedy Scheduler conflict avoidance test
  const busyStart = new Date(now);
  busyStart.setHours(18, 0, 0, 0);
  const busyEnd = new Date(now);
  busyEnd.setHours(18, 30, 0, 0);
  const mockBusy = {
    _id: new mongoose.Types.ObjectId(),
    title: 'Existing Block',
    category: 'Academics',
    priority: 'medium',
    status: 'pending',
    dueDate: now,
    estimatedMinutes: 30,
    scheduledStart: busyStart,
    scheduledEnd: busyEnd,
    postponedCount: 0,
  } as unknown as InstanceType<typeof Task>;

  const sched = proposeSmartSchedule({
    tasks: [mockBusy, ...mockTasks],
    user: {
      goals: ['DSA and coding'],
      availability: { dailyHours: 3, preferredTiming: 'evening', focusLength: 25 },
    },
    targetDate: now,
  });
  // Blocked task B must be unscheduled; task A scheduled without overlapping 18:00-18:30
  assert.ok(sched.unscheduled.some((u) => u.taskId === idB.toString()));
  assert.ok(sched.blocks.some((b) => b.taskId === idA.toString()));
}

async function runApiIntegrationTests() {
  process.env.NODE_ENV = 'test';
  await mongoose.connect(TEST_MONGO_URI);
  await mongoose.connection.dropDatabase();
  await seedMarketplaceCatalog();

  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Invalid port');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  let cookieHeader = '';
  async function api(path: string, init: RequestInit = {}) {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(cookieHeader ? { Cookie: cookieHeader } : {}),
    };
    const res = await fetch(`${baseUrl}${path}`, { ...init, headers });
    const setCookies = res.headers.getSetCookie?.() || [];
    for (const c of setCookies) {
      const part = c.split(';')[0];
      if (part) cookieHeader = part;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data = (await res.json()) as any;
    return { status: res.status, data };
  }

  try {
    const reg = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'Intel Tester',
        email: `intel_${Date.now()}@habiterra.app`,
        password: 'Password123!',
        confirmPassword: 'Password123!',
        acceptTerms: true,
      }),
    });
    assert.equal(reg.status, 201);
    const userId = reg.data.user.id;

    // A & B: Create big task -> decompose -> approve subtasks
    const bigTask = await api('/api/tasks', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Prepare for a Java full-stack interview',
        category: 'Development',
        priority: 'high',
        estimatedMinutes: 120,
      }),
    });
    const bigId = bigTask.data.task._id;
    const dec = await api(`/api/tasks/${bigId}/decompose`, { method: 'POST' });
    assert.equal(dec.status, 200);
    assert.ok(dec.data.subtasks.length >= 3);

    const approve = await api(`/api/tasks/${bigId}/subtasks/approve`, {
      method: 'POST',
      body: JSON.stringify({ subtasks: dec.data.subtasks.slice(0, 3) }),
    });
    assert.equal(approve.status, 201);
    assert.equal(approve.data.subtasks.length, 3);

    // Postpone task
    const postp = await api(`/api/tasks/${bigId}/postpone`, {
      method: 'POST',
      body: JSON.stringify({ days: 1 }),
    });
    assert.equal(postp.status, 200);
    assert.equal(postp.data.task.postponedCount, 1);

    // C: Propose & apply schedule
    const prop = await api('/api/tasks/schedule/propose', { method: 'POST', body: '{}' });
    assert.equal(prop.status, 200);
    assert.ok(prop.data.blocks.length >= 1);
    const apply = await api('/api/tasks/schedule/apply', {
      method: 'POST',
      body: JSON.stringify({
        blocks: prop.data.blocks.slice(0, 2).map((b: { taskId: string; scheduledStart: string; scheduledEnd: string }) => ({
          taskId: b.taskId,
          scheduledStart: b.scheduledStart,
          scheduledEnd: b.scheduledEnd,
        })),
      }),
    });
    assert.equal(apply.status, 200);
    assert.ok(apply.data.updatedCount >= 1);

    // D: Productivity intelligence insufficient data gating check
    const intel = await api('/api/analytics/intelligence');
    assert.equal(intel.status, 200);
    const trendInsight = intel.data.insights.find((i: { id: string }) => i.id === 'momentum-ema');
    assert.equal(trendInsight.sufficientData, false);
    assert.equal(trendInsight.detectedPattern, 'Not enough data yet.');

    // E: Learning Effectiveness (Topic -> Flashcard -> SM-2 Review -> Immediate vs Delayed Quiz)
    const topicRes = await api('/api/learning/topics', {
      method: 'POST',
      body: JSON.stringify({ subject: 'Java', topic: 'Spring Boot DI' }),
    });
    assert.equal(topicRes.status, 201);
    const topicId = topicRes.data.topic._id;

    const cardRes = await api(`/api/learning/topics/${topicId}/flashcards`, {
      method: 'POST',
      body: JSON.stringify({ front: 'What does @Transactional guarantee?', back: 'Atomic rollback on runtime errors' }),
    });
    assert.equal(cardRes.status, 201);
    const cardId = cardRes.data.topic.flashcards[0]._id;

    const reviewRes = await api(`/api/learning/topics/${topicId}/flashcards/${cardId}/review`, {
      method: 'POST',
      body: JSON.stringify({ quality: 5 }),
    });
    assert.equal(reviewRes.status, 200);
    assert.equal(reviewRes.data.sm2.intervalDays, 1);

    await api(`/api/learning/topics/${topicId}/quiz`, {
      method: 'POST',
      body: JSON.stringify({ quizType: 'immediate', totalQuestions: 10, correctCount: 9 }),
    });
    await api(`/api/learning/topics/${topicId}/quiz`, {
      method: 'POST',
      body: JSON.stringify({ quizType: 'delayed', totalQuestions: 10, correctCount: 6 }),
    });
    const topicsAfter = await api('/api/learning/topics');
    assert.equal(topicsAfter.data.retention.retentionDropDetected, true);

    // F: Energy & Recovery Daily Check-In (no penalty)
    const checkIn = await api('/api/consistency/check-in', {
      method: 'POST',
      body: JSON.stringify({
        energyLevel: 2,
        sleepHours: 5.5,
        stressLevel: 4,
        workloadLevel: 4,
        checkInNote: 'Tired during midterms',
      }),
    });
    assert.equal(checkIn.status, 200);
    assert.equal(checkIn.data.guidance.suggestedMode, 'rest');

    // G: Consistency Milestones (15, 30, 60, 100) + Permanent Ownership + Exclusive Market Lock
    const buyExclusive = await api('/api/marketplace/purchase', {
      method: 'POST',
      body: JSON.stringify({ itemSlug: 'exclusive-cottage', quantity: 1 }),
    });
    assert.equal(buyExclusive.status, 403);
    assert.equal(buyExclusive.data.code, 'MILESTONE_EXCLUSIVE');

    const worldDoc = await World.findOne({ userId });
    assert.ok(worldDoc);
    worldDoc.streakDays = 30;
    await worldDoc.save();
    const unlocked = await evaluateConsistencyMilestones(userId, worldDoc);
    assert.equal(unlocked.length, 2, '30-day streak unlocks both 15d Exclusive Cottage and 30d Grand Library');

    const cottageInv = await InventoryItem.findOne({ userId, itemSlug: 'exclusive-cottage' });
    const libInv = await InventoryItem.findOne({ userId, itemSlug: 'grand-library' });
    assert.ok(cottageInv && cottageInv.quantityOwned >= 1);
    assert.ok(libInv && libInv.quantityOwned >= 1);

    // Missing days later NEVER removes permanent milestone rewards
    await api('/api/consistency/simulate-miss', { method: 'POST', body: '{"days":3}' });
    const cottageStillOwned = await InventoryItem.findOne({ userId, itemSlug: 'exclusive-cottage' });
    assert.ok(cottageStillOwned && cottageStillOwned.quantityOwned >= 1, 'Permanent rewards must never be revoked');

    console.log('✅ All HABITERRA Algorithm Unit & Intelligence Integration Tests passed!');
  } finally {
    server.close();
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}

async function main() {
  await runAlgorithmUnitTests();
  await runApiIntegrationTests();
}

main().catch((err) => {
  console.error('❌ Intelligence test failed:', err);
  process.exit(1);
});
