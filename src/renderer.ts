import { target } from './game'

const canvas = document.querySelector('canvas')!
const desk = document.querySelector<HTMLElement>('#desk')!
const ctx = canvas.getContext('2d')!
const car = new Image()
car.src = '/car.svg'

export function layout() {
  const { clientWidth: width, clientHeight: height } = canvas
  const carHeight = Math.min(height * 0.185, width * 0.31, 195)
  const goal = height * 0.265
  const start = height * 0.56
  const scale = (start - goal) / target
  const lane = Math.min(width * 0.58, height * 0.47, 550)
  return { width, height, carHeight, goal, start, scale, lane }
}

export function resize() {
  const { width, height } = layout()
  const ratio = Math.min(window.devicePixelRatio, 3)
  canvas.width = width * ratio
  canvas.height = height * ratio
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
}

function finishLine(width: number, height: number, labelOpacity: number) {
  const size = Math.max(6, Math.min(height * 0.013, width / 31))
  const length = Math.round((width * 0.59) / size) * size
  const fontSize = Math.min(22, Math.max(14, height * 0.022))
  ctx.save()
  ctx.fillStyle = '#d92d20'
  ctx.shadowColor = '#79320866'
  ctx.shadowBlur = 3
  ctx.shadowOffsetY = 2
  ctx.fillRect(-length, -2 * size - 4, length * 2, 2 * size + 4)
  ctx.shadowColor = 'transparent'
  ctx.fillStyle = '#fff9eb'
  for (let x = -length + size; x < length - size * 1.1; x += size) {
    const row = Math.round(x / size) % 2 ? 1 : 0
    ctx.fillRect(x, -2 - (1 + row) * size, size + 0.3, size + 0.3)
  }
  ctx.globalAlpha = labelOpacity
  ctx.font = '800 ' + fontSize + 'px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillStyle = '#9e291c'
  ctx.fillText('目标线', 0, -2 * size - fontSize * 0.9)
  ctx.restore()
}

export function render(position: number, finished: boolean, reducedMotion: boolean) {
  const { width, height, carHeight, lane, start, scale, goal } = layout()
  const y = start - position * scale
  const progress = Math.max(0, Math.min(1, position / target))
  const zoom = reducedMotion ? 0 : progress ** 2 * (3 - 2 * progress)
  const factor = 1 + 0.44 * zoom
  const shift = zoom * height * 0.11
  desk.style.transformOrigin = '50% ' + goal + 'px'
  desk.style.transform = 'translateY(' + shift + 'px) scale(' + factor + ')'
  ctx.clearRect(0, 0, width, height)
  ctx.save()
  ctx.translate(width / 2, goal + shift)
  ctx.scale(factor, factor)
  const span = start - goal
  const wash = ctx.createLinearGradient(0, 0, 0, 0.66 * height)
  wash.addColorStop(0, '#fffefa25')
  wash.addColorStop(0.55, '#fffefa18')
  wash.addColorStop(1, '#fffefa00')
  ctx.fillStyle = wash
  ctx.fillRect(-lane / 2, 0, lane, 0.66 * height)
  const dash = Math.min(23, height * 0.023)
  for (const side of [-1, 1]) {
    const x = (lane / 2) * side
    ctx.fillStyle = '#fffbed'
    for (let i = 0; i < 0.66 * height; i += dash * 1.85) {
      ctx.globalAlpha = 0.85 * Math.min(1, (0.66 * height - i) / (0.29 * height))
      ctx.fillRect(x - 1.6, i, 3.2, dash)
    }
  }
  const labelOpacity = finished ? 0 : Math.max(0, 1 - progress * 2)
  ctx.globalAlpha = 0.85 * labelOpacity
  ctx.fillRect(-lane / 2, span - 1, lane, 2)
  ctx.font = 'bold ' + Math.max(12, Math.min(17, height * 0.018)) + 'px system-ui, sans-serif'
  ctx.fillStyle = '#865325'
  ctx.textAlign = 'right'
  if (width > 600) ctx.fillText('起点', -lane / 2 - 11, span + 5)
  ctx.globalAlpha = 1
  finishLine(lane, height, labelOpacity)
  const carWidth = (carHeight * 18) / 31
  ctx.shadowColor = '#48210ac4'
  ctx.shadowOffsetY = carHeight * 0.045 * factor * devicePixelRatio
  ctx.shadowOffsetX = carHeight * 0.016 * factor * devicePixelRatio
  ctx.shadowBlur = carHeight * 0.055 * factor * devicePixelRatio
  ctx.drawImage(car, -carWidth / 2, y - goal, carWidth, carHeight)
  ctx.restore()
}

export const carLoaded = car.decode()
