import {
  distancePastLine,
  launch,
  maxPull,
  millimeters,
  newStart,
  windUp,
  carLength,
  type Failure,
  replaceCar,
  windSpring,
  type Pose,
} from './game'
import { carLoaded, layout, render, resize } from './renderer'
import * as audio from './audio'

const canvas = document.querySelector('canvas')!
const hint = document.querySelector<HTMLElement>('.hint')!
const arrow = hint.querySelector('svg')!
const instruction = document.querySelector('#instruction')!
const wind = document.querySelector<HTMLElement>('#wind')!
const windText = wind.querySelector('span')!
const actions = document.querySelector<HTMLElement>('#actions')!
const lockButton = document.querySelector<HTMLButtonElement>('#lock')!
const launchButton = document.querySelector<HTMLButtonElement>('#launch')!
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
let record = Number(localStorage.getItem('edgeBest')) || Infinity
let state: 'ready' | 'charging' | 'held' | 'returning' | 'rolling' | 'result' = 'ready'
let origin = newStart()
let car: Pose = origin
let winds = 0
let stored = 0
let lift = 0
let failure: Failure = null
let fall = 0
let pull = 0
let steer = 0
let windStart = 0
let drag: { id: number; x: number; y: number } | undefined

function draw() {
  if (state === 'ready') arrow.style.translate = origin.x * layout().scale + 'px'
  render(car, origin, {
    aiming: state === 'charging' || state === 'held',
    launched: state === 'rolling' || state === 'result',
    failure,
    fall,
    reducedMotion: reducedMotion.matches,
    lift,
  })
}

function reset() {
  if (state === 'result') {
    origin = newStart()
    winds = stored = 0
  }
  instruction.textContent = winds ? '继续下拉蓄力' : '向下拉，松手选择'
  wind.hidden = winds === 0
  windText.textContent = '已锁 ' + winds + ' 次'
  actions.hidden = winds === 0
  lockButton.hidden = true
  state = 'ready'
  car = origin
  pull = steer = lift = 0
  failure = null
  fall = 0
  drag = undefined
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
    localStorage.setItem('edgeBest', String(record))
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
  if (next === maxPull && pull < maxPull) audio.beep(520, 0.12)
  if (Math.floor(pull / 25) !== Math.floor(next / 25)) audio.beep(920)
  pull = next
  car = windUp(origin, pull, steer)
  draw()
}

function lock() {
  state = 'returning'
  actions.hidden = true
  wind.hidden = false
  stored += windSpring(pull)
  winds++
  const from = car
  origin = replaceCar(origin, car.angle)
  audio.beep(820, 0.14)
  windText.textContent = '已锁 ' + winds + ' 次'
  const start = performance.now()
  function moveBack(now: number) {
    const t = Math.max(0, Math.min(1, (now - start) / 280))
    const k = t * t * (3 - 2 * t)
    lift = Math.sin(t * Math.PI)
    car = {
      x: from.x + k * (origin.x - from.x),
      y: from.y + k * (origin.y - from.y),
      angle: from.angle + k * (origin.angle - from.angle),
    }
    draw()
    if (t < 1) requestAnimationFrame(moveBack)
    else reset()
  }
  if (reducedMotion.matches) reset()
  else requestAnimationFrame(moveBack)
}

function hold() {
  drag = undefined
  if (pull === 0) return reset()
  state = 'held'
  wind.hidden = true
  actions.hidden = false
  lockButton.hidden = false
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
  state = 'rolling'
  hint.hidden = wind.hidden = actions.hidden = true
  const sample = launch(car, pull, stored, origin.target)
  const start = performance.now()
  audio.beep(340, 0.08)
  result.hidden = false
  retry.hidden = true
  function frame(now: number) {
    const motion = sample(Math.max(0, now - start))
    car = motion.car
    failure = motion.failure
    const delta = distancePastLine(car, origin.target)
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
  hint.hidden = actions.hidden = true
  state = 'charging'
  draw()
}

canvas.onpointerdown = (event) => {
  if ((state !== 'ready' && state !== 'held') || event.button !== 0) return
  const { width, start, lane, scale } = layout()
  if (
    Math.abs(event.clientX - width / 2) > lane / 2 ||
    event.clientY < start - (origin.y + carLength + 60) * scale
  )
    return
  canvas.setPointerCapture(event.pointerId)
  drag = {
    id: event.pointerId,
    x: event.clientX + steer * scale * 1200,
    y: event.clientY - pull * scale,
  }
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
  hold()
}

function cancel() {
  if (state === 'charging') reset()
}
canvas.onpointercancel = (event) => {
  if (drag?.id === event.pointerId) cancel()
}
window.addEventListener('blur', cancel)

const keyboardRate = maxPull / 1200
window.addEventListener('keydown', (event) => {
  if (dialog.open) return
  if (event.code === 'Escape' && (state === 'held' || state === 'charging')) return reset()
  if (event.code === 'KeyL' && state === 'held') return lock()
  if (event.code === 'Enter' && !actions.hidden && !(event.target instanceof HTMLButtonElement))
    return fire()
  if (state === 'charging' && !drag && (event.code === 'ArrowLeft' || event.code === 'ArrowRight')) {
    event.preventDefault()
    steer = car.angle - origin.angle + (event.code === 'ArrowLeft' ? -0.02 : 0.02)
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
    hold()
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
lockButton.addEventListener('click', lock)
launchButton.addEventListener('click', fire)
retry.addEventListener('click', reset)
window.addEventListener('resize', () => {
  resize()
  draw()
})
if (isFinite(record)) best.textContent = millimeters(record)
resize()
carLoaded.then(draw)
