export const surfaces = {
  wood: { name: '木桌', feel: '阻力适中', resistance: 1, drift: 1 },
  ice: { name: '冰面', feel: '滑行更久', resistance: 0.66, drift: 2.4 },
  felt: { name: '毛毡', feel: '减速更快', resistance: 1.65, drift: 0.7 },
}

export const models = {
  coupe: { name: '跑车', feel: '均衡', power: 1, sensitivity: 1, spool: 1, coast: 1, drift: 1 },
  truck: {
    name: '越野车',
    feel: '抓地稳',
    power: 0.92,
    sensitivity: 0.4,
    spool: 1.28,
    coast: 0.91,
    drift: 0.48,
  },
  racer: {
    name: '方程式',
    feel: '起步快',
    power: 1.16,
    sensitivity: 1.2,
    spool: 0.68,
    coast: 0.9,
    drift: 1.3,
  },
}

export type Surface = keyof typeof surfaces
export type Model = keyof typeof models

export type Tuning = ReturnType<typeof tuning>

export function tuning(surface: Surface, model: Model) {
  const road = surfaces[surface]
  const car = models[model]
  const drag = 1 + (road.resistance - 1) * car.sensitivity
  return {
    range: car.power / drag,
    spool: car.spool,
    coast: car.coast / drag,
    drift: car.drift * road.drift,
  }
}
