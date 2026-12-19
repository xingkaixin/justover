let audio: AudioContext | undefined
let wheel: OscillatorNode | undefined
let level: GainNode | undefined
export let enabled = localStorage.getItem('sound') !== 'off'

export function unlock() {
  if (!enabled || !window.AudioContext) return
  audio ??= new AudioContext()
  if (audio.state === 'suspended') void audio.resume()
}

export function toggle() {
  enabled = !enabled
  localStorage.setItem('sound', enabled ? 'on' : 'off')
  if (!enabled) roll(0)
  else unlock()
}

export function beep(hz: number, duration = 0.035, delay = 0) {
  if (!audio || !enabled) return
  const osc = audio.createOscillator()
  const gain = audio.createGain()
  const start = audio.currentTime + delay
  osc.type = 'triangle'
  osc.frequency.value = hz
  gain.gain.setValueAtTime(0.13, start)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
  osc.connect(gain).connect(audio.destination)
  osc.start(start)
  osc.stop(start + duration)
}

export function roll(speed: number) {
  if (!audio) return
  if (!enabled || !speed) {
    wheel?.stop()
    wheel = undefined
    return
  }
  if (!wheel) {
    wheel = audio.createOscillator()
    wheel.type = 'sawtooth'
    level = audio.createGain()
    level.gain.value = 0
    wheel.connect(level).connect(audio.destination)
    wheel.start()
  }
  wheel.frequency.setTargetAtTime(32 + speed * 110, audio.currentTime, 0.025)
  level!.gain.setTargetAtTime(0.026 * speed, audio.currentTime, 0.025)
}
