import assert from 'node:assert/strict';
import { screenToWorldCoordinates } from './worldCoordinates';

// A CSS-scaled and camera-translated surface reports its final viewport rectangle.
// These cases cover different zooms, pans/page scrolls, and map aspect ratios.
const cases = [
  { rect: { left: 120, top: 80, width: 960, height: 640 }, grid: [24, 16], tile: [0, 0] },
  { rect: { left: -35, top: 145, width: 1440, height: 960 }, grid: [24, 16], tile: [12, 8] },
  { rect: { left: 210, top: -90, width: 480, height: 320 }, grid: [24, 16], tile: [23.5, 15.5] },
  { rect: { left: 18, top: 42, width: 1320, height: 660 }, grid: [30, 15], tile: [7.25, 11.5] },
] as const;

for (const { rect, grid, tile } of cases) {
  const pointerX = rect.left + (tile[0] / grid[0]) * rect.width;
  const pointerY = rect.top + (tile[1] / grid[1]) * rect.height;
  const actual = screenToWorldCoordinates(pointerX, pointerY, rect, grid[0], grid[1]);
  assert.ok(actual);
  assert.ok(Math.abs(actual.x - tile[0]) < 1e-9);
  assert.ok(Math.abs(actual.y - tile[1]) < 1e-9);
}

assert.equal(
  screenToWorldCoordinates(99, 120, { left: 100, top: 100, width: 600, height: 400 }, 24, 16),
  null,
  'coordinates outside the visible world are rejected'
);
assert.equal(
  screenToWorldCoordinates(100, 100, { left: 100, top: 100, width: 0, height: 400 }, 24, 16),
  null,
  'zero-sized surfaces are rejected'
);

console.log('World coordinate conversion regression cases passed.');
