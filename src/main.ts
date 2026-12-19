import {
  distancePastLine,
  launch,
  maxPull,
  millimeters,
  newStart,
  windUp,
  carLength,
  maxWinds,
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
let record = Number(localStorage.getItem('multiBest')) || Infinity
let state: 'ready' | 'charging' | 'returning' | 'rolling' | 'result' = 'ready'
let origin = newStart()
let car: Pose = origin
let winds = 0
let stored = 0
let lift = 0
let out = false
let pull = 0
let steer = 0
let windStart = 0
let drag: { id: number; x: number; y: number } | undefined

function draw() {
  if (state === 'ready') arrow.style.translate = origin.x * layout().scale + 'px'
  render(car, origin, {
    aiming: state === 'charging',
    launched: state === 'rolling' || state === 'result',
    out,
    reducedMotion: reducedMotion.matches,
    lift,
  })
}

function reset() {
  if (state === 'result') {
    origin = newStart()
    winds = stored = 0
  }
  instruction.textContent = ['拉到底，松手锁住', '短拉发车，拉满再锁', '最后一拉，松手发车'][winds]
  wind.hidden = winds === 0
  wind.classList.remove('ready')
  windText.textContent = '已锁 ' + winds + ' 圈，约 ' + winds + ' 米'
  state = 'ready'
  car = origin
  pull = steer = lift = 0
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
    localStorage.setItem('multiBest', String(record))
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
  const canLock = winds < maxWinds - 1
  const next = canLock && pull === maxPull ? maxPull : Math.max(0, Math.min(maxPull, distance))
  if (canLock && next === maxPull && pull < maxPull) {
    audio.beep(520, 0.12)
    wind.hidden = false
    wind.classList.add('ready')
    windText.textContent = '松手锁住第 ' + (winds + 1) + ' 圈'
  }
  if (Math.floor(pull / 25) !== Math.floor(next / 25)) audio.beep(920)
  pull = next
  car = windUp(origin, pull, steer)
  draw()
}

function lock() {
  state = 'returning'
  stored += windSpring(pull)
  winds++
  const from = car
  origin = replaceCar(origin, car.angle)
  audio.beep(820, 0.14)
  windText.textContent = '已锁 ' + winds + ' 圈，约 ' + winds + ' 米'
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

function release() {
  drag = undefined
  if (pull < 9 && winds === 0) return reset()
  if (pull === maxPull && winds < maxWinds - 1) return lock()
  state = 'rolling'
  wind.hidden = true
  const sample = launch(car, pull, stored)
  const start = performance.now()
  audio.beep(340, 0.08)
  result.hidden = false
  retry.hidden = true
  function frame(now: number) {
    const motion = sample(Math.max(0, now - start))
    car = motion.car
    out = motion.out
    const delta = distancePastLine(car, origin.target)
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
  steer = (drag.x - event.clientX) / (scale * 1200)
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

const keyboardRate = maxPull / 1200
window.addEventListener('keydown', (event) => {
  if (dialog.open) return
  if (event.code === 'Escape') cancel()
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
