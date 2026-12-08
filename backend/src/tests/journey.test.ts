import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { createApp } from '../app';
import { FocusSession } from '../models/FocusSession';
import { LearningTopic } from '../models/LearningTopic';
import { User } from '../models/User';
import { creditCoins } from '../services/rewardService';
import { seedMarketplaceCatalog } from '../services/seedService';

const TEST_MONGO_URI = 'mongodb://127.0.0.1:27017/habiterra_test_suite';

class CookieJar {
  private cookies = new Map<string, string>();

  capture(res: Response) {
    const setCookieHeader = res.headers.getSetCookie?.() || [];
    for (const raw of setCookieHeader) {
      const firstPart = raw.split(';')[0];
      if (!firstPart) continue;
      const eqIdx = firstPart.indexOf('=');
      if (eqIdx === -1) continue;
      const name = firstPart.slice(0, eqIdx).trim();
      const val = firstPart.slice(eqIdx + 1).trim();
      if (!val || raw.toLowerCase().includes('max-age=0')) {
        this.cookies.delete(name);
      } else {
        this.cookies.set(name, val);
      }
    }
  }

  header(): string {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }

  clear() {
    this.cookies.clear();
  }
}

async function runTests() {
  process.env.NODE_ENV = 'test';
  await mongoose.connect(TEST_MONGO_URI);
  await mongoose.connection.dropDatabase();
  await seedMarketplaceCatalog();

  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Invalid server address');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const jar = new CookieJar();

  async function api(path: string, init: RequestInit = {}) {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(init.headers as Record<string, string> | undefined),
    };
    const cookieStr = jar.header();
    if (cookieStr) headers['Cookie'] = cookieStr;

    const res = await fetch(`${baseUrl}${path}`, { ...init, headers });
    jar.capture(res);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data = (await res.json()) as any;
    return { status: res.status, data, headers: res.headers };
  }

  const testEmail = `student_${Date.now()}@habiterra.app`;
  const testPassword = 'Password123!';

  try {
    // 5. Protected route authorization
    const unauthRes = await api('/api/tasks');
    assert.equal(unauthRes.status, 401);

    const healthRes = await api('/api/health');
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.data.success, true);
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(healthRes.headers.get('x-frame-options'), 'DENY');

    // 1. New user registration
    const regRes = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'Maya Lin',
        email: testEmail,
        password: testPassword,
        confirmPassword: testPassword,
        acceptTerms: true,
      }),
    });
    assert.equal(regRes.status, 201);

    // 2. Duplicate registration rejection
    const dupResRaw = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Maya Duplicate',
        email: testEmail,
        password: testPassword,
        confirmPassword: testPassword,
        acceptTerms: true,
      }),
    });
    assert.equal(dupResRaw.status, 409);

    // 20a. Logout
    await api('/api/auth/logout', { method: 'POST' });
    assert.equal((await api('/api/auth/me')).status, 401);

    // 4. Incorrect password rejection
    const badLogin = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: testEmail, password: 'WrongPassword99!' }),
    });
    assert.equal(badLogin.status, 401);

    // 3. Successful login
    const loginRes = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: testEmail, password: testPassword, rememberMe: true }),
    });
    assert.equal(loginRes.status, 200);

    const crossOriginDelete = await api('/api/users/account', {
      method: 'DELETE',
      headers: { Origin: 'https://attacker.example' },
      body: JSON.stringify({ confirmation: 'DELETE' }),
    });
    assert.equal(crossOriginDelete.status, 403, 'Cross-origin state changes must be rejected');

    // 6. Onboarding persistence
    const onboardRes = await api('/api/onboarding', {
      method: 'POST',
      body: JSON.stringify({
        step: 8,
        college: 'Greenwood Tech',
        course: 'Computer Science',
        academicYear: '2nd Year',
        goals: ['DSA and coding', 'Academics'],
        availability: { dailyHours: 3, preferredTiming: 'evening', focusLength: 25 },
        firstGoals: [{ title: 'Review Binary Trees', category: 'DSA', estimatedMinutes: 30 }],
        worldTheme: 'cozy-pixel-city',
        worldName: 'Maya’s Willowbrook',
        onboardingCompleted: true,
      }),
    });
    assert.equal(onboardRes.status, 200);
    assert.equal(onboardRes.data.world.name, 'Maya’s Willowbrook');

    // 7. Starter city creation & metrics: ONLY 1 house and 1 tree + road access on 24x18 map (20x14 unlocked)
    const worldRes = await api('/api/world');
    assert.equal(worldRes.status, 200);
    assert.equal(worldRes.data.world.gridWidth, 24);
    assert.equal(worldRes.data.world.gridHeight, 18);
    assert.deepEqual(worldRes.data.world.unlockedBounds, { minX: 2, minY: 2, maxX: 21, maxY: 15 });
    const starterHouses = worldRes.data.objects.filter((o: { itemSlug: string }) => o.itemSlug === 'small-house');
    const starterTrees = worldRes.data.objects.filter((o: { itemSlug: string }) => o.itemSlug === 'small-tree');
    assert.equal(starterHouses.length, 1, 'Starter world must have only 1 house');
    assert.equal(starterTrees.length, 1, 'Starter world must have only 1 tree');
    const initialHappiness = worldRes.data.world.cityMetrics.happinessScore;
    assert.equal(worldRes.data.world.cityMetrics.necessities.roadConnectivity, 100);

    // 8. Normal Task creation (+2) & 9. Completion & 10. Duplicate prevention
    const createTaskRes = await api('/api/tasks', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Finish Graph Algorithms Problem Set',
        category: 'DSA',
        priority: 'high',
        taskType: 'normal',
        estimatedMinutes: 45,
        isProjectMilestone: true,
      }),
    });
    const taskId = createTaskRes.data.task._id;
    const walletBefore = (await api('/api/wallet')).data.wallet.balance;

    const completeTaskRes = await api(`/api/tasks/${taskId}/complete`, { method: 'POST' });
    assert.equal(completeTaskRes.data.coinsAwarded, 2, 'Normal task awards exactly 2 coins');
    const duplicateCompleteRes = await api(`/api/tasks/${taskId}/complete`, { method: 'POST' });
    assert.equal(duplicateCompleteRes.data.coinsAwarded, 0);

    // 11. Focus timer completion on normal task -> 0 extra coins; Daily Consistency focus -> +10 coins
    const normalFocusTarget = await api('/api/tasks', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Graph Algorithms Deep Sprint',
        category: 'DSA',
        taskType: 'normal',
        estimatedMinutes: 30,
      }),
    });
    const startFocusRes = await api('/api/focus/start', {
      method: 'POST',
      body: JSON.stringify({
        taskId: normalFocusTarget.data.task._id,
        plannedMinutes: 30,
      }),
    });
    const sessionId = startFocusRes.data.session._id;
    await FocusSession.findByIdAndUpdate(sessionId, {
      $set: {
        startedAt: new Date(Date.now() - 30 * 60 * 1000),
        lastResumedAt: new Date(Date.now() - 30 * 60 * 1000),
      },
    });
    const completeFocusRes = await api(`/api/focus/${sessionId}/complete`, { method: 'POST' });
    assert.equal(completeFocusRes.data.coinsAwarded, 0, 'Focus on normal task awards 0 extra coins');

    const dailyTaskRes = await api('/api/tasks', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Daily DSA Consistency',
        category: 'DSA',
        taskType: 'consistency',
        requiredDailyFocusMinutes: 15,
        requiredDailySessions: 1,
      }),
    });
    const dailyFocusRes = await api('/api/focus/start', {
      method: 'POST',
      body: JSON.stringify({
        taskId: dailyTaskRes.data.task._id,
        plannedMinutes: 15,
      }),
    });
    await FocusSession.findByIdAndUpdate(dailyFocusRes.data.session._id, {
      $set: {
        startedAt: new Date(Date.now() - 15 * 60 * 1000),
        lastResumedAt: new Date(Date.now() - 15 * 60 * 1000),
      },
    });
    const completeDailyRes = await api(`/api/focus/${dailyFocusRes.data.session._id}/complete`, {
      method: 'POST',
    });
    assert.equal(completeDailyRes.data.coinsAwarded, 10, 'Qualifying consistency focus awards 10 coins');
    assert.equal((await api('/api/wallet')).data.wallet.balance, walletBefore + 12);

    // 14. Insufficient balance handling (Hospital costs 1000 coins)
    const failBuyRes = await api('/api/marketplace/purchase', {
      method: 'POST',
      body: JSON.stringify({ itemSlug: 'hospital', quantity: 1 }),
    });
    assert.equal(failBuyRes.status, 400);
    assert.equal(failBuyRes.data.code, 'INSUFFICIENT_BALANCE');

    // 13. Purchase a house (120) and check unplaced item does NOT raise happiness yet
    const buyHouseRes = await api('/api/marketplace/purchase', {
      method: 'POST',
      body: JSON.stringify({ itemSlug: 'small-house', quantity: 1 }),
    });
    assert.equal(buyHouseRes.status, 201);
    const worldAfterPurchase = await api('/api/world');
    assert.equal(
      worldAfterPurchase.data.world.cityMetrics.happinessScore,
      initialHappiness,
      'Purchasing into inventory must not change city happiness until placed'
    );

    // Fund remaining city-building test budget for purchasing Corner Shop + Territory Expansion
    await creditCoins({
      userId: regRes.data.user.id,
      amount: 400,
      category: 'Test City Budget',
      description: 'World economy journey verification budget',
      bypassDailyCap: true,
    });

    // Purchase 2 roads (30 coins) and a Corner Shop (130 coins)
    const buyRoadRes = await api('/api/marketplace/purchase', {
      method: 'POST',
      body: JSON.stringify({ itemSlug: 'city-road', quantity: 2 }),
    });
    assert.equal(buyRoadRes.status, 201);
    const buyShopRes = await api('/api/marketplace/purchase', {
      method: 'POST',
      body: JSON.stringify({ itemSlug: 'corner-shop', quantity: 1 }),
    });
    assert.equal(buyShopRes.status, 201);

    // 15. Inventory check
    const invRes = await api('/api/inventory');
    const houseInv = invRes.data.items.find((i: { itemSlug: string }) => i.itemSlug === 'small-house');
    const roadInv = invRes.data.items.find((i: { itemSlug: string }) => i.itemSlug === 'city-road');
    const shopInv = invRes.data.items.find((i: { itemSlug: string }) => i.itemSlug === 'corner-shop');
    assert.ok(houseInv.quantityAvailable >= 1);
    assert.ok(roadInv.quantityAvailable >= 2);
    assert.ok(shopInv.quantityAvailable >= 1);

    // 16a. Placing outside unlocked bounds (x: 1, y: 2) must be rejected until user expands
    const lockedPlaceRes = await api(`/api/inventory/${houseInv._id}/place`, {
      method: 'POST',
      body: JSON.stringify({ x: 1, y: 2, rotation: 0 }),
    });
    assert.equal(lockedPlaceRes.status, 400);
    assert.equal(lockedPlaceRes.data.code, 'OUTSIDE_UNLOCKED_AREA');

    // 16b. Place house DISCONNECTED from roads at (3, 12) (2x2 inside 20x14 unlocked bounds)
    const placeDisconnectedHouse = await api(`/api/inventory/${houseInv._id}/place`, {
      method: 'POST',
      body: JSON.stringify({ x: 3, y: 12, rotation: 0 }),
    });
    assert.equal(placeDisconnectedHouse.status, 201);
    assert.equal(placeDisconnectedHouse.data.object.isConnectedToRoad, false);
    assert.ok(
      placeDisconnectedHouse.data.world.cityMetrics.necessities.roadConnectivity < 100,
      'Disconnected house must lower road connectivity score'
    );
    assert.ok(
      placeDisconnectedHouse.data.world.cityMetrics.recommendations.some((r: string) =>
        r.includes('disconnected')
      ),
      'City engine must recommend connecting the disconnected building'
    );

    // Move house to (13, 8) -> touches City Center (11..12, 8..9) so it becomes road connected
    const houseObjId = placeDisconnectedHouse.data.object._id;
    const moveHouseConnected = await api('/api/world/layout', {
      method: 'PATCH',
      body: JSON.stringify({
        objects: [{ id: houseObjId, x: 13, y: 8, rotation: 0 }],
      }),
    });
    assert.equal(moveHouseConnected.status, 200);
    assert.equal(
      moveHouseConnected.data.world.cityMetrics.necessities.roadConnectivity,
      100,
      'House touching City Center must become 100% road connected'
    );

    // Place a road at (11, 7) touching City Center (11, 8) and Corner Shop (2x2) at (11, 5) touching road (11, 7)
    const placeRoadRes = await api(`/api/inventory/${roadInv._id}/place`, {
      method: 'POST',
      body: JSON.stringify({ x: 11, y: 7, rotation: 0 }),
    });
    assert.equal(placeRoadRes.status, 201);

    const placeShopRes = await api(`/api/inventory/${shopInv._id}/place`, {
      method: 'POST',
      body: JSON.stringify({ x: 11, y: 5, rotation: 0 }),
    });
    assert.equal(placeShopRes.status, 201);
    assert.equal(placeShopRes.data.object.isConnectedToRoad, true);
    assert.ok(
      placeShopRes.data.world.cityMetrics.necessities.foodMarkets > 0,
      'Connected Corner Shop must increase Food & Markets necessity'
    );
    assert.ok(
      placeShopRes.data.world.cityMetrics.happinessScore > initialHappiness,
      'Happiness must increase after adding connected house + market'
    );

    // 17b. Expand city -> expands 1 row up/down and 1 col left/right (minX:1, minY:1, maxX:22, maxY:16)
    // Earn enough coins for 250-coin expansion via focus/tasks
    for (let i = 0; i < 4; i++) {
      const t = await api('/api/tasks', {
        method: 'POST',
        body: JSON.stringify({ title: `Sprint ${i}`, category: 'Projects', priority: 'high', estimatedMinutes: 45, isProjectMilestone: true }),
      });
      await api(`/api/tasks/${t.data.task._id}/complete`, { method: 'POST' });
    }
    const expandRes = await api('/api/world/expand', { method: 'POST' });
    assert.equal(expandRes.status, 200);
    assert.deepEqual(expandRes.data.world.unlockedBounds, { minX: 1, minY: 1, maxX: 22, maxY: 16 });
    // Now placing the remaining road at (1, 2) inside newly unlocked column x=1 must succeed!
    const placeInExpandedCol = await api(`/api/inventory/${roadInv._id}/place`, {
      method: 'POST',
      body: JSON.stringify({ x: 1, y: 2, rotation: 0 }),
    });
    assert.equal(placeInExpandedCol.status, 201, 'Placing in newly expanded column must succeed');

    // 18. Consistency & 19. Recovery mission completion
    const simMissRes = await api('/api/consistency/simulate-miss', {
      method: 'POST',
      body: JSON.stringify({ days: 3 }),
    });
    assert.equal(simMissRes.data.world.islandHealth, 'slowed');
    const missionId = simMissRes.data.recoveryMissions[0]._id;
    const recRes = await api('/api/recovery/complete', {
      method: 'POST',
      body: JSON.stringify({ missionId }),
    });
    assert.ok(recRes.data.world.energy > 32);

    // 20b. Logout and login persistence
    await api('/api/auth/logout', { method: 'POST' });
    const relogin = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: testEmail, password: testPassword }),
    });
    assert.equal(relogin.status, 200);
    const persistedWorld = await api('/api/world');
    assert.equal(persistedWorld.data.world.name, 'Maya’s Willowbrook');
    assert.ok(persistedWorld.data.world.cityMetrics.necessities.foodMarkets > 0);

    // Account deletion also removes learning records containing user-created study data.
    const topicRes = await api('/api/learning/topics', {
      method: 'POST',
      body: JSON.stringify({ subject: 'Testing', topic: 'Deletion cleanup', notes: 'temporary test data' }),
    });
    assert.equal(topicRes.status, 201);
    const account = await User.findOne({ email: testEmail });
    assert.ok(account);
    const deleteAccountRes = await api('/api/users/account', {
      method: 'DELETE',
      body: JSON.stringify({ confirmation: 'DELETE' }),
    });
    assert.equal(deleteAccountRes.status, 200);
    assert.equal(await LearningTopic.countDocuments({ userId: account._id }), 0);

    console.log('✅ All 20+ HABITERRA City Simulation & Journey tests passed!');
  } finally {
    server.close();
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}

runTests().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
