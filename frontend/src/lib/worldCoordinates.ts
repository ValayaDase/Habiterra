export interface WorldSurfaceRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Convert viewport pointer coordinates into fractional world tile coordinates.
 * getBoundingClientRect already includes the surface's CSS scale/translation; subtracting
 * its viewport origin also naturally accounts for page scrolling and camera panning.
 */
export function screenToWorldCoordinates(
  clientX: number,
  clientY: number,
  rect: WorldSurfaceRect,
  gridWidth: number,
  gridHeight: number
): { x: number; y: number } | null {
  if (rect.width <= 0 || rect.height <= 0 || gridWidth <= 0 || gridHeight <= 0) return null;
  const x = ((clientX - rect.left) / rect.width) * gridWidth;
  const y = ((clientY - rect.top) / rect.height) * gridHeight;
  if (x < 0 || y < 0 || x >= gridWidth || y >= gridHeight) return null;
  return { x, y };
}
