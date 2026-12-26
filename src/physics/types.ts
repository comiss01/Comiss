export type CompositionId = 'magnesium' | 'iron' | 'sodium' | 'calcium' | 'silicate';

export interface CompositionSpec {
  id: CompositionId;
  name: string;
  symbol: string;
  description: string;
  /** Primary ionized plasma emission RGB [r, g, b] */
  headRgb: [number, number, number];
  /** Secondary trailing train / afterglow RGB */
  trailRgb: [number, number, number];
  /** Warm ember spark RGB for ablation droplets */
  sparkRgb: [number, number, number];
  /** Swatch CSS hex */
  swatch: string;
  /** Relative tensile strength (affects fragmentation ram pressure threshold) */
  strength: number;
  /** Relative ablation efficiency */
  ablationRate: number;
  /** Relative ionization train persistence */
  trainPersistence: number;
  /** Dominant spectral emission line label */
  emissionLine: string;
}

export const COMPOSITIONS: Record<CompositionId, CompositionSpec> = {
  magnesium: {
    id: 'magnesium',
    name: 'Magnesium',
    symbol: 'Mg',
    description: 'Blue-green ionized plasma coma with long silver-cyan train',
    headRgb: [148, 250, 232],
    trailRgb: [108, 224, 212],
    sparkRgb: [220, 255, 248],
    swatch: '#7af0dc',
    strength: 0.9,
    ablationRate: 1.05,
    trainPersistence: 1.35,
    emissionLine: '518 nm Mg I',
  },
  silicate: {
    id: 'silicate',
    name: 'Stony',
    symbol: 'SiO₂',
    description: 'Balanced white-hot bolide with crisp golden tail',
    headRgb: [232, 242, 255],
    trailRgb: [188, 210, 248],
    sparkRgb: [255, 206, 138],
    swatch: '#dce8ff',
    strength: 0.72,
    ablationRate: 1.0,
    trainPersistence: 1.0,
    emissionLine: 'Continuum',
  },
  iron: {
    id: 'iron',
    name: 'Iron-Nickel',
    symbol: 'Fe',
    description: 'Dense amber-gold fireball shedding glowing molten sparks',
    headRgb: [255, 194, 112],
    trailRgb: [244, 146, 78],
    sparkRgb: [255, 162, 68],
    swatch: '#ffb85c',
    strength: 1.45,
    ablationRate: 0.85,
    trainPersistence: 0.88,
    emissionLine: '372 nm Fe I',
  },
  sodium: {
    id: 'sodium',
    name: 'Sodium',
    symbol: 'Na',
    description: 'Warm yellow-orange luminous streak with soft amber wake',
    headRgb: [255, 222, 118],
    trailRgb: [255, 178, 86],
    sparkRgb: [255, 198, 92],
    swatch: '#ffd45e',
    strength: 0.65,
    ablationRate: 1.18,
    trainPersistence: 1.2,
    emissionLine: '589 nm Na D',
  },
  calcium: {
    id: 'calcium',
    name: 'Calcium',
    symbol: 'Ca⁺',
    description: 'Pale violet-white shockwave burst with crisp violet fringe',
    headRgb: [212, 186, 255],
    trailRgb: [164, 142, 246],
    sparkRgb: [236, 214, 255],
    swatch: '#c8a8ff',
    strength: 0.82,
    ablationRate: 1.08,
    trainPersistence: 1.12,
    emissionLine: '393 nm Ca II',
  },
};

export const COMPOSITION_ORDER: CompositionId[] = [
  'magnesium',
  'silicate',
  'iron',
  'sodium',
  'calcium',
];

export type ShowerPresetId = 'calm' | 'perseids' | 'leonids' | 'geminids';

export interface ShowerPreset {
  id: ShowerPresetId;
  label: string;
  /** Nominal zenithal hourly rate mapped to gentle visual frequency (meteors/min) */
  meteorsPerMin: number;
  /** Typical entry speed in km/s */
  typicalSpeedKms: number;
  /** Radiant angle in degrees (direction meteors travel toward, screen coords) */
  radiantAngleDeg: number;
  /** Angular spread around radiant (degrees) */
  angleSpreadDeg: number;
  /** Weighted composition pool */
  compositions: CompositionId[];
  /** Nominal mass range [minGrams, maxGrams] */
  massRange: [number, number];
  /** Ambient description */
  note: string;
}

export const SHOWER_PRESETS: Record<ShowerPresetId, ShowerPreset> = {
  calm: {
    id: 'calm',
    label: 'Calm',
    meteorsPerMin: 10,
    typicalSpeedKms: 36,
    radiantAngleDeg: 146,
    angleSpreadDeg: 28,
    compositions: ['silicate', 'magnesium', 'iron'],
    massRange: [0.6, 18],
    note: 'Sporadic night sky',
  },
  perseids: {
    id: 'perseids',
    label: 'Perseids',
    meteorsPerMin: 42,
    typicalSpeedKms: 59,
    radiantAngleDeg: 142,
    angleSpreadDeg: 12,
    compositions: ['magnesium', 'magnesium', 'silicate', 'calcium'],
    massRange: [0.4, 24],
    note: 'Fast blue-green trains · 59 km/s',
  },
  leonids: {
    id: 'leonids',
    label: 'Leonids',
    meteorsPerMin: 56,
    typicalSpeedKms: 71,
    radiantAngleDeg: 152,
    angleSpreadDeg: 8,
    compositions: ['magnesium', 'calcium', 'silicate', 'sodium'],
    massRange: [0.25, 16],
    note: 'Ultra-fast persistent streaks · 71 km/s',
  },
  geminids: {
    id: 'geminids',
    label: 'Geminids',
    meteorsPerMin: 48,
    typicalSpeedKms: 35,
    radiantAngleDeg: 128,
    angleSpreadDeg: 10,
    compositions: ['iron', 'sodium', 'iron', 'silicate'],
    massRange: [1.5, 48],
    note: 'Rich golden fireballs · 35 km/s',
  },
};

export const SHOWER_ORDER: ShowerPresetId[] = ['calm', 'perseids', 'leonids', 'geminids'];

export interface SimulationConfig {
  composition: CompositionId;
  /** Mass in grams (0.1 to 500) */
  massGrams: number;
  /** Atmospheric entry speed in km/s (12 to 72) */
  entrySpeedKms: number;
  /** Gravity multiplier (0.2 to 2.0) */
  gravityScale: number;
  /** Atmospheric density / drag multiplier (0.2 to 2.5) */
  dragScale: number;
  /** Upper-atmosphere wind shear strength (0 to 1) */
  windStrength: number;
  /** Glow bloom intensity multiplier (0.5 to 1.5) */
  glowIntensity: number;
  /** Auto shower spawn rate (meteors per minute, 0 to 120) */
  showerRate: number;
  /** Render lingering ionization smoke trains */
  persistentTrails: boolean;
  /** Allow high ram-pressure fragmentation & airbursts */
  fragmentation: boolean;
  /** Render enemy fighter jets patrolling the upper sky */
  showFighters: boolean;
  /** Render the user's playable fighter jet */
  showPlayerFighter: boolean;
  /** Render delicate trajectory vectors & altitude cues */
  showVectors: boolean;
  /** Enable procedural Web Audio sound synthesis */
  soundEnabled: boolean;
  /** Pause simulation loop */
  paused: boolean;
}

export const DEFAULT_CONFIG: SimulationConfig = {
  composition: 'magnesium',
  massGrams: 12,
  entrySpeedKms: 52,
  gravityScale: 1.0,
  dragScale: 1.0,
  windStrength: 0.45,
  glowIntensity: 1.08,
  showerRate: 24,
  persistentTrails: true,
  fragmentation: true,
  showFighters: true,
  showPlayerFighter: true,
  showVectors: false,
  soundEnabled: false,
  paused: false,
};

export interface LiveTelemetry {
  activeMeteors: number;
  activeParticles: number;
  totalLaunched: number;
  fightersActive: number;
  fightersDestroyed: number;
  playerHp: number;
  playerMaxHp: number;
  lightningReady: number;
  level: number;
  stageIndex: number;
  levelName: string;
  levelKills: number;
  levelTarget: number;
  credits: number;
  bestLevel: number;
  /** Currently tracked brightest bolide (or most recent) */
  speedKms: number;
  altitudeKm: number;
  massGrams: number;
  magnitude: number;
  compositionName: string;
  compositionSymbol: string;
  isFragmented: boolean;
  hasActiveOrRecent: boolean;
  eventLabel: string | null;
}

export interface PlayerInputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  fire: boolean;
  boost: boolean;
}

export type UpgradeKey =
  | 'cannons'
  | 'fireRate'
  | 'damage'
  | 'lightning'
  | 'engines'
  | 'hull'
  | 'regen';

export interface UpgradeLevels {
  cannons: number;
  fireRate: number;
  damage: number;
  lightning: number;
  engines: number;
  hull: number;
  regen: number;
}

export const DEFAULT_UPGRADES: UpgradeLevels = {
  cannons: 1,
  fireRate: 1,
  damage: 1,
  lightning: 1,
  engines: 1,
  hull: 1,
  regen: 1,
};

export interface UpgradeSpec {
  key: UpgradeKey;
  category: 'weapon' | 'fighter';
  label: string;
  description: string;
  maxLevel: number;
  baseCost: number;
  costStep: number;
  costMult: number;
  statLabel: (level: number) => string;
}

export const UPGRADE_SPECS: UpgradeSpec[] = [
  {
    key: 'cannons',
    category: 'weapon',
    label: 'Plasma Cannons',
    description: 'More barrels and wider spread volleys',
    maxLevel: 5,
    baseCost: 75,
    costStep: 55,
    costMult: 1.55,
    statLabel: (lv) => {
      if (lv === 1) return 'Twin alt';
      if (lv === 2) return 'Fast twin';
      if (lv === 3) return 'Dual volley';
      if (lv === 4) return 'Triple spread';
      return 'Quad array';
    },
  },
  {
    key: 'fireRate',
    category: 'weapon',
    label: 'Fire Rate',
    description: 'Faster cycling between cannon shots',
    maxLevel: 5,
    baseCost: 55,
    costStep: 40,
    costMult: 1.45,
    statLabel: (lv) => {
      const rps = [7.1, 8.6, 10.4, 12.5, 15.0][Math.min(4, Math.max(0, lv - 1))];
      return `${rps.toFixed(1)}/s`;
    },
  },
  {
    key: 'damage',
    category: 'weapon',
    label: 'Bolt Output',
    description: 'Higher armor penetration per bolt',
    maxLevel: 5,
    baseCost: 65,
    costStep: 48,
    costMult: 1.5,
    statLabel: (lv) => {
      const dmg = [1.0, 1.6, 2.3, 3.2, 4.4][Math.min(4, Math.max(0, lv - 1))];
      return `${dmg.toFixed(1)} dmg`;
    },
  },
  {
    key: 'lightning',
    category: 'weapon',
    label: 'Lightning Strike',
    description: 'Chain lightning bolt (L key); 2× vs shields',
    maxLevel: 5,
    baseCost: 70,
    costStep: 50,
    costMult: 1.5,
    statLabel: (lv) => {
      const labels = ['1 target', '2 chain', '3 chain', '4 chain', '5 storm'];
      return labels[Math.min(4, Math.max(0, lv - 1))];
    },
  },
  {
    key: 'engines',
    category: 'fighter',
    label: 'Thruster Engines',
    description: 'Higher agility, speed, and boost thrust',
    maxLevel: 5,
    baseCost: 50,
    costStep: 36,
    costMult: 1.45,
    statLabel: (lv) => `+${(lv - 1) * 18}%`,
  },
  {
    key: 'hull',
    category: 'fighter',
    label: 'Hull & Shields',
    description: 'Adds max shield capacity and repairs',
    maxLevel: 5,
    baseCost: 60,
    costStep: 45,
    costMult: 1.5,
    statLabel: (lv) => {
      const maxHp = [3, 4, 5, 6, 8][Math.min(4, Math.max(0, lv - 1))];
      return `${maxHp} max`;
    },
  },
  {
    key: 'regen',
    category: 'fighter',
    label: 'Shield Regen',
    description: 'Recharges shields while avoiding hits',
    maxLevel: 5,
    baseCost: 70,
    costStep: 52,
    costMult: 1.5,
    statLabel: (lv) => {
      if (lv === 1) return 'Manual';
      const secs = [0, 8.5, 6.2, 4.4, 2.9][Math.min(4, Math.max(0, lv - 1))];
      return `${secs.toFixed(1)}s`;
    },
  },
];

export function getUpgradeCost(key: UpgradeKey, currentLevel: number): number {
  const spec = UPGRADE_SPECS.find((s) => s.key === key);
  if (!spec || currentLevel >= spec.maxLevel) return 0;
  const n = currentLevel - 1;
  return Math.round((spec.baseCost + n * spec.costStep) * Math.pow(spec.costMult, n) / 5) * 5;
}

export type LevelAtmosphere =
  | 'alpine'
  | 'aurora'
  | 'dusk'
  | 'eclipse'
  | 'nebula'
  | 'storm';

export interface LevelDefinition {
  id: number;
  name: string;
  shortName: string;
  subtitle: string;
  swatch: string;
  atmosphere: LevelAtmosphere;
  composition: CompositionId;
  preset: ShowerPresetId;
  killTarget: number;
  creditBonus: number;
  enemyHpMult: number;
  enemySpeedMult: number;
  maxFighters: number;
  strikerChance: number;
  fireRateMult: number;
  /** 6 zenith->horizon sky gradient hex stops */
  skyStops: [string, string, string, string, string, string];
  /** Airglow band RGB */
  airglowRgb: [number, number, number];
  /** Lake base gradient [top, mid, bottom] */
  lakeStops: [string, string, string];
  /** Lake reflection sheen RGB */
  sheenRgb: [number, number, number];
  /** Distant/mid/near mountain ridge fills [top, bottom] */
  ridges: [[string, string], [string, string], [string, string]];
  /** Ridge crest rim highlight RGB */
  rimRgb: [number, number, number];
}

export const LEVEL_DEFS: LevelDefinition[] = [
  {
    id: 1,
    name: 'Alpine Night',
    shortName: 'Alpine',
    subtitle: 'Scouts & interceptors',
    swatch: '#7af0dc',
    atmosphere: 'alpine',
    composition: 'magnesium',
    preset: 'perseids',
    killTarget: 6,
    creditBonus: 35,
    enemyHpMult: 1.0,
    enemySpeedMult: 1.0,
    maxFighters: 5,
    strikerChance: 0.14,
    fireRateMult: 1.0,
    skyStops: ['#02040a', '#040814', '#081122', '#102036', '#192d47', '#1e334c'],
    airglowRgb: [64, 118, 152],
    lakeStops: ['#07111e', '#040a14', '#02050c'],
    sheenRgb: [130, 168, 206],
    ridges: [
      ['#0c1728', '#08111f'],
      ['#070e1b', '#040811'],
      ['#03060d', '#020409'],
    ],
    rimRgb: [148, 184, 224],
  },
  {
    id: 2,
    name: 'Emerald Aurora',
    shortName: 'Aurora',
    subtitle: 'New: Heavy Strikers aloft',
    swatch: '#34d399',
    atmosphere: 'aurora',
    composition: 'magnesium',
    preset: 'leonids',
    killTarget: 9,
    creditBonus: 55,
    enemyHpMult: 1.22,
    enemySpeedMult: 1.12,
    maxFighters: 6,
    strikerChance: 0.22,
    fireRateMult: 1.12,
    skyStops: ['#020708', '#031113', '#051e22', '#093032', '#0e423d', '#144e46'],
    airglowRgb: [46, 178, 144],
    lakeStops: ['#061618', '#030d0f', '#010608'],
    sheenRgb: [86, 214, 180],
    ridges: [
      ['#092024', '#051317'],
      ['#061418', '#030a0c'],
      ['#02080a', '#010406'],
    ],
    rimRgb: [110, 232, 198],
  },
  {
    id: 3,
    name: 'Amber Dusk',
    shortName: 'Dusk',
    subtitle: 'New: Twinblade dart raiders',
    swatch: '#f59e0b',
    atmosphere: 'dusk',
    composition: 'iron',
    preset: 'geminids',
    killTarget: 12,
    creditBonus: 80,
    enemyHpMult: 1.48,
    enemySpeedMult: 1.22,
    maxFighters: 6,
    strikerChance: 0.3,
    fireRateMult: 1.22,
    skyStops: ['#06040a', '#110a16', '#211321', '#3b1e25', '#5a2b24', '#6d3623'],
    airglowRgb: [224, 134, 68],
    lakeStops: ['#1b1014', '#0f080b', '#070407'],
    sheenRgb: [242, 162, 92],
    ridges: [
      ['#1e131a', '#120a10'],
      ['#120b10', '#0a060a'],
      ['#070407', '#030204'],
    ],
    rimRgb: [248, 184, 118],
  },
  {
    id: 4,
    name: 'Crimson Eclipse',
    shortName: 'Eclipse',
    subtitle: 'New: Shielded Aegis corvettes',
    swatch: '#f43f5e',
    atmosphere: 'eclipse',
    composition: 'sodium',
    preset: 'geminids',
    killTarget: 15,
    creditBonus: 115,
    enemyHpMult: 1.78,
    enemySpeedMult: 1.32,
    maxFighters: 7,
    strikerChance: 0.38,
    fireRateMult: 1.34,
    skyStops: ['#050206', '#0e040c', '#1e0814', '#310d1b', '#431120', '#4d1424'],
    airglowRgb: [198, 56, 86],
    lakeStops: ['#19070d', '#0d0408', '#050204'],
    sheenRgb: [232, 92, 118],
    ridges: [
      ['#1c0a11', '#10060a'],
      ['#100509', '#080306'],
      ['#060204', '#020102'],
    ],
    rimRgb: [244, 128, 146],
  },
  {
    id: 5,
    name: 'Violet Nebula',
    shortName: 'Nebula',
    subtitle: 'New: Plasma Bombers',
    swatch: '#a78bfa',
    atmosphere: 'nebula',
    composition: 'calcium',
    preset: 'leonids',
    killTarget: 18,
    creditBonus: 155,
    enemyHpMult: 2.1,
    enemySpeedMult: 1.42,
    maxFighters: 8,
    strikerChance: 0.44,
    fireRateMult: 1.46,
    skyStops: ['#04020b', '#0a061c', '#160d30', '#241547', '#321c5c', '#3b2166'],
    airglowRgb: [152, 112, 240],
    lakeStops: ['#100921', '#080513', '#03020a'],
    sheenRgb: [178, 148, 250],
    ridges: [
      ['#17102c', '#0e081c'],
      ['#0d081c', '#070411'],
      ['#05030b', '#020106'],
    ],
    rimRgb: [198, 174, 255],
  },
  {
    id: 6,
    name: 'Solar Storm',
    shortName: 'Storm',
    subtitle: 'New: Solar Ace commanders',
    swatch: '#fbbf24',
    atmosphere: 'storm',
    composition: 'iron',
    preset: 'leonids',
    killTarget: 22,
    creditBonus: 220,
    enemyHpMult: 2.48,
    enemySpeedMult: 1.54,
    maxFighters: 8,
    strikerChance: 0.52,
    fireRateMult: 1.6,
    skyStops: ['#05040a', '#0f0c14', '#1f1819', '#332418', '#483016', '#563814'],
    airglowRgb: [238, 176, 62],
    lakeStops: ['#171009', '#0d0905', '#060402'],
    sheenRgb: [250, 198, 96],
    ridges: [
      ['#1f1712', '#120d0a'],
      ['#120d0a', '#0a0705'],
      ['#070503', '#030201'],
    ],
    rimRgb: [255, 214, 128],
  },
];

function toRoman(n: number): string {
  const map: Array<[number, string]> = [
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let rem = Math.max(1, n);
  let out = '';
  for (const [val, sym] of map) {
    while (rem >= val) {
      out += sym;
      rem -= val;
    }
  }
  return out;
}

export function getLevelDefinition(level: number): LevelDefinition & { displayName: string; cycle: number } {
  const safeLv = Math.max(1, Math.floor(level));
  if (safeLv <= LEVEL_DEFS.length) {
    const def = LEVEL_DEFS[safeLv - 1];
    return { ...def, displayName: def.name, cycle: 1 };
  }
  const offset = (safeLv - LEVEL_DEFS.length - 1) % (LEVEL_DEFS.length - 1);
  const base = LEVEL_DEFS[offset + 1];
  const cycle = Math.floor((safeLv - 2) / (LEVEL_DEFS.length - 1)) + 1;
  const extra = safeLv - LEVEL_DEFS.length;
  return {
    ...base,
    id: safeLv,
    displayName: `${base.name} ${toRoman(cycle)}`,
    cycle,
    killTarget: base.killTarget + extra * 3,
    creditBonus: base.creditBonus + extra * 45,
    enemyHpMult: base.enemyHpMult + extra * 0.32,
    enemySpeedMult: Math.min(1.85, base.enemySpeedMult + extra * 0.05),
    fireRateMult: Math.min(2.1, base.fireRateMult + extra * 0.08),
    strikerChance: Math.min(0.65, base.strikerChance + extra * 0.03),
  };
}

export function getLevelKillTarget(level: number): number {
  return getLevelDefinition(level).killTarget;
}
