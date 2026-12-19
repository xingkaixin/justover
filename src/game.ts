export const target = 1000
export const maxPull = 620

function stopPosition(pull: number) {
  const p = pull / maxPull
  return 1170 * p * (1.75 - 0.75 * p)
}

export function launch(pull: number) {
  const stop = stopPosition(pull)
  const duration = 2900 * Math.sqrt((stop + pull) / (target + maxPull))
  const drive = 0.1
  const peak = 1 / (drive / 2 + (1 - drive) / 3)

  return (elapsed: number) => {
    const t = Math.min(elapsed / duration, 1)
    if (t === 1) return { position: stop, speed: 0, done: true }

    // Integrate the linear run-up and quadratic coast so frame rate never affects the stop.
    const coast = (1 - t) / (1 - drive)
    const distance = t < drive ? (peak * t * t) / (2 * drive) : 1 - (peak * (1 - drive) * coast ** 3) / 3
    const velocity = t < drive ? t / drive : coast ** 2
    return {
      position: (stop + pull) * distance - pull,
      speed: (velocity * duration) / 3000,
      done: false,
    }
  }
}

export function millimeters(distance: number) {
  const rounded = Math.round(Math.abs(distance))
  return rounded === 0 && distance !== 0 ? '<1' : String(rounded)
}
