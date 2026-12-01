/**
 * The room's colors. The room is always night, so these are fixed values, not light-dark()
 * pairs. Purples come from the site's accent; LED and cable hues are the intro's highlight
 * hues (teal, orange, emerald), so the room and the words share one palette.
 */
export const palette = {
  night: '#07050d',
  fog: '#120b22',
  ink: '#05030a',
  floor: '#1b1530',
  floorLine: '#2c2348',
  vent: '#3a2a6c',
  rack: '#1e1932',
  rackEdge: '#2d2650',
  bezel: '#151126',
  bezelFrame: '#100b1e',
  keycap: '#2a2248',
  server: ['#28223f', '#231d38', '#2e2748', '#1f1a33'],
  tray: '#2a2340',
  core: '#251d44',
  coreTrim: '#3b2f6b',
  glass: '#8b5cf6',
  violet: '#8b5cf6',
  lavender: '#c4b5fd',
  lilac: '#ede9fe',
  teal: '#5eead4',
  emerald: '#34d399',
  orange: '#fdba74',
  screen: '#0d0818',
  screenInk: '#ddd6fe',
  screenDim: '#8f7fd0',
  sky: '#7c6bd6',
  ground: '#120c1e',
} as const

/** Status LEDs: mostly violet and lavender, so the room reads purple; some teal and emerald, the rare amber. */
export const ledColors = [
  palette.violet,
  palette.violet,
  palette.violet,
  palette.lavender,
  palette.lavender,
  palette.teal,
  palette.emerald,
  palette.violet,
  palette.lavender,
  palette.teal,
  palette.violet,
  palette.lavender,
  palette.orange,
] as const

/** Cables in the overhead trays. */
export const cableColors = [palette.violet, palette.teal, palette.orange, palette.lavender, palette.emerald] as const

/** Cables that drop into racks and the core: the room's own purples, with a little teal. */
export const trayCableColors = [palette.violet, palette.lavender, palette.violet, palette.teal] as const
