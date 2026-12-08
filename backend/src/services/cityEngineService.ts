import { IMarketplaceItem } from '../models/MarketplaceItem';
import { ICityMetrics, IWorld } from '../models/World';
import { WorldObject } from '../models/WorldObject';

function key(x: number, y: number): string {
  return `${x},${y}`;
}

export async function evaluateCitySimulation(world: IWorld): Promise<ICityMetrics> {
  const objects = await WorldObject.find({ worldId: world._id }).populate('itemId');

  // 1. Identify cityCenter perimeter and all road tiles
  const cc = world.cityCenter?.width ? world.cityCenter : { x: 11, y: 8, width: 2, height: 2 };
  const centerTiles = new Set<string>();
  for (let dx = 0; dx < cc.width; dx++) {
    for (let dy = 0; dy < cc.height; dy++) {
      centerTiles.add(key(cc.x + dx, cc.y + dy));
    }
  }

  const roadPositions = new Map<string, (typeof objects)[number]>();
  for (const obj of objects) {
    const item = obj.itemId as unknown as IMarketplaceItem | null;
    if (item?.isRoad) {
      roadPositions.set(key(obj.x, obj.y), obj);
    }
  }

  // 2. BFS from City Center perimeter across connected roads
  const connectedRoads = new Set<string>();
  const queue: Array<{ x: number; y: number }> = [];

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  // Seed BFS with roads orthogonally touching the City Center
  for (const cKey of centerTiles) {
    const [cx, cy] = cKey.split(',').map(Number);
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      const nKey = key(nx, ny);
      if (roadPositions.has(nKey) && !connectedRoads.has(nKey)) {
        connectedRoads.add(nKey);
        queue.push({ x: nx, y: ny });
      }
    }
  }

  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const [dx, dy] of dirs) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      const nKey = key(nx, ny);
      if (roadPositions.has(nKey) && !connectedRoads.has(nKey)) {
        connectedRoads.add(nKey);
        queue.push({ x: nx, y: ny });
      }
    }
  }

  // 3. Evaluate each object's road access & operational state
  let connectedBuildingsCount = 0;
  let totalBuildingsRequiringRoad = 0;
  const disconnectedNames: string[] = [];

  let housingCap = 0;
  let foodCap = 0;
  let utilityCap = 0;
  let natureRecCap = 0;
  let educationCap = 0;
  let healthcareCap = 0;

  let operationalCommercialCount = 0;
  let operationalWaterCount = 0;
  let operationalEduCount = 0;
  let operationalHealthCount = 0;
  let natureRecCount = 0;

  for (const obj of objects) {
    const item = obj.itemId as unknown as IMarketplaceItem | null;
    if (!item) continue;

    let hasRoad = false;
    if (item.isRoad) {
      hasRoad = connectedRoads.has(key(obj.x, obj.y));
    } else if (!item.requiresRoadAccess) {
      hasRoad = true;
    } else {
      totalBuildingsRequiringRoad += 1;
      const isOrthogonallyNear = (
        ax: number,
        ay: number,
        aw: number,
        ah: number,
        bx: number,
        by: number,
        bw: number,
        bh: number
      ) => {
        const gapX = Math.max(0, bx - (ax + aw), ax - (bx + bw));
        const gapY = Math.max(0, by - (ay + ah), ay - (by + bh));
        const overlapX = Math.min(ax + aw, bx + bw) - Math.max(ax, bx);
        const overlapY = Math.min(ay + ah, by + bh) - Math.max(ay, by);
        return (
          (gapX <= 0.5 && overlapY > 0.05) ||
          (gapY <= 0.5 && overlapX > 0.05)
        );
      };

      if (isOrthogonallyNear(obj.x, obj.y, obj.width, obj.height, cc.x, cc.y, cc.width, cc.height)) {
        hasRoad = true;
      } else {
        for (const rKey of connectedRoads) {
          const [rx, ry] = rKey.split(',').map(Number);
          if (isOrthogonallyNear(obj.x, obj.y, obj.width, obj.height, rx, ry, 1, 1)) {
            hasRoad = true;
            break;
          }
        }
      }
      if (hasRoad) {
        connectedBuildingsCount += 1;
      } else {
        disconnectedNames.push(item.name);
      }
    }

    const operational = item.isRoad ? hasRoad : !item.requiresRoadAccess || hasRoad;

    if (obj.isConnectedToRoad !== hasRoad || obj.isOperational !== operational) {
      obj.isConnectedToRoad = hasRoad;
      obj.isOperational = operational;
      await obj.save();
    }

    if (!operational || item.isRoad) continue;

    switch (item.category) {
      case 'Residential':
        housingCap += item.serviceCapacity || 8;
        break;
      case 'Commercial':
        foodCap += item.serviceCapacity || 12;
        operationalCommercialCount += 1;
        break;
      case 'Infrastructure':
        utilityCap += item.serviceCapacity || 20;
        operationalWaterCount += 1;
        break;
      case 'Nature':
      case 'Recreation':
        natureRecCap += item.serviceCapacity || 8;
        natureRecCount += 1;
        break;
      case 'Education':
        educationCap += item.serviceCapacity || 18;
        operationalEduCount += 1;
        break;
      case 'Healthcare':
        healthcareCap += item.serviceCapacity || 18;
        operationalHealthCount += 1;
        break;
    }
  }

  // 4. Calculate 6 independent city necessities (0-100)
  const roadConnectivity =
    totalBuildingsRequiringRoad === 0
      ? 100
      : Math.round((connectedBuildingsCount / totalBuildingsRequiringRoad) * 100);

  const targetResidents = world.expansionLevel * 20;
  const housing = Math.min(100, Math.round((housingCap / Math.max(16, targetResidents)) * 100));

  const populationBenchmark = Math.max(16, housingCap);
  const foodMarkets = Math.min(100, Math.round((foodCap / populationBenchmark) * 100));

  const utilityBenchmark = Math.max(16, housingCap + connectedBuildingsCount * 2);
  const waterUtilities = Math.min(100, Math.round((utilityCap / utilityBenchmark) * 100));

  const natureBenchmark = Math.max(24, Math.round(housingCap * 1.1) + 12);
  const natureRecreation = Math.min(100, Math.round((natureRecCap / natureBenchmark) * 100));

  const eduScore = Math.min(100, Math.round((educationCap / Math.max(18, housingCap)) * 100));
  const healthScore = Math.min(100, Math.round((healthcareCap / Math.max(18, housingCap)) * 100));
  const educationHealthcare = Math.round(eduScore * 0.5 + healthScore * 0.5);

  // 5. Weighted City Happiness Score (20/15/15/15/15/20)
  const happinessScore = Math.round(
    roadConnectivity * 0.2 +
      housing * 0.15 +
      foodMarkets * 0.15 +
      waterUtilities * 0.15 +
      natureRecreation * 0.15 +
      educationHealthcare * 0.2
  );

  // 6. Strongest, Weakest, Missing Infrastructure & Dynamic Recommendations
  const categoryEntries: Array<{ label: string; score: number }> = [
    { label: 'Road Connectivity', score: roadConnectivity },
    { label: 'Housing', score: housing },
    { label: 'Food & Markets', score: foodMarkets },
    { label: 'Water & Utilities', score: waterUtilities },
    { label: 'Nature & Recreation', score: natureRecreation },
    { label: 'Education & Healthcare', score: educationHealthcare },
  ];

  const sorted = [...categoryEntries].sort((a, b) => b.score - a.score);
  const strongestNecessity = sorted[0]?.label || 'Road Connectivity';
  const weakestNecessity = sorted[sorted.length - 1]?.label || 'Food & Markets';

  const missingInfrastructure: string[] = [];
  if (disconnectedNames.length > 0) {
    missingInfrastructure.push(`Road connection to ${disconnectedNames.slice(0, 2).join(', ')}`);
  }
  if (operationalCommercialCount === 0) missingInfrastructure.push('Food Market / Grocery Store');
  if (operationalWaterCount === 0) missingInfrastructure.push('Water Tower / Utility Station');
  if (operationalEduCount === 0) missingInfrastructure.push('Library or Learning Center');
  if (operationalHealthCount === 0) missingInfrastructure.push('Neighborhood Clinic');
  if (natureRecCount < 2) missingInfrastructure.push('City Park or Playground');

  const recommendations: string[] = [];
  for (const name of disconnectedNames.slice(0, 2)) {
    recommendations.push(`Your ${name} is disconnected from the road network.`);
  }
  if (roadConnectivity < 100 && disconnectedNames.length === 0) {
    recommendations.push('Your residential area needs better road connectivity.');
  }
  if (foodMarkets < 60) {
    recommendations.push('Your city needs more access to food markets.');
  }
  if (waterUtilities < 60) {
    recommendations.push('Build a Water Tower or Utility Station to support growing neighborhoods.');
  }
  if (natureRecreation < 60) {
    recommendations.push('Consider adding a park or playground to improve recreational coverage.');
  }
  if (eduScore < 50) {
    recommendations.push('Add a Town Library or School to raise educational coverage.');
  }
  if (healthScore < 50) {
    recommendations.push('Place a Neighborhood Clinic to ensure healthcare access for residents.');
  }
  if (housing < 60) {
    recommendations.push('Construct more residential houses or apartments to welcome new residents.');
  }
  if (recommendations.length === 0) {
    recommendations.push('Your town is balanced and thriving! Expand your land to grow new districts.');
  }

  const happinessExplanation: string[] = [
    `Happiness (${happinessScore}/100) reflects weighted city infrastructure coverage — strongest in ${strongestNecessity} (${sorted[0]?.score}%) and lowest in ${weakestNecessity} (${sorted[sorted.length - 1]?.score}%).`,
    disconnectedNames.length > 0
      ? `${disconnectedNames.length} placed building(s) cannot operate until connected by road to the City Center.`
      : `All ${connectedBuildingsCount} road-requiring buildings are connected to the City Center.`,
    `Operational housing supports ${housingCap} residents; unplaced inventory items do not count until placed on the map.`,
  ];

  const metrics: ICityMetrics = {
    happinessScore,
    necessities: {
      roadConnectivity,
      housing,
      foodMarkets,
      waterUtilities,
      natureRecreation,
      educationHealthcare,
    },
    populationCapacity: housingCap,
    connectedBuildingsCount,
    totalBuildingsRequiringRoad,
    strongestNecessity,
    weakestNecessity,
    missingInfrastructure,
    recommendations,
    happinessExplanation,
  };

  world.cityMetrics = metrics;
  await world.save();

  return metrics;
}
