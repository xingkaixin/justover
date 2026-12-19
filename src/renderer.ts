import { distancePastLine, carLength, laneWidth, target, type Pose } from './game'

const canvas = document.querySelector('canvas')!
const desk = document.querySelector<HTMLElement>('#desk')!
const ctx = canvas.getContext('2d')!
const car = new Image()
car.src = '/car.svg'
export const carLoaded = car.decode()

export function layout() {
  const { clientWidth: width, clientHeight: height } = canvas
  const scale = Math.min((height * 0.435) / target, (width * 0.64) / laneWidth)
  const start = height * 0.695
  return { width, height, scale, start, goal: start - target * scale, lane: laneWidth * scale }
}

export function resize() {
  const { width, height } = layout()
  const ratio = Math.min(window.devicePixelRatio, 3)
  canvas.width = width * ratio
  canvas.height = height * ratio
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
}

function finishLine(lane: number, height: number, opacity: number) {
  const font = Math.max(14, Math.min(22, height * 0.022))
  const length = lane * 0.57
  ctx.save()
  ctx.fillStyle = '#d62d1f'
  ctx.fillRect(-length, -1, 2 * length, 2)
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.arc(side * length, 0, 3.5, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = opacity
  ctx.font = '800 ' + font + 'px system-ui, sans-serif'
  ctx.fillStyle = '#a1281b'
  ctx.textAlign = 'center'
  ctx.fillText('目标线', 0, -font * 0.7)
  ctx.restore()
}

export function render(pose: Pose, origin: Pose, aiming: boolean, out: boolean, reducedMotion: boolean) {
  const { width, height, scale, goal, lane } = layout()
  const progress = Math.max(0, Math.min(1, (pose.y - origin.y) / (target - origin.y)))
  const factor = reducedMotion ? 1 : 1 + 0.26 * progress
  const shift = (height * 0.55 - goal) * progress
  desk.style.transformOrigin = '50% ' + goal + 'px'
  desk.style.transform = 'translateY(' + shift + 'px) scale(' + factor + ')'
  ctx.clearRect(0, 0, width, height)
  ctx.save()
  ctx.translate(width / 2, goal + shift)
  ctx.scale(factor, factor)
  const wash = ctx.createLinearGradient(0, -height * 0.4, 0, height * 0.7)
  wash.addColorStop(0, '#fffefa00')
  wash.addColorStop(0.4, '#fffefa25')
  wash.addColorStop(1, '#fffefa00')
  ctx.fillStyle = wash
  const top = -height * 0.4 * progress
  ctx.fillRect(-lane / 2, top, lane, height * 0.7 - top)
  const dash = Math.min(23, height * 0.023)
  for (const side of [-1, 1]) {
    const x = (lane / 2) * side
    ctx.fillStyle = out && side === Math.sign(pose.x) ? '#d62d1f' : '#fffbed'
    for (let i = -10; i < 30; i++) {
      const y = dash * 1.85 * i
      ctx.globalAlpha =
        0.85 * Math.max(0, Math.min(1, (0.71 * height - y) / (0.22 * height), 1 + y / (height * 0.38)))
      if (y < 0) ctx.globalAlpha *= progress
      ctx.fillRect(x - 1.6, y, 3.2, dash)
    }
  }

  const opacity = Math.max(0, 1 - progress * 3)
  const startY = -distancePastLine(origin) * scale
  ctx.globalAlpha = 0.85 * opacity
  ctx.fillStyle = '#fffbed'
  ctx.fillRect(-lane / 2, startY - 1, lane, 2)
  ctx.font = 'bold ' + Math.max(12, Math.min(17, height * 0.018)) + 'px system-ui, sans-serif'
  ctx.fillStyle = '#865325'
  ctx.textAlign = 'right'
  if (width > 600) ctx.fillText('起点', -lane / 2 - 11, startY + 5)
  ctx.globalAlpha = 1
  finishLine(lane, height, opacity)

  const carHeight = carLength * scale
  const carWidth = (carHeight * 18) / 31
  ctx.translate(pose.x * scale, (target - pose.y) * scale)
  ctx.rotate(pose.angle)
  if (aiming) {
    ctx.strokeStyle = '#22334cbc'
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
  ctx.shadowOffsetY = carHeight * 0.045 * factor * devicePixelRatio
  ctx.shadowOffsetX = carHeight * 0.016 * factor * devicePixelRatio
  ctx.shadowBlur = carHeight * 0.055 * factor * devicePixelRatio
  ctx.drawImage(car, -carWidth / 2, -carHeight, carWidth, carHeight)
  ctx.restore()
}
