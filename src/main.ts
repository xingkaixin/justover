import {
  distancePastLine,
  launch,
  maxPull,
  millimeters,
  newStart,
  windUp,
  carLength,
  type Failure,
  startWinding,
  type Pose,
} from './game'
import { setScene, layout, render, resize } from './renderer'
import { initGarage, nextSetup } from './garage'
import * as audio from './audio'

const canvas = document.querySelector('canvas')!
const hint = document.querySelector<HTMLElement>('.hint')!
const arrow = hint.querySelector('svg')!
const badge = document.querySelector<HTMLElement>('#wind')!
const windText = badge.querySelector('span')!
const result = document.querySelector<HTMLElement>('#result')!
const score = document.querySelector<HTMLElement>('#score')!
const status = document.querySelector('#status')!
const distance = document.querySelector('#distance')!
const unit = document.querySelector<HTMLElement>('#unit')!
const best = document.querySelector('#best')!
const dialog = document.querySelector<HTMLDialogElement>('#helpDialog')!
const customize = document.querySelector<HTMLButtonElement>('#customize')!
const sound = document.querySelector('#sound')!
const retry = document.querySelector<HTMLButtonElement>('#retry')!
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
let setup = nextSetup(false)
let record = Infinity
let state: 'ready' | 'charging' | 'rolling' | 'result' = 'ready'
let start = newStart()
let wind = startWinding(start)
let winding = wind(0)
let car: Pose = start
let failure: Failure = null
let fall = 0
let pull = 0
let steer = 0
let pushing = false
let lastTime = 0
let drag: { id: number; x: number; y: number } | undefined

function draw() {
  const { scale, width, start: baseline } = layout()
  const aiming = state === 'charging'
  if (state === 'ready') arrow.style.translate = start.x * scale + 'px'
  badge.hidden = !aiming || winding.locks === 0
  if (!badge.hidden) {
    const nose = car.x + Math.sin(car.angle) * carLength
    const side = start.x > 0 ? -1 : 1
    badge.style.left = width / 2 + (nose + side * carLength * 0.52) * scale + 'px'
    badge.style.top = baseline - (car.y + carLength) * scale + 'px'
    badge.classList.toggle('locked', winding.returning)
  }
  render(car, winding.origin, {
    aiming,
    launched: state === 'rolling' || state === 'result',
    failure,
    fall,
    reducedMotion: reducedMotion.matches,
    lift: aiming && winding.returning && !reducedMotion.matches ? Math.min(1, pull / 65) : 0,
  })
}

function applySetup() {
  record = Number(localStorage.getItem(setup.recordKey)) || Infinity
  best.textContent = isFinite(record) ? millimeters(record) : '—'
  setScene(setup.surface, setup.sprite, draw)
}

function reset() {
  if (state === 'result') {
    start = newStart()
    setup = nextSetup(true)
    applySetup()
  }
  customize.hidden = false
  wind = startWinding(start)
  winding = wind(0)
  state = 'ready'
  car = start
  pull = steer = 0
  failure = null
  fall = 0
  drag = undefined
  pushing = false
  hint.hidden = false
  result.hidden = true
  draw()
}

function showDistance(delta: number) {
  const crossed = delta > 0
  score.className = failure ? 'out' : crossed ? 'crossed' : ''
  if (failure) status.textContent = failure === 'side' ? '冲出赛道' : '掉下桌了'
  else status.textContent = crossed ? '已越线' : delta === 0 ? '压线，未越过' : '还差'
  unit.hidden = failure !== null || delta === 0
  distance.textContent = unit.hidden ? '' : millimeters(delta)
}

function finish(delta: number) {
  state = 'result'
  const crossed = !failure && delta > 0
  if (crossed && delta < record) {
    record = delta
    localStorage.setItem(setup.recordKey, String(record))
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
  const previous = winding
  winding = wind(next)
  if (winding.locks > previous.locks) {
    audio.beep(1050, 0.035)
    audio.beep(560, 0.09, 0.035)
    windText.textContent = '×' + winding.locks
  } else if (next === maxPull && pull < maxPull) {
    audio.beep(520, 0.12)
  } else if (next > pull && !winding.returning && Math.floor(pull / 25) !== Math.floor(next / 25)) {
    audio.beep(920)
  }
  pull = next
  car = windUp(winding.origin, pull, steer)
  draw()
}

function drop(delta: number) {
  const start = performance.now()
  function frame(now: number) {
    fall = reducedMotion.matches ? 1 : Math.min(1, Math.max(0, now - start) / 480)
    draw()
    if (fall < 1) requestAnimationFrame(frame)
    else finish(delta)
  }
  frame(start)
}

function fire() {
  if (!winding.stored && !winding.active) return reset()
  drag = undefined
  state = 'rolling'
  const sample = launch(car, pull, winding, winding.origin.target, setup.tune)
  const start = performance.now()
  audio.beep(340, 0.08)
  result.hidden = false
  retry.hidden = true
  function frame(now: number) {
    const motion = sample(Math.max(0, now - start))
    car = motion.car
    failure = motion.failure
    const delta = distancePastLine(car, winding.origin.target)
    showDistance(delta)
    audio.roll(motion.speed)
    if (failure === 'drop') return drop(delta)
    if (motion.done) finish(delta)
    else requestAnimationFrame(frame)
    draw()
  }
  frame(start)
}

function begin() {
  audio.unlock()
  customize.hidden = true
  hint.hidden = true
  state = 'charging'
  draw()
}

canvas.onpointerdown = (event) => {
  if (state !== 'ready' || event.button !== 0) return
  const { width, start: baseline, lane, scale } = layout()
  if (
    Math.abs(event.clientX - width / 2) > lane / 2 ||
    event.clientY < baseline - (start.y + carLength + 60) * scale
  )
    return
  canvas.setPointerCapture(event.pointerId)
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY }
  begin()
}

function move(event: PointerEvent) {
  if (drag?.id !== event.pointerId) return
  const { scale } = layout()
  steer = (drag.x - event.clientX) / (scale * 1200)
  charge((event.clientY - drag.y) / scale)
}
canvas.onpointermove = move
canvas.onpointerup = (event) => {
  if (drag?.id !== event.pointerId) return
  move(event)
  fire()
}

function cancel() {
  if (state === 'charging') reset()
}
canvas.onpointercancel = (event) => {
  if (drag?.id === event.pointerId) cancel()
}
window.addEventListener('blur', cancel)

function moveWithKeys(now: number) {
  const elapsed = Math.max(0, now - lastTime)
  lastTime += elapsed
  charge(pull + (elapsed * maxPull) / (pushing ? -420 : 1200))
}

function windWithKeys(now: number) {
  if (state !== 'charging' || drag) return
  moveWithKeys(now)
  requestAnimationFrame(windWithKeys)
}

window.addEventListener('keydown', (event) => {
  if (document.querySelector('dialog[open]')) return
  if (event.code === 'Escape') return cancel()
  if (state === 'charging' && !drag && ['ArrowLeft', 'ArrowRight', 'ArrowUp'].includes(event.code)) {
    event.preventDefault()
    moveWithKeys(event.timeStamp)
    if (event.code === 'ArrowUp') pushing = true
    else steer = car.angle - winding.origin.angle + (event.code === 'ArrowLeft' ? -0.02 : 0.02)
  }
  if (event.code !== 'Space' || event.target instanceof HTMLButtonElement) return
  event.preventDefault()
  if (event.repeat) return
  if (state === 'result') return reset()
  if (state !== 'ready') return
  begin()
  lastTime = event.timeStamp
  requestAnimationFrame(windWithKeys)
})
window.addEventListener('keyup', (event) => {
  if (state !== 'charging' || drag) return
  if (event.code === 'ArrowUp' || event.code === 'Space') {
    moveWithKeys(event.timeStamp)
    pushing = false
    if (event.code === 'Space') fire()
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
initGarage(() => {
  setup = nextSetup(false)
  applySetup()
  customize.blur()
})
resize()
applySetup()
