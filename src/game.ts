export const target = 1000
export const maxPull = 430
export const laneWidth = 840
export const carLength = 390

export type Pose = { x: number; y: number; angle: number }

function variation(limit: number) {
  return (Math.random() * 2 - 1) * limit
}

export function newStart(): Pose {
  return { x: variation(120), y: variation(90), angle: variation(0.14) }
}

export function windUp(start: Pose, pull: number, steer: number): Pose {
  const angle = Math.max(-0.4, Math.min(0.4, start.angle + steer))
  return { x: start.x - pull * Math.sin(angle), y: start.y - pull * Math.cos(angle), angle }
}

export function distancePastLine(car: Pose) {
  // The rounded bumper corners sit 4 mm ahead of the middle of the tail.
  const corner = 63 * Math.abs(Math.sin(car.angle)) - 4 * Math.cos(car.angle)
  return car.y - Math.max(0, corner) - target
}

function offTrack(car: Pose) {
  const side = Math.sin(car.angle)
  const front = car.x + 305 * side
  const back = car.x + 85 * side
  return Math.max(Math.abs(front), Math.abs(back)) + 103 * Math.cos(car.angle) > laneWidth / 2
}

export function launch(release: Pose, pull: number) {
  const p = pull / maxPull
  const spring = 1 + variation(0.006)
  const friction = 1 + variation(0.006)
  const travel = ((pull + 1170 * p * (1.75 - 0.75 * p)) * spring) / friction
  const curvature = variation(0.00009)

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
  for (let mm = 1; mm <= Math.ceil(travel); mm++) {
    const distance = Math.min(mm, travel)
    if (offTrack(at(distance))) {
      exit = distance
      break
    }
  }
  const duration = 2900 * Math.sqrt(travel / (target + maxPull))
  const drive = 0.1
  const peak = 1 / (drive / 2 + (1 - drive) / 3)

  return (elapsed: number) => {
    const t = Math.min(elapsed / duration, 1)
    const coast = (1 - t) / (1 - drive)
    const fraction = t < drive ? (peak * t * t) / (2 * drive) : 1 - (peak * (1 - drive) * coast ** 3) / 3
    const velocity = t < drive ? t / drive : coast ** 2
    const distance = travel * fraction
    // Brake over the next 120 mm to leave the offending wheel visibly outside the lane.
    const braking = Math.max(0, Math.min(1, (distance - exit) / 240))
    const done = t === 1 || braking === 1
    return {
      car: at(Math.min(distance, exit) + 120 * braking * (2 - braking)),
      speed: done ? 0 : (velocity * duration * (1 - braking)) / 3000,
      out: distance >= exit,
      done,
    }
  }
}

export function millimeters(distance: number) {
  const rounded = Math.round(Math.abs(distance))
  return rounded === 0 && distance !== 0 ? '<1' : String(rounded)
}
