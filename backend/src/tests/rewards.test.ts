import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { createApp } from '../app';
import { FocusSession } from '../models/FocusSession';
import { Task } from '../models/Task';
import { WalletTransaction } from '../models/WalletTransaction';
import { World } from '../models/World';
import { seedMarketplaceCatalog } from '../services/seedService';

const TEST_MONGO_URI = 'mongodb://127.0.0.1:27017/habiterra_rewards_test';

async function runRewardSystemTests() {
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
        fullName: 'Strict Reward Tester',
        email: `rewards_${Date.now()}@habiterra.app`,
        password: 'Password123!',
        confirmPassword: 'Password123!',
        acceptTerms: true,
      }),
    });
    assert.equal(reg.status, 201);
    const userId = reg.data.user.id;
    const startBalance = (await api('/api/wallet')).data.wallet.balance;
    assert.equal(startBalance, 150);

    // 1. Normal task completed without focus session -> 2 coins
    const t1 = await api('/api/tasks', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Complete Java assignment',
        category: 'Academics',
        taskType: 'normal',
        estimatedMinutes: 30,
      }),
    });
    assert.equal(t1.status, 201);
    const t1Id = t1.data.task._id;

    const c1 = await api(`/api/tasks/${t1Id}/complete`, { method: 'POST' });
    assert.equal(c1.status, 200);
    assert.equal(c1.data.coinsAwarded, 2);
    assert.equal((await api('/api/wallet')).data.wallet.balance, startBalance + 2);

    // 2. Normal task completed twice (including reopen + recomplete) -> only 2 coins total
    const c1Dup = await api(`/api/tasks/${t1Id}/complete`, { method: 'POST' });
    assert.equal(c1Dup.data.coinsAwarded, 0);
    await api(`/api/tasks/${t1Id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'pending', title: 'Complete Java assignment (edited)' }),
    });
    const c1Reopen = await api(`/api/tasks/${t1Id}/complete`, { method: 'POST' });
    assert.equal(c1Reopen.data.coinsAwarded, 0);
    assert.equal((await api('/api/wallet')).data.wallet.balance, startBalance + 2);

    // 14. Focus session linked to a normal task does NOT award daily consistency reward or complete normal task
    // 8. Completing a focus session does not automatically complete a normal task
    const tNormal = await api('/api/tasks', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Solve 5 DSA problems',
        category: 'DSA',
        taskType: 'normal',
        estimatedMinutes: 25,
      }),
    });
    const tNormalId = tNormal.data.task._id;

    const sNormalStart = await api('/api/focus/start', {
      method: 'POST',
      body: JSON.stringify({ taskId: tNormalId, plannedMinutes: 15 }),
    });
    assert.equal(sNormalStart.status, 201);
    const sNormalId = sNormalStart.data.session._id;

    // 5. A 15-minute session interrupted after 5 minutes -> 0 coins
    await FocusSession.findByIdAndUpdate(sNormalId, {
      $set: {
        startedAt: new Date(Date.now() - 5 * 60 * 1000),
        lastResumedAt: new Date(Date.now() - 5 * 60 * 1000),
      },
    });
    // 9 & 10. Page refresh (GET /api/focus) tracks ~300s elapsed and client spoof body cannot bypass
    const refreshCheck = await api('/api/focus');
    assert.ok(refreshCheck.data.activeSession.elapsedSeconds < 15 * 60);
    const tryBypass5m = await api(`/api/focus/${sNormalId}/complete`, {
      method: 'POST',
      body: JSON.stringify({ elapsedSeconds: 9999, actualMinutes: 15, coinsAwarded: 100 }),
    });
    assert.equal(tryBypass5m.status, 400);
    assert.equal(tryBypass5m.data.code, 'TIMER_NOT_COMPLETE');

    const interrupt5m = await api(`/api/focus/${sNormalId}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'Stopped at 5 minutes' }),
    });
    assert.equal(interrupt5m.status, 200);
    assert.equal(interrupt5m.data.session.status, 'interrupted');
    assert.equal(interrupt5m.data.coinsAwarded, 0);
    assert.equal((await api('/api/wallet')).data.wallet.balance, startBalance + 2);

    // 6. A 15-minute session interrupted / blocked after 14 minutes -> 0 coins
    const s14Start = await api('/api/focus/start', {
      method: 'POST',
      body: JSON.stringify({ taskId: tNormalId, plannedMinutes: 15 }),
    });
    const s14Id = s14Start.data.session._id;
    await FocusSession.findByIdAndUpdate(s14Id, {
      $set: {
        startedAt: new Date(Date.now() - 14 * 60 * 1000),
        lastResumedAt: new Date(Date.now() - 14 * 60 * 1000),
      },
    });
    const tryComplete14m = await api(`/api/focus/${s14Id}/complete`, { method: 'POST' });
    assert.equal(tryComplete14m.status, 400);
    assert.equal(tryComplete14m.data.code, 'TIMER_NOT_COMPLETE');
    const interrupt14m = await api(`/api/focus/${s14Id}/interrupt`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'Stopped at 14 minutes' }),
    });
    assert.equal(interrupt14m.status, 200);
    assert.equal(interrupt14m.data.coinsAwarded, 0);

    // 7 & 8 & 14. Full 15-minute session on normal task -> valid completion, 0 coins, task still pending, streak still 0
    const sFullNormal = await api('/api/focus/start', {
      method: 'POST',
      body: JSON.stringify({ taskId: tNormalId, plannedMinutes: 15 }),
    });
    const sFullNormalId = sFullNormal.data.session._id;
    await FocusSession.findByIdAndUpdate(sFullNormalId, {
      $set: {
        startedAt: new Date(Date.now() - 15 * 60 * 1000 - 1000),
        lastResumedAt: new Date(Date.now() - 15 * 60 * 1000 - 1000),
      },
    });
    const completeFullNormal = await api(`/api/focus/${sFullNormalId}/complete`, { method: 'POST' });
    assert.equal(completeFullNormal.status, 200);
    assert.equal(completeFullNormal.data.coinsAwarded, 0);
    assert.equal(completeFullNormal.data.session.status, 'completed');

    const normalTaskDocAfterFocus = await Task.findById(tNormalId);
    assert.equal(normalTaskDocAfterFocus?.status, 'pending', 'Focus session must not auto-complete normal task');
    assert.equal(normalTaskDocAfterFocus?.actualMinutes, 15, 'Task focus progress must update');

    const worldBeforeConsistency = await World.findOne({ userId });
    // Starter streakDays is 1 on World creation? Wait: let's track exact delta on qualifying consistency day
    const initialStreak = worldBeforeConsistency!.streakDays;
    const initialProductiveDays = worldBeforeConsistency!.lifetimeProductiveDays;

    // 3. Daily consistency task completed through qualifying focus session -> 10 coins
    const tDaily1 = await api('/api/tasks', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Daily DSA Practice',
        category: 'DSA',
        taskType: 'consistency',
        requiredDailyFocusMinutes: 15,
        requiredDailySessions: 1,
      }),
    });
    const tDaily1Id = tDaily1.data.task._id;

    // Cannot complete consistency task directly before fulfilling focus requirement
    const prematureDailyComplete = await api(`/api/tasks/${tDaily1Id}/complete`, { method: 'POST' });
    assert.equal(prematureDailyComplete.status, 400);
    assert.equal(prematureDailyComplete.data.code, 'DAILY_REQUIREMENT_NOT_MET');

    const sDailyStart = await api('/api/focus/start', {
      method: 'POST',
      body: JSON.stringify({ taskId: tDaily1Id, plannedMinutes: 15 }),
    });
    const sDailyId = sDailyStart.data.session._id;
    await FocusSession.findByIdAndUpdate(sDailyId, {
      $set: {
        startedAt: new Date(Date.now() - 15 * 60 * 1000 - 1000),
        lastResumedAt: new Date(Date.now() - 15 * 60 * 1000 - 1000),
      },
    });

    // 11. Repeated completion API requests do not generate duplicate rewards
    const [reqA, reqB] = await Promise.all([
      api(`/api/focus/${sDailyId}/complete`, { method: 'POST' }),
      api(`/api/focus/${sDailyId}/complete`, { method: 'POST' }),
    ]);
    assert.equal(reqA.status, 200);
    assert.equal(reqB.status, 200);
    assert.equal(reqA.data.coinsAwarded + reqB.data.coinsAwarded, 10, 'Repeated requests only award 10 once');
    assert.equal((await api('/api/wallet')).data.wallet.balance, startBalance + 2 + 10);

    // 13. A qualifying consistency day updates streak/productive days only once per day
    const worldAfterFirstDaily = await World.findOne({ userId });
    assert.equal(worldAfterFirstDaily!.lifetimeProductiveDays, initialProductiveDays + 1);

    // 4. Completing daily consistency twice on the same day -> only 10 coins total
    const dailyCompleteAgain = await api(`/api/tasks/${tDaily1Id}/complete`, { method: 'POST' });
    assert.equal(dailyCompleteAgain.status, 200);
    assert.equal(dailyCompleteAgain.data.coinsAwarded, 0);

    const tDaily2 = await api('/api/tasks', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Revise Java Concepts',
        category: 'Academics',
        taskType: 'consistency',
        requiredDailyFocusMinutes: 15,
        requiredDailySessions: 1,
      }),
    });
    const sDaily2Start = await api('/api/focus/start', {
      method: 'POST',
      body: JSON.stringify({ taskId: tDaily2.data.task._id, plannedMinutes: 15 }),
    });
    await FocusSession.findByIdAndUpdate(sDaily2Start.data.session._id, {
      $set: {
        startedAt: new Date(Date.now() - 15 * 60 * 1000 - 1000),
        lastResumedAt: new Date(Date.now() - 15 * 60 * 1000 - 1000),
      },
    });
    const sDaily2Complete = await api(`/api/focus/${sDaily2Start.data.session._id}/complete`, {
      method: 'POST',
    });
    assert.equal(sDaily2Complete.status, 200);
    assert.equal(sDaily2Complete.data.coinsAwarded, 0, 'Same calendar day cannot award another +10');

    const worldAfterSecondDaily = await World.findOne({ userId });
    assert.equal(
      worldAfterSecondDaily!.lifetimeProductiveDays,
      initialProductiveDays + 1,
      'Streak / lifetime productive days must update only once per day'
    );
    assert.equal(worldAfterSecondDaily!.streakDays, Math.max(1, initialStreak));

    // 15. Two simultaneous sessions cannot generate duplicate rewards on a brand new calendar day
    // Backdate existing day logs/history by 1 day cleanly to simulate arriving on a new day
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const yesterdayKey = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(yesterday.getDate()).padStart(2, '0')}`;

    await World.findOneAndUpdate(
      { userId },
      { $set: { lastActiveDate: yesterdayKey } }
    );
    await mongoose.connection.collection('consistencylogs').updateMany(
      { userId: new mongoose.Types.ObjectId(userId) },
      { $set: { dateKey: yesterdayKey } }
    );
    await Task.updateMany(
      { userId },
      { $set: { 'dailyCompletionHistory.$[].dateKey': yesterdayKey } }
    );
    await WalletTransaction.updateMany(
      { userId, rewardType: 'daily_consistency' },
      {
        $set: {
          rewardDate: yesterdayKey,
          idempotencyKey: `daily_consistency:${userId}:${yesterdayKey}`,
        },
      }
    );
    await FocusSession.updateMany(
      { userId, status: 'completed' },
      { $set: { completedAt: yesterday } }
    );

    // 12 & 15. Create two simultaneous active sessions (via DB seed) on the new day and complete simultaneously
    const raceTask = await api('/api/tasks', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Day 2 Daily Coding',
        category: 'Development',
        taskType: 'consistency',
        requiredDailyFocusMinutes: 15,
        requiredDailySessions: 1,
      }),
    });
    const past15m = new Date(Date.now() - 16 * 60 * 1000);
    const [raceA, raceB] = await FocusSession.create([
      {
        userId,
        taskId: raceTask.data.task._id,
        title: 'Day 2 Simultaneous A',
        category: 'Development',
        plannedMinutes: 15,
        selectedDuration: 15,
        startedAt: past15m,
        lastResumedAt: past15m,
        status: 'active',
      },
      {
        userId,
        taskId: raceTask.data.task._id,
        title: 'Day 2 Simultaneous B',
        category: 'Development',
        plannedMinutes: 15,
        selectedDuration: 15,
        startedAt: past15m,
        lastResumedAt: past15m,
        status: 'active',
      },
    ]);

    const [raceResA, raceResB] = await Promise.all([
      api(`/api/focus/${raceA._id}/complete`, { method: 'POST' }),
      api(`/api/focus/${raceB._id}/complete`, { method: 'POST' }),
    ]);
    assert.equal(raceResA.status, 200);
    assert.equal(raceResB.status, 200);
    assert.equal(
      raceResA.data.coinsAwarded + raceResB.data.coinsAwarded,
      10,
      'New day grants +10 coins cleanly and two simultaneous sessions cannot duplicate it'
    );
    assert.equal((await api('/api/wallet')).data.wallet.balance, startBalance + 2 + 10 + 10);

    const day2ConsistencyTxs = await WalletTransaction.find({
      userId,
      rewardType: 'daily_consistency',
    });
    assert.equal(day2ConsistencyTxs.length, 2, 'Exactly 1 reward tx per day (Day 1 + Day 2)');

    console.log('✅ All 15 HABITERRA Strict Focus & Daily Consistency Reward tests passed!');
  } finally {
    server.close();
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}

runRewardSystemTests().catch((err) => {
  console.error('❌ Rewards test suite failed:', err);
  process.exit(1);
});
