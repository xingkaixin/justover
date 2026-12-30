import { edgeDistance, laneWidth, type Pose, type Start } from "../src/game";

export interface TrackLayout {
  width: number;
  height: number;
  scale: number;
  start: number;
  lane: number;
}

export interface CameraFrame {
  startY: number;
  travel: number;
  progress: number;
  factor: number;
  scroll: number;
  ground: number;
  goal: number;
  finishEdgeY: number;
}

export function computeLayout(width: number, height: number): TrackLayout {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const scale = Math.min(safeH * 0.000435, (safeW * 0.64) / laneWidth);
  const start = safeH * 0.695;
  return { width: safeW, height: safeH, scale, start, lane: laneWidth * scale };
}

export function computeCamera(
  pose: Pose,
  origin: Start,
  layout: TrackLayout,
  reducedMotion: boolean,
): CameraFrame {
  const { height, scale, start: baseline } = layout;
  const startY = baseline - origin.y * scale;
  const travel = Math.max(0, pose.y - origin.y);
  const progress = Math.min(1, travel / (origin.target - origin.y));
  const factor = reducedMotion ? 1 : 1 + 0.22 * progress;
  const past = Math.max(0, pose.y - origin.target);
  const tail = startY - height * 0.14 * progress - Math.min(height * 0.16, past * scale * factor);
  const scroll = tail - startY + travel * scale * factor;
  const ground = startY + scroll;
  const goal = (origin.y - origin.target) * scale;
  const finishEdgeY = startY + goal - edgeDistance * scale;
  return { startY, travel, progress, factor, scroll, ground, goal, finishEdgeY };
}
