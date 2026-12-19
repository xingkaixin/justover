import {
  edgeDistance,
  type Failure,
  distancePastLine,
  carLength,
  laneWidth,
  type Start,
  type Pose,
} from './game'
import type { Surface } from './tuning'

const canvas = document.querySelector('canvas')!
const desk = document.querySelector<HTMLElement>('#desk')!
const ctx = canvas.getContext('2d')!
const car = new Image()
let surface: Surface = 'wood'

export function setScene(next: Surface, sprite: string, draw: () => void) {
  surface = next
  document.body.dataset.surface = surface
  if (car.src !== sprite) {
    car.onload = draw
    car.src = sprite
  } else draw()
}

export function layout() {
  const { clientWidth: width, clientHeight: height } = canvas
  const scale = Math.min(height * 0.000435, (width * 0.64) / laneWidth)
  const start = height * 0.695
  return { width, height, scale, start, lane: laneWidth * scale }
}

export function resize() {
  const { width, height } = layout()
  const ratio = Math.min(window.devicePixelRatio, 3)
  canvas.width = width * ratio
  canvas.height = height * ratio
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
}

function finishLine(lane: number) {
  const length = lane * 0.57
  ctx.save()
  ctx.fillStyle = surface === 'felt' ? '#ff705b' : '#d62d1f'
  ctx.fillRect(-length, -1, 2 * length, 2)
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.arc(side * length, 0, 3.5, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

function tableEdge(y: number, width: number, lane: number) {
  if (y <= 0) return
  ctx.save()
  const floor = ctx.createLinearGradient(0, y - 160, 0, y)
  floor.addColorStop(0, '#384759')
  floor.addColorStop(1, '#172134')
  ctx.fillStyle = floor
  ctx.fillRect(0, 0, width, y)
  ctx.fillStyle = '#9b5a2f'
  ctx.fillRect(0, y, width, 3)
  ctx.fillStyle = '#ffe4af'
  ctx.fillRect(0, y + 3, width, 2)
  const stripe = Math.max(6, lane * 0.025)
  ctx.translate((width - lane) / 2, y)
  ctx.beginPath()
  ctx.rect(0, 0, lane, stripe)
  ctx.clip()
  ctx.fillStyle = '#ffbe34'
  ctx.fillRect(0, 0, lane, stripe)
  ctx.fillStyle = '#263246'
  ctx.transform(1, 0, -0.7, 1, 0, 0)
  for (let x = 0; x < lane + stripe; x += stripe * 2) ctx.fillRect(x, 0, stripe, stripe)
  ctx.restore()
}

type Scene = {
  aiming: boolean
  launched: boolean
  failure: Failure
  fall: number
  reducedMotion: boolean
  lift: number
}

export function render(
  pose: Pose,
  origin: Start,
  { aiming, launched, failure, fall, reducedMotion, lift }: Scene,
) {
  const { width, height, scale, start: baseline, lane } = layout()
  const start = baseline - origin.y * scale
  const travel = Math.max(0, pose.y - origin.y)
  const progress = Math.min(1, travel / (origin.target - origin.y))
  const factor = reducedMotion ? 1 : 1 + 0.22 * progress
  const past = Math.max(0, pose.y - origin.target)
  const tail = start - height * 0.14 * progress - Math.min(height * 0.16, past * scale * factor)
  const scroll = tail - start + travel * scale * factor
  const ground = start + scroll
  const goal = (origin.y - origin.target) * scale
  desk.style.setProperty('--finish-edge', start + goal - edgeDistance * scale + 'px')
  desk.style.transformOrigin = '50% ' + start + 'px'
  desk.style.transform = 'translateY(' + scroll + 'px) scale(' + factor + ')'
  ctx.clearRect(0, 0, width, height)

  ctx.save()
  ctx.translate(width / 2, ground)
  ctx.scale(factor, factor)
  const wash = ctx.createLinearGradient(0, -ground / factor, 0, (height - ground) / factor)
  wash.addColorStop(0.08, '#fffefa00')
  wash.addColorStop(0.35, '#fffefa25')
  wash.addColorStop(1, '#fffefa00')
  ctx.fillStyle = wash
  ctx.fillRect(-lane / 2, -ground / factor, lane, height / factor)
  const dash = Math.min(23, height * 0.023)
  const step = 1.85 * dash
  const marking = surface === 'ice' ? '#4a80a3' : '#fffbed'
  for (const side of [-1, 1]) {
    const x = (lane / 2) * side
    ctx.fillStyle = failure === 'side' && side === Math.sign(pose.x) ? '#d62d1f' : marking
    for (
      let y = -Math.ceil(ground / (factor * step)) * step;
      y < (height - ground) / factor;
      y += step
    ) {
      const v = (ground + y * factor) / height
      ctx.globalAlpha = 0.85 * Math.max(0, Math.min(1, (v - 0.12) * 5, (1 - v) * 5))
      ctx.fillRect(x - 1.6, y, 3.2, dash)
    }
  }

  const opacity = launched ? 0 : 1
  const startY = goal - distancePastLine(origin, origin.target) * scale
  ctx.globalAlpha = 0.85 * opacity
  ctx.fillStyle = marking
  ctx.fillRect(-lane / 2, startY - 1, lane, 2)
  ctx.font = 'bold ' + Math.max(12, Math.min(17, height * 0.018)) + 'px system-ui, sans-serif'
  ctx.fillStyle = surface === 'felt' ? '#fffbe9' : surface === 'ice' ? '#2d5176' : '#865325'
  ctx.textAlign = 'right'
  if (width > 600) ctx.fillText('起点', -lane / 2 - 11, startY + 5)
  ctx.globalAlpha = launched
    ? Math.min(1, Math.max(0, ((ground + goal * factor) / height) * 10 - 1.5))
    : 0
  ctx.translate(0, goal)
  finishLine(lane)
  ctx.restore()

  const edgeY = ground + (goal - edgeDistance * scale) * factor
  tableEdge(edgeY, width, lane * factor)

  if (opacity > 0) {
    ctx.save()
    ctx.globalAlpha = opacity
    const font = Math.max(16, Math.min(24, height * 0.026))
    ctx.font = '800 ' + font + 'px system-ui, sans-serif'
    ctx.fillStyle = surface === 'felt' ? '#ffeb94' : surface === 'ice' ? '#123e69' : '#a1281b'
    ctx.textAlign = 'center'
    ctx.fillText(
      '↑  目标线  ' + (-distancePastLine(origin, origin.target) / 1000).toFixed(2) + ' m',
      width / 2,
      height * 0.265,
    )
    ctx.restore()
  }

  ctx.save()
  ctx.translate(width / 2, ground)
  ctx.scale(factor, factor)
  const carHeight = carLength * scale
  const carWidth = (carHeight * 18) / 31
  ctx.translate(pose.x * scale, (origin.y - pose.y) * scale)
  ctx.scale(1 + lift * 0.09, 1 + lift * 0.09)
  ctx.rotate(pose.angle)
  if (fall > 0) {
    ctx.translate(0, -carHeight * (0.95 * fall + 0.35 * fall ** 2))
    ctx.scale(1 - 0.4 * fall, Math.cos((fall * Math.PI) / 2))
    ctx.globalAlpha = 1 - fall ** 3
  }
  if (aiming) {
    ctx.strokeStyle = surface === 'felt' ? '#fffbe9' : '#22334cbc'
    ctx.lineWidth = 3
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    const tip = -carHeight * 1.38
    ctx.beginPath()
    ctx.moveTo(0, -carHeight * 1.07)
    ctx.lineTo(0, tip)
    ctx.moveTo(-7, tip + 8)
    ctx.lineTo(0, tip)
    ctx.lineTo(7, tip + 8)
    ctx.stroke()
  }
  ctx.shadowColor = '#48210ac4'
  ctx.shadowOffsetY = carHeight * (0.045 + lift * 0.1) * factor * devicePixelRatio
  ctx.shadowOffsetX = carHeight * 0.016 * factor * devicePixelRatio
  ctx.shadowBlur = carHeight * 0.055 * factor * devicePixelRatio
  if (car.naturalWidth) ctx.drawImage(car, -carWidth / 2, -carHeight, carWidth, carHeight)
  ctx.restore()
}
