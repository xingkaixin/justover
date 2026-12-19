import coupe from './art/coupe.svg?raw'
import truck from './art/truck.svg?raw'
import racer from './art/racer.svg?raw'
import { models, surfaces, tuning, type Model, type Surface } from './tuning'

const art = { coupe, truck, racer }
const paints = { 朱红: 4, 金黄: 44, 翡翠: 154, 海蓝: 213, 紫罗兰: 268, 桃粉: 333 }
type Paint = keyof typeof paints
type Setup = { surface: Surface; shuffle: boolean; model: Model; paint: Paint; number: string }

const defaults: Setup = { surface: 'wood', shuffle: false, model: 'coupe', paint: '朱红', number: '7' }
const saved = localStorage.getItem('garage')
let setup: Setup = saved ? JSON.parse(saved) : defaults
let draft = { ...setup }
const dialog = document.querySelector<HTMLDialogElement>('#garage')!
const number = dialog.querySelector<HTMLInputElement>('#number')!
const shuffle = dialog.querySelector<HTMLInputElement>('#shuffle')!
const surfaceKeys = Object.keys(surfaces) as Surface[]
const modelKeys = Object.keys(models) as Model[]

function livery(model: Model, paint: Paint, number: string) {
  const svg = art[model]
    .replaceAll('var(--hue, 4)', String(paints[paint]))
    .replace('>7</text>', '>' + number + '</text>')
    .replace('font-size="50"', number.length === 2 ? 'font-size="39"' : 'font-size="50"')
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
}

function choice(group: string, label: string, onClick: () => void) {
  const button = document.createElement('button')
  button.type = 'button'
  button.setAttribute('aria-label', label)
  button.onclick = () => {
    onClick()
    preview()
  }
  dialog.querySelector(group)!.append(button)
  return button
}

const roads = surfaceKeys.map((key) => {
  const surface = surfaces[key]
  const button = choice('#surfaces', surface.name, () => {
    draft.surface = key
    shuffle.checked = false
  })
  button.innerHTML =
    '<span class="material ' + key + '"></span>' + surface.name + '<small>' + surface.feel + '</small>'
  return { key, button }
})

const cars = modelKeys.map((key) => {
  const model = models[key]
  const button = choice('#models', model.name, () => {
    draft.model = key
  })
  button.innerHTML = '<img alt="">' + model.name + '<small>' + model.feel + '</small>'
  return { key, button, img: button.querySelector('img')! }
})

const swatches = (Object.keys(paints) as Paint[]).map((key) => {
  const button = choice('#paints', key, () => {
    draft.paint = key
  })
  button.style.backgroundColor = 'hsl(' + paints[key] + ',88%,52%)'
  return { key, button }
})

function preview() {
  for (const { key, button } of roads) button.setAttribute('aria-pressed', String(draft.surface === key))
  for (const { key, button, img } of cars) {
    button.setAttribute('aria-pressed', String(draft.model === key))
    img.src = livery(key, draft.paint, number.value || '0')
  }
  for (const { key, button } of swatches)
    button.setAttribute('aria-pressed', String(draft.paint === key))
  const meters = tuning(draft.surface, draft.model).range.toFixed(1)
  dialog.querySelector('#range')!.textContent = '拉满一次约跑 ' + meters + ' 米'
}

number.oninput = () => {
  number.value = number.value.replace(/[^0-9]/g, '').slice(0, 2)
  preview()
}
number.onfocus = () => number.select()

export function initGarage(onChange: () => void) {
  document.querySelector<HTMLButtonElement>('#customize')!.onclick = () => {
    draft = { ...setup }
    number.value = setup.number
    shuffle.checked = setup.shuffle
    preview()
    dialog.showModal()
  }
  dialog.querySelector('form')!.onsubmit = (event) => {
    event.preventDefault()
    setup = { ...draft, number: number.value, shuffle: shuffle.checked }
    localStorage.setItem('garage', JSON.stringify(setup))
    dialog.close()
    onChange()
  }
  dialog.querySelector<HTMLButtonElement>('#closeGarage')!.onclick = () => dialog.close()
}

export function nextSetup(randomize: boolean) {
  const { model, paint, number, shuffle } = setup
  if (randomize && shuffle) {
    const others = surfaceKeys.filter((key) => key !== setup.surface)
    setup.surface = others[Math.floor(Math.random() * others.length)]
  }
  const surface = setup.surface
  return {
    surface,
    sprite: livery(model, paint, number),
    tune: tuning(surface, model),
    recordKey:
      surface === 'wood' && model === 'coupe' ? 'edgeBest' : 'edgeBest-' + surface + '-' + model,
  }
}
