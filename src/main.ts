import { launch, maxPull, millimeters, target } from './game'
import { carLoaded, layout, render, resize } from './renderer'
import * as audio from './audio'

const canvas = document.querySelector('canvas')!
const hint = document.querySelector<HTMLElement>('.hint')!
const result = document.querySelector<HTMLElement>('#result')!
const score = document.querySelector('#score')!
const best = document.querySelector('#best')!
const dialog = document.querySelector('dialog')!
const sound = document.querySelector('#sound')!
const retry = document.querySelector('#retry')!
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
let record = Number(localStorage.getItem('best')) || Infinity
let state: 'ready' | 'charging' | 'rolling' | 'result' = 'ready'
let position = 0
let windStart = 0
let drag: { id: number; y: number } | undefined

function draw() {
  render(position, state === 'result', reducedMotion.matches)
}

function reset() {
  state = 'ready'
  position = 0
  drag = undefined
  hint.hidden = false
  result.hidden = true
  draw()
}

function finish() {
  state = 'result'
  const delta = position - target
  const crossed = delta > 0
  const improved = crossed && delta < record
  if (improved) {
    record = delta
    localStorage.setItem('best', String(record))
    best.textContent = millimeters(record)
  }
  if (delta === 0) {
    score.textContent = '压线，未越过'
  } else {
    const value = document.createElement('b')
    value.textContent = millimeters(delta)
    score.replaceChildren(crossed ? '已越线 ' : '还差 ', value, ' mm')
  }
  if (improved && !reducedMotion.matches) {
    best.parentElement!.animate({ transform: ['scale(1)', 'scale(1.12)', 'scale(1)'] }, 420)
  }
  result.hidden = false
  audio.beep(crossed ? 660 : 294, 0.22)
  audio.beep(crossed ? 988 : 220, 0.35, 0.105)
}

function charge(distance: number) {
  const pull = Math.max(0, Math.min(maxPull, distance))
  if (Math.floor(-position / 36) !== Math.floor(pull / 36)) audio.beep(920)
  position = -pull
  draw()
}

function release() {
  drag = undefined
  if (position > -12) return reset()
  state = 'rolling'
  const sample = launch(-position)
  const start = performance.now()
  audio.beep(340, 0.08)
  function frame(now: number) {
    const motion = sample(Math.max(0, now - start))
    position = motion.position
    audio.roll(motion.speed)
    if (motion.done) finish()
    else requestAnimationFrame(frame)
    draw()
  }
  requestAnimationFrame(frame)
}

function begin() {
  audio.unlock()
  hint.hidden = true
  state = 'charging'
}

canvas.onpointerdown = (event) => {
  if (state !== 'ready' || event.button !== 0) return
  const { width, start, lane, carHeight } = layout()
  if (Math.abs(event.clientX - width / 2) > lane / 2 || event.clientY < start - carHeight / 2) return
  canvas.setPointerCapture(event.pointerId)
  drag = { id: event.pointerId, y: event.clientY }
  begin()
}
canvas.onpointermove = (event) => {
  if (drag?.id === event.pointerId) charge((event.clientY - drag.y) / layout().scale)
}
canvas.onpointerup = (event) => {
  if (drag?.id !== event.pointerId) return
  charge((event.clientY - drag.y) / layout().scale)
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
    if (-position < maxPull) requestAnimationFrame(wind)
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
