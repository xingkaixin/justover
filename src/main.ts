import { distancePastLine, launch, maxPull, millimeters, newStart, windUp, carLength } from './game'
import { carLoaded, layout, render, resize } from './renderer'
import * as audio from './audio'

const canvas = document.querySelector('canvas')!
const hint = document.querySelector<HTMLElement>('.hint')!
const arrow = hint.querySelector('svg')!
const result = document.querySelector<HTMLElement>('#result')!
const score = document.querySelector<HTMLElement>('#score')!
const status = document.querySelector('#status')!
const distance = document.querySelector('#distance')!
const unit = document.querySelector<HTMLElement>('#unit')!
const best = document.querySelector('#best')!
const dialog = document.querySelector('dialog')!
const sound = document.querySelector('#sound')!
const retry = document.querySelector<HTMLButtonElement>('#retry')!
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
let record = Number(localStorage.getItem('tailBest')) || Infinity
let state: 'ready' | 'charging' | 'rolling' | 'result' = 'ready'
let origin = newStart()
let car = origin
let out = false
let pull = 0
let steer = 0
let windStart = 0
let drag: { id: number; x: number; y: number } | undefined

function draw() {
  if (state === 'ready') arrow.style.translate = origin.x * layout().scale + 'px'
  render(car, origin, state === 'charging', out, reducedMotion.matches)
}

function reset() {
  if (state === 'result') origin = newStart()
  state = 'ready'
  car = origin
  pull = steer = 0
  out = false
  drag = undefined
  hint.hidden = false
  result.hidden = true
  draw()
}

function showDistance(delta: number) {
  const crossed = delta > 0
  score.className = out ? 'out' : crossed ? 'crossed' : ''
  status.textContent = out ? '冲出赛道' : crossed ? '已越线' : delta === 0 ? '压线，未越过' : '还差'
  unit.hidden = out || delta === 0
  distance.textContent = unit.hidden ? '' : millimeters(delta)
}

function finish(delta: number) {
  state = 'result'
  const crossed = !out && delta > 0
  if (crossed && delta < record) {
    record = delta
    localStorage.setItem('tailBest', String(record))
    best.textContent = millimeters(record)
    if (!reducedMotion.matches) {
      best.parentElement!.animate({ transform: ['scale(1)', 'scale(1.12)', 'scale(1)'] }, 420)
    }
  }
  retry.hidden = false
  audio.beep(crossed ? 660 : 294, 0.22)
  audio.beep(crossed ? 988 : 220, 0.35, 0.105)
}

function charge(distance: number) {
  const next = Math.max(0, Math.min(maxPull, distance))
  if (Math.floor(pull / 25) !== Math.floor(next / 25)) audio.beep(920)
  pull = next
  car = windUp(origin, pull, steer)
  draw()
}

function release() {
  drag = undefined
  if (pull < 9) return reset()
  state = 'rolling'
  const sample = launch(car, pull)
  const start = performance.now()
  audio.beep(340, 0.08)
  result.hidden = false
  retry.hidden = true
  function frame(now: number) {
    const motion = sample(Math.max(0, now - start))
    car = motion.car
    out = motion.out
    const delta = distancePastLine(car)
    showDistance(delta)
    audio.roll(motion.speed)
    if (motion.done) finish(delta)
    else requestAnimationFrame(frame)
    draw()
  }
  frame(start)
}

function begin() {
  audio.unlock()
  hint.hidden = true
  state = 'charging'
  draw()
}

canvas.onpointerdown = (event) => {
  if (state !== 'ready' || event.button !== 0) return
  const { width, start, lane, scale } = layout()
  if (
    Math.abs(event.clientX - width / 2) > lane / 2 ||
    event.clientY < start - (origin.y + carLength + 60) * scale
  )
    return
  canvas.setPointerCapture(event.pointerId)
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY }
  begin()
}

function move(event: PointerEvent) {
  if (drag?.id !== event.pointerId) return
  const { scale } = layout()
  steer = (drag.x - event.clientX) / (scale * 680)
  charge((event.clientY - drag.y) / scale)
}
canvas.onpointermove = move
canvas.onpointerup = (event) => {
  if (drag?.id !== event.pointerId) return
  move(event)
  release()
}

function cancel() {
  if (state === 'charging') reset()
}
canvas.onpointercancel = (event) => {
  if (drag?.id === event.pointerId) cancel()
}
window.addEventListener('blur', cancel)

const keyboardRate = maxPull / 1500
window.addEventListener('keydown', (event) => {
  if (dialog.open) return
  if (event.code === 'Escape') cancel()
  if (state === 'charging' && !drag && (event.code === 'ArrowLeft' || event.code === 'ArrowRight')) {
    event.preventDefault()
    steer = car.angle - origin.angle + (event.code === 'ArrowLeft' ? -0.03 : 0.03)
    charge(pull)
  }
  if (event.code !== 'Space' || event.target instanceof HTMLButtonElement) return
  event.preventDefault()
  if (event.repeat) return
  if (state === 'result') return reset()
  if (state !== 'ready') return
  begin()
  windStart = event.timeStamp
  function wind(now: number) {
    if (state !== 'charging' || drag) return
    charge((now - windStart) * keyboardRate)
    if (pull < maxPull) requestAnimationFrame(wind)
  }
  requestAnimationFrame(wind)
})
window.addEventListener('keyup', (event) => {
  if (event.code === 'Space' && state === 'charging' && !drag) {
    charge((event.timeStamp - windStart) * keyboardRate)
    release()
  }
})
sound.setAttribute('aria-pressed', String(audio.enabled))
sound.addEventListener('click', () => {
  audio.toggle()
  sound.setAttribute('aria-pressed', String(audio.enabled))
  audio.beep(740, 0.15)
})
document.querySelector('#help')!.addEventListener('click', () => {
  cancel()
  dialog.showModal()
})
retry.addEventListener('click', reset)
window.addEventListener('resize', () => {
  resize()
  draw()
})
if (isFinite(record)) best.textContent = millimeters(record)
resize()
carLoaded.then(draw)
