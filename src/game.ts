import type { Tuning } from './tuning'

const frontAxle = 305
const halfTrack = 103
export const edgeDistance = frontAxle + 120
export type Failure = 'side' | 'drop' | null
export const maxPull = 430
export const laneWidth = 840
export const carLength = 390

export type Pose = { x: number; y: number; angle: number }
export type Start = Pose & { target: number }

function variation(limit: number) {
  return (Math.random() * 2 - 1) * limit
}

export function newStart(): Start {
  return { x: variation(105), y: variation(60), angle: variation(0.085), target: 2100 + variation(540) }
}

function replaceCar(start: Start): Start {
  return {
    ...start,
    x: start.x + variation(15),
    y: start.y + variation(12),
    angle: start.angle + variation(0.015),
  }
}

function windSpring(pull: number) {
  return 1000 * (pull / maxPull) * (1 + variation(0.006))
}

export function startWinding(start: Start) {
  let origin = start
  let stored = 0
  let locks = 0
  let base = 0
  let peak = 0
  let returning = false

  return (pull: number) => {
    // Ignore about 10 screen pixels of finger jitter before changing direction.
    const reversal = 32
    if (returning) {
      base = Math.min(base, pull)
      if (pull - base >= reversal || base === 0) {
        returning = false
        peak = base
      }
    }
    if (!returning) {
      peak = Math.max(peak, pull)
      if (peak - pull >= reversal) {
        stored += windSpring(peak - base)
        locks++
        origin = replaceCar(origin)
        returning = true
        base = pull
      }
    }
    return { origin, stored, locks, returning, active: returning ? 0 : Math.max(0, pull - base) }
  }
}

export function windUp(start: Pose, pull: number, steer: number): Pose {
  const angle = Math.max(-0.3, Math.min(0.3, start.angle + steer))
  return { x: start.x - pull * Math.sin(angle), y: start.y - pull * Math.cos(angle), angle }
}

export function distancePastLine(car: Pose, target: number) {
  // The rounded bumper corners sit 4 mm ahead of the middle of the tail.
  const corner = 63 * Math.abs(Math.sin(car.angle)) - 4 * Math.cos(car.angle)
  return car.y - Math.max(0, corner) - target
}

function failureAt(car: Pose, target: number): Failure {
  const side = Math.sin(car.angle)
  const front = car.x + frontAxle * side
  const back = car.x + 85 * side
  const forward = Math.cos(car.angle)
  if (Math.max(Math.abs(front), Math.abs(back)) + halfTrack * forward > laneWidth / 2) return 'side'
  const leadingWheel = car.y + frontAxle * forward + halfTrack * Math.abs(side)
  return leadingWheel > target + edgeDistance ? 'drop' : null
}

export function launch(
  release: Pose,
  pull: number,
  winding: { stored: number; active: number },
  target: number,
  tune: Tuning,
) {
  const friction = 1 + variation(0.004)
  const energy = winding.stored + windSpring(winding.active)
  const travel = (pull + energy * tune.range) / friction
  const curvature = variation(0.000024 * tune.drift)

  function at(s: number): Pose {
    const turn = curvature * s
    const angle = release.angle + turn
    const chord = turn === 0 ? s : (2 * Math.sin(turn / 2)) / curvature
    return {
      x: release.x + chord * Math.sin(release.angle + turn / 2),
      y: release.y + chord * Math.cos(release.angle + turn / 2),
      angle,
    }
  }

  // Check the path in millimetres so a skipped frame cannot skip a sideline crossing.
  let exit = Infinity
  let failure: Failure = null
  for (let mm = 1; mm <= Math.ceil(travel); mm++) {
    const distance = Math.min(mm, travel)
    failure = failureAt(at(distance), target)
    if (failure) {
      exit = distance
      break
    }
  }
  const load = Math.sqrt((pull + energy) / (2300 * friction))
  const powered = 340 * load * tune.spool
  const duration = powered + 3060 * load * tune.coast
  const drive = powered / duration
  const peak = 1 / (drive / 2 + (1 - drive) / 3)

  return (elapsed: number) => {
    const t = Math.min(elapsed / duration, 1)
    const coast = (1 - t) / (1 - drive)
    const fraction = t < drive ? (peak * t * t) / (2 * drive) : 1 - (peak * (1 - drive) * coast ** 3) / 3
    const velocity = t < drive ? t / drive : coast ** 2
    const distance = travel * fraction
    if (failure === 'drop' && distance >= exit) {
      return { car: at(exit), speed: 0, failure, done: true }
    }
    // Brake over the next 120 mm to leave the offending wheel visibly outside the lane.
    const braking = Math.max(0, Math.min(1, (distance - exit) / 240))
    const done = t === 1 || braking === 1
    return {
      car: at(Math.min(distance, exit) + 120 * braking * (2 - braking)),
      speed: done ? 0 : (velocity * peak * travel * (1 - braking)) / (duration * 2.15),
      failure: distance >= exit ? failure : null,
      done,
    }
  }
}

export function millimeters(distance: number) {
  const rounded = Math.round(Math.abs(distance))
  return rounded === 0 && distance !== 0 ? '<1' : String(rounded)
}
