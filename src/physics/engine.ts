import {
  COMPOSITIONS,
  type CompositionId,
  DEFAULT_UPGRADES,
  getLevelDefinition,
  getLevelKillTarget,
  getUpgradeCost,
  type LiveTelemetry,
  type PlayerInputState,
  SHOWER_PRESETS,
  type ShowerPresetId,
  type SimulationConfig,
  type UpgradeKey,
  type UpgradeLevels,
} from './types';
import { MeteorSoundEngine } from './sound';

interface Star {
  x: number;
  y: number;
  radius: number;
  baseAlpha: number;
  color: string;
  twinkleSpeed: number;
  twinklePhase: number;
  bright: boolean;
}

interface TrailNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  width: number;
  alpha: number;
  rgb: [number, number, number];
  hotRgb: [number, number, number];
}

interface SmokeTrain {
  nodes: TrailNode[];
  dead: boolean;
  composition: CompositionId;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  size: number;
  drag: number;
  gravityFactor: number;
  intensity: number;
  kind: 'spark' | 'ember' | 'plasma';
  composition: CompositionId;
  seed: number;
}

interface Shockwave {
  x: number;
  y: number;
  age: number;
  maxAge: number;
  maxRadius: number;
  intensity: number;
  composition: CompositionId;
}

interface Meteor {
  id: number;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  /** Initial launch speed in km/s */
  initialSpeedKms: number;
  /** Current physical speed in km/s */
  speedKms: number;
  /** Mass remaining in grams */
  mass: number;
  initialMass: number;
  /** Instantaneous optical luminosity [0..3+] */
  luminosity: number;
  /** Peak luminosity reached */
  peakLuminosity: number;
  /** Apparent visual magnitude (negative = brighter) */
  magnitude: number;
  /** Current physical altitude in km */
  altitudeKm: number;
  composition: CompositionId;
  age: number;
  maxAge: number;
  hasFragmented: boolean;
  isFragment: boolean;
  fragmentDepth: number;
  /** Accumulated trail reference */
  train: SmokeTrain;
  /** Spawn accumulator for continuous ablation sparks */
  sparkAccum: number;
  nodeAccum: number;
  /** Individual atmospheric strength jitter */
  strengthJitter: number;
  /** Flicker phase for natural ablation pulsing */
  flickerPhase: number;
  dead: boolean;
}

interface AimState {
  active: boolean;
  startX: number;
  startY: number;
  currX: number;
  currY: number;
}

interface SpriteBank {
  whiteCore: HTMLCanvasElement;
  starburst: HTMLCanvasElement;
  emberWarm: HTMLCanvasElement;
  emberDeep: HTMLCanvasElement;
  compHead: Record<CompositionId, HTMLCanvasElement>;
  compTrail: Record<CompositionId, HTMLCanvasElement>;
  compSpark: Record<CompositionId, HTMLCanvasElement>;
}

type FighterKind =
  | 'scout'
  | 'interceptor'
  | 'striker'
  | 'twinblade'
  | 'shieldship'
  | 'bomber'
  | 'ace';

interface EnemyFighter {
  id: number;
  kind: FighterKind;
  x: number;
  y: number;
  baseY: number;
  vx: number;
  vy: number;
  /** Facing direction: 1 = right, -1 = left */
  dir: 1 | -1;
  radius: number;
  scale: number;
  hp: number;
  maxHp: number;
  shieldHp: number;
  maxShieldHp: number;
  shieldFlash: number;
  wavePhase: number;
  waveAmp: number;
  waveFreq: number;
  strobePhase: number;
  hitFlash: number;
  smokeAccum: number;
  tilt: number;
  dead: boolean;
}

interface Wreckage {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  size: number;
  age: number;
  maxAge: number;
  smokeAccum: number;
  shape: 'wing' | 'fuselage' | 'tail';
}

interface SmokePuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  age: number;
  maxAge: number;
  alpha: number;
  hot: number;
}

interface HitRing {
  x: number;
  y: number;
  age: number;
  maxAge: number;
  radius: number;
  destroyed: boolean;
}

interface PlayerFighter {
  x: number;
  y: number;
  vx: number;
  vy: number;
  bank: number;
  hp: number;
  maxHp: number;
  invulnTimer: number;
  fireCooldown: number;
  muzzleSide: 1 | -1;
  muzzleFlash: number;
  respawnTimer: number;
  hitFlash: number;
  thrustLevel: number;
  sparkAccum: number;
  radius: number;
}

interface Projectile {
  from: 'player' | 'enemy';
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  composition: CompositionId;
  damage: number;
  style?: 'bolt' | 'orb';
  colorRgb?: [number, number, number];
}

interface FloatingLabel {
  x: number;
  y: number;
  vy: number;
  text: string;
  age: number;
  maxAge: number;
  color: string;
}

interface LightningBolt {
  points: Array<[number, number]>;
  forks: Array<Array<[number, number]>>;
  age: number;
  maxAge: number;
  thickness: number;
}

const BEST_LEVEL_STORAGE_KEY = 'bolide_best_level_v1';

const MAX_PARTICLES = 2400;
const MAX_TRAINS = 65;
const MAX_SMOKE_PUFFS = 320;

// Convert normalized vertical sky coordinate (0 = top, horizonFrac = horizon) to physical altitude (km)
const ALT_TOP_KM = 122;
const ALT_HORIZON_KM = 24;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function randomRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/** Squared distance from point (px, py) to segment (ax, ay) -> (bx, by) */
function distToSegmentSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq < 0.0001) {
    const dx = px - ax;
    const dy = py - ay;
    return dx * dx + dy * dy;
  }
  const t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy;
}

/** Smooth seeded value helper for mountain ridges */
function ridgeHeight(xNorm: number, seed: number, octaves: number): number {
  let y = 0;
  let amp = 0.52;
  let freq = 2.4;
  for (let i = 0; i < octaves; i++) {
    y += Math.sin(xNorm * freq * Math.PI + seed * (i + 1.37)) * amp;
    y += Math.cos(xNorm * (freq * 1.71) * Math.PI - seed * (i + 2.1)) * (amp * 0.45);
    freq *= 2.12;
    amp *= 0.46;
  }
  return y;
}

/** Create a pre-rendered soft radial glow sprite */
function createGlowSprite(
  size: number,
  stops: Array<[number, string]>
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const r = size / 2;
  const grad = ctx.createRadialGradient(r, r, 0, r, r, r);
  for (const [offset, color] of stops) {
    grad.addColorStop(offset, color);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return c;
}

/** Create a delicate 4-point optical diffraction starburst sprite for bright airburst flares */
function createStarburstSprite(size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const half = size / 2;

  // Soft central halo
  const core = ctx.createRadialGradient(half, half, 0, half, half, half * 0.55);
  core.addColorStop(0, 'rgba(255,255,255,1)');
  core.addColorStop(0.12, 'rgba(240,248,255,0.85)');
  core.addColorStop(0.35, 'rgba(180,220,255,0.22)');
  core.addColorStop(1, 'rgba(180,220,255,0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);

  // Two crisp horizontal/vertical diffraction spikes
  ctx.save();
  ctx.translate(half, half);
  const drawSpike = (angle: number, len: number, width: number, alpha: number) => {
    ctx.save();
    ctx.rotate(angle);
    const g = ctx.createLinearGradient(-len, 0, len, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.42, `rgba(225,240,255,${alpha * 0.35})`);
    g.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
    g.addColorStop(0.58, `rgba(225,240,255,${alpha * 0.35})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, len, width, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawSpike(0, half * 0.96, 1.6, 0.92);
  drawSpike(Math.PI / 2, half * 0.96, 1.6, 0.92);
  drawSpike(Math.PI / 4, half * 0.56, 1.0, 0.4);
  drawSpike(-Math.PI / 4, half * 0.56, 1.0, 0.4);
  ctx.restore();

  return c;
}

function buildSpriteBank(): SpriteBank {
  const rgbStr = (rgb: [number, number, number], a: number) =>
    `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;

  const makeCompHead = (rgb: [number, number, number]) =>
    createGlowSprite(128, [
      [0, 'rgba(255,255,255,1)'],
      [0.09, 'rgba(255,255,255,0.92)'],
      [0.2, rgbStr(rgb, 0.72)],
      [0.42, rgbStr(rgb, 0.24)],
      [0.72, rgbStr(rgb, 0.055)],
      [1, rgbStr(rgb, 0)],
    ]);

  const makeCompTrail = (rgb: [number, number, number]) =>
    createGlowSprite(96, [
      [0, rgbStr(rgb, 0.65)],
      [0.28, rgbStr(rgb, 0.32)],
      [0.62, rgbStr(rgb, 0.09)],
      [1, rgbStr(rgb, 0)],
    ]);

  const makeCompSpark = (rgb: [number, number, number]) =>
    createGlowSprite(64, [
      [0, 'rgba(255,255,255,0.98)'],
      [0.18, rgbStr(rgb, 0.85)],
      [0.45, rgbStr(rgb, 0.28)],
      [1, rgbStr(rgb, 0)],
    ]);

  return {
    whiteCore: createGlowSprite(96, [
      [0, 'rgba(255,255,255,1)'],
      [0.15, 'rgba(248,252,255,0.9)'],
      [0.4, 'rgba(205,228,255,0.22)'],
      [1, 'rgba(180,210,255,0)'],
    ]),
    starburst: createStarburstSprite(192),
    emberWarm: createGlowSprite(64, [
      [0, 'rgba(255,234,175,1)'],
      [0.22, 'rgba(255,152,58,0.82)'],
      [0.52, 'rgba(220,82,28,0.26)'],
      [1, 'rgba(180,40,10,0)'],
    ]),
    emberDeep: createGlowSprite(64, [
      [0, 'rgba(255,150,70,0.95)'],
      [0.3, 'rgba(215,62,24,0.6)'],
      [0.68, 'rgba(120,24,8,0.16)'],
      [1, 'rgba(80,10,0,0)'],
    ]),
    compHead: {
      magnesium: makeCompHead(COMPOSITIONS.magnesium.headRgb),
      silicate: makeCompHead(COMPOSITIONS.silicate.headRgb),
      iron: makeCompHead(COMPOSITIONS.iron.headRgb),
      sodium: makeCompHead(COMPOSITIONS.sodium.headRgb),
      calcium: makeCompHead(COMPOSITIONS.calcium.headRgb),
    },
    compTrail: {
      magnesium: makeCompTrail(COMPOSITIONS.magnesium.trailRgb),
      silicate: makeCompTrail(COMPOSITIONS.silicate.trailRgb),
      iron: makeCompTrail(COMPOSITIONS.iron.trailRgb),
      sodium: makeCompTrail(COMPOSITIONS.sodium.trailRgb),
      calcium: makeCompTrail(COMPOSITIONS.calcium.trailRgb),
    },
    compSpark: {
      magnesium: makeCompSpark(COMPOSITIONS.magnesium.sparkRgb),
      silicate: makeCompSpark(COMPOSITIONS.silicate.sparkRgb),
      iron: makeCompSpark(COMPOSITIONS.iron.sparkRgb),
      sodium: makeCompSpark(COMPOSITIONS.sodium.sparkRgb),
      calcium: makeCompSpark(COMPOSITIONS.calcium.sparkRgb),
    },
  };
}

export interface EngineCallbacks {
  onTelemetry?: (data: LiveTelemetry) => void;
  onFirstUserLaunch?: () => void;
  onLevelChange?: (level: number) => void;
}

export class BolideEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private sprites: SpriteBank;
  private sound = new MeteorSoundEngine();

  private skyCache: HTMLCanvasElement;
  private ridgeCache: HTMLCanvasElement;
  private stars: Star[] = [];

  private width = 1280;
  private height = 720;
  private dpr = 1;
  private horizonY = 620;
  private lakeTopY = 656;

  private config: SimulationConfig;
  private activePreset: ShowerPresetId = 'perseids';
  private callbacks: EngineCallbacks;

  private meteors: Meteor[] = [];
  private trains: SmokeTrain[] = [];
  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];
  private fighters: EnemyFighter[] = [];
  private wreckage: Wreckage[] = [];
  private smokePuffs: SmokePuff[] = [];
  private hitRings: HitRing[] = [];
  private projectiles: Projectile[] = [];
  private floatingLabels: FloatingLabel[] = [];
  private lightningBolts: LightningBolt[] = [];
  private lightningCooldown = 0;
  private player: PlayerFighter = {
    x: 640,
    y: 520,
    vx: 0,
    vy: 0,
    bank: 0,
    hp: 3,
    maxHp: 3,
    invulnTimer: 0,
    fireCooldown: 0,
    muzzleSide: 1,
    muzzleFlash: 0,
    respawnTimer: 0,
    hitFlash: 0,
    thrustLevel: 0.35,
    sparkAccum: 0,
    radius: 18,
  };
  private playerInput: PlayerInputState = {
    left: false,
    right: false,
    up: false,
    down: false,
    fire: false,
    boost: false,
  };
  private pointerTarget = {
    active: false,
    x: 640,
    y: 520,
    touchOffset: false,
    firing: false,
  };
  private screenShake = 0;
  private upgrades: UpgradeLevels = { ...DEFAULT_UPGRADES };
  private level = 1;
  private levelKills = 0;
  private credits = 0;
  private bestLevel = 1;
  private timeSinceHit = 0;

  private aim: AimState = {
    active: false,
    startX: 0,
    startY: 0,
    currX: 0,
    currY: 0,
  };

  private nextMeteorId = 1;
  private nextFighterId = 1;
  private totalLaunched = 0;
  private fightersDestroyed = 0;
  private fighterSpawnTimer = 1.4;
  private enemyFireTimer = 1.8;
  private time = 0;
  private lastFrameTime = 0;
  private rafId: number | null = null;
  private spawnTimer = 0.8;
  private telemetryTimer = 0;

  /** Ambient full-sky airburst flash state */
  private flashIntensity = 0;
  private flashX = 0.5;
  private flashY = 0.3;
  private flashRgb: [number, number, number] = [200, 235, 255];

  /** Most recent notable meteor readout so telemetry lingers gracefully */
  private lastTelemetry: LiveTelemetry = {
    activeMeteors: 0,
    activeParticles: 0,
    totalLaunched: 0,
    fightersActive: 0,
    fightersDestroyed: 0,
    playerHp: 3,
    playerMaxHp: 3,
    lightningReady: 1,
    level: 1,
    stageIndex: 0,
    levelName: 'Alpine Night',
    levelKills: 0,
    levelTarget: getLevelKillTarget(1),
    credits: 0,
    bestLevel: 1,
    speedKms: 0,
    altitudeKm: 0,
    massGrams: 0,
    magnitude: 0,
    compositionName: COMPOSITIONS.magnesium.name,
    compositionSymbol: COMPOSITIONS.magnesium.symbol,
    isFragmented: false,
    hasActiveOrRecent: false,
    eventLabel: null,
  };
  private levelBanner = {
    timer: 0,
    maxTime: 2.9,
    level: 1,
    name: 'Alpine Night',
    subtitle: 'Clear indigo sky · Scout patrols',
    color: '#7af0dc',
  };
  private eventLabelText: string | null = null;
  private eventLabelTimer = 0;
  private userHasLaunched = false;

  constructor(
    canvas: HTMLCanvasElement,
    initialConfig: SimulationConfig,
    callbacks: EngineCallbacks = {}
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      throw new Error('Could not acquire 2D canvas context');
    }
    this.ctx = ctx;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;

    this.sprites = buildSpriteBank();
    this.skyCache = document.createElement('canvas');
    this.ridgeCache = document.createElement('canvas');

    try {
      const savedBest = window.localStorage.getItem(BEST_LEVEL_STORAGE_KEY);
      if (savedBest) {
        const parsed = parseInt(savedBest, 10);
        if (Number.isFinite(parsed) && parsed >= 1) {
          this.bestLevel = parsed;
        }
      }
    } catch {
      // Ignore storage access restrictions
    }

    this.resize();
    this.seedInitialScene();
  }

  public getUpgrades(): UpgradeLevels {
    return { ...this.upgrades };
  }

  public purchaseUpgrade(key: UpgradeKey): boolean {
    const current = this.upgrades[key];
    if (current >= 5) return false;
    const cost = getUpgradeCost(key, current);
    if (this.credits < cost) return false;

    this.credits -= cost;
    this.upgrades[key] = current + 1;

    if (key === 'hull') {
      const maxHps = [3, 4, 5, 6, 8];
      this.player.maxHp = maxHps[Math.min(4, this.upgrades.hull - 1)];
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 1);
    }

    this.sound.playUpgrade();
    this.floatingLabels.push({
      x: this.player.x,
      y: this.player.y - 28,
      vy: -36,
      text: `${key === 'hull' ? '+Hull' : key === 'cannons' ? '+Cannons' : key === 'fireRate' ? '+Fire rate' : key === 'damage' ? '+Output' : key === 'lightning' ? '+Lightning' : key === 'engines' ? '+Engines' : '+Regen'} Lv ${this.upgrades[key]}`,
      age: 0,
      maxAge: 1.05,
      color: COMPOSITIONS[this.config.composition].swatch,
    });
    this.emitTelemetry();
    return true;
  }

  public selectLevel(levelNum: number, keepCreditsAndUpgrades = true): void {
    const targetLevel = Math.max(1, Math.floor(levelNum));
    this.level = targetLevel;
    this.levelKills = 0;
    if (!keepCreditsAndUpgrades) {
      this.upgrades = { ...DEFAULT_UPGRADES };
      this.credits = 0;
      this.fightersDestroyed = 0;
      this.player.maxHp = 3;
      this.player.hp = 3;
    } else {
      this.player.hp = this.player.maxHp;
    }

    const def = getLevelDefinition(targetLevel);
    this.activePreset = def.preset;
    this.config.composition = def.composition;
    this.config.showerRate = SHOWER_PRESETS[def.preset].meteorsPerMin;
    this.config.entrySpeedKms = SHOWER_PRESETS[def.preset].typicalSpeedKms;
    this.buildSkyCache();
    this.buildRidgeCache();

    this.fighters = [];
    this.projectiles = [];
    this.hitRings = [];
    if (this.config.showFighters) {
      this.spawnFighterWave(def.maxFighters, true);
    }

    this.flashIntensity = Math.max(this.flashIntensity, 0.36);
    this.flashX = 0.5;
    this.flashY = 0.25;
    this.flashRgb = def.airglowRgb;
    this.triggerLevelBanner(targetLevel);
    this.setEventLabel(`Level ${targetLevel} · ${def.displayName}`);
    this.launchShowerBurst(targetLevel === 1 ? 2 : 4);
    this.emitTelemetry();
  }

  private triggerLevelBanner(levelNum: number): void {
    const def = getLevelDefinition(levelNum);
    this.levelBanner = {
      timer: 2.9,
      maxTime: 2.9,
      level: levelNum,
      name: def.displayName,
      subtitle: def.subtitle,
      color: def.swatch,
    };
  }

  public resetProgression(): void {
    this.upgrades = { ...DEFAULT_UPGRADES };
    this.level = 1;
    this.levelKills = 0;
    this.credits = 0;
    this.fightersDestroyed = 0;
    this.timeSinceHit = 0;
    this.player.maxHp = 3;
    this.player.hp = 3;
    this.resetPlayerPosition();
    this.buildSkyCache();
    this.buildRidgeCache();
    this.fighters = [];
    this.projectiles = [];
    this.floatingLabels = [];
    if (this.config.showFighters) {
      this.spawnFighterWave(5, true);
    }
    this.triggerLevelBanner(1);
    this.setEventLabel('Run reset · Alpine Night');
    this.emitTelemetry();
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastFrameTime = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      const dt = Math.min(rawDt, 0.05);

      this.update(dt);
      this.render();

      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.sound.dispose();
  }

  public setPlayerInput(next: Partial<PlayerInputState>): void {
    Object.assign(this.playerInput, next);
    if (next.left || next.right || next.up || next.down) {
      this.pointerTarget.active = false;
    }
  }

  public setConfig(next: SimulationConfig): void {
    const prevSound = this.config.soundEnabled;
    const prevFighters = this.config.showFighters;
    const prevPlayer = this.config.showPlayerFighter;
    this.config = { ...next };
    if (next.soundEnabled !== prevSound) {
      this.sound.setEnabled(next.soundEnabled);
    }
    if (!next.showFighters && prevFighters) {
      this.fighters = [];
      this.hitRings = [];
    this.lightningBolts = [];
      this.projectiles = this.projectiles.filter((p) => p.from === 'player');
    } else if (next.showFighters && !prevFighters && this.fighters.length === 0) {
      this.spawnFighterWave(4);
    }
    if (next.showPlayerFighter && !prevPlayer) {
      this.resetPlayerPosition();
    }
  }

  private resetPlayerPosition(): void {
    this.player.x = this.width * 0.5;
    this.player.y = Math.min(this.lakeTopY - 82, this.height * 0.72);
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.bank = 0;
    this.player.hp = this.player.maxHp;
    this.player.respawnTimer = 0;
    this.player.invulnTimer = 1.0;
    this.player.hitFlash = 0;
    this.pointerTarget.active = false;
    this.pointerTarget.firing = false;
  }

  public setPreset(presetId: ShowerPresetId): void {
    this.activePreset = presetId;
    const preset = SHOWER_PRESETS[presetId];
    this.config.showerRate = preset.meteorsPerMin;
    this.spawnTimer = 0.25;
  }

  public resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width || window.innerWidth));
    const h = Math.max(240, Math.floor(rect.height || window.innerHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.width = w;
    this.height = h;
    this.dpr = dpr;
    this.horizonY = h * 0.855;
    this.lakeTopY = h * 0.905;

    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Keep player fighter gracefully inside new viewport bounds
    this.player.x = clamp(this.player.x || w * 0.5, 44, w - 44);
    this.player.y = clamp(this.player.y || h * 0.72, h * 0.35, this.lakeTopY - 64);

    this.buildSkyCache();
    this.buildRidgeCache();
  }

  private buildSkyCache(): void {
    const w = this.width;
    const h = this.height;
    this.skyCache.width = Math.floor(w * this.dpr);
    this.skyCache.height = Math.floor(h * this.dpr);
    const ctx = this.skyCache.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const lvl = getLevelDefinition(this.level);

    // 1. Deep nocturnal atmosphere gradient tailored to current level
    const skyGrad = ctx.createLinearGradient(0, 0, 0, this.lakeTopY);
    skyGrad.addColorStop(0.0, lvl.skyStops[0]);
    skyGrad.addColorStop(0.28, lvl.skyStops[1]);
    skyGrad.addColorStop(0.62, lvl.skyStops[2]);
    skyGrad.addColorStop(0.84, lvl.skyStops[3]);
    skyGrad.addColorStop(0.95, lvl.skyStops[4]);
    skyGrad.addColorStop(1.0, lvl.skyStops[5]);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. Subtle horizon airglow whisper tinted by level
    const [ar, ag, ab] = lvl.airglowRgb;
    const airglow = ctx.createLinearGradient(0, this.horizonY - h * 0.22, 0, this.lakeTopY);
    airglow.addColorStop(0, `rgba(${ar}, ${ag}, ${ab}, 0)`);
    airglow.addColorStop(0.55, `rgba(${ar}, ${ag}, ${ab}, 0.14)`);
    airglow.addColorStop(1, `rgba(${ar}, ${ag}, ${ab}, 0.24)`);
    ctx.fillStyle = airglow;
    ctx.fillRect(0, this.horizonY - h * 0.22, w, this.lakeTopY - (this.horizonY - h * 0.22));

    // 3. Subtle Milky Way diagonal dust & star band
    ctx.save();
    ctx.translate(w * 0.44, h * 0.36);
    ctx.rotate(-0.42);
    const bandWidth = w * 1.45;
    const bandHeight = Math.max(220, h * 0.48);

    const mwGrad = ctx.createRadialGradient(0, 0, bandHeight * 0.08, 0, 0, bandHeight * 0.72);
    mwGrad.addColorStop(0, 'rgba(136, 164, 214, 0.095)');
    mwGrad.addColorStop(0.45, 'rgba(94, 124, 178, 0.05)');
    mwGrad.addColorStop(1, 'rgba(10, 20, 42, 0)');
    ctx.fillStyle = mwGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, bandWidth * 0.52, bandHeight * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft bright patches along the galactic core
    const puffs = [
      { x: -bandWidth * 0.22, y: -12, rx: 220, ry: 90, c: 'rgba(170,192,232,0.065)' },
      { x: -bandWidth * 0.02, y: 8, rx: 280, ry: 110, c: 'rgba(202,212,238,0.075)' },
      { x: bandWidth * 0.16, y: -14, rx: 240, ry: 88, c: 'rgba(160,185,228,0.06)' },
      { x: bandWidth * 0.32, y: 6, rx: 190, ry: 75, c: 'rgba(155,175,215,0.045)' },
    ];
    for (const p of puffs) {
      const pg = ctx.createRadialGradient(p.x, p.y, 10, p.x, p.y, p.rx);
      pg.addColorStop(0, p.c);
      pg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fine dust lane darkening down the middle of the Milky Way
    const rift = ctx.createLinearGradient(0, -34, 0, 34);
    rift.addColorStop(0, 'rgba(2,5,12,0)');
    rift.addColorStop(0.5, 'rgba(2,5,12,0.22)');
    rift.addColorStop(1, 'rgba(2,5,12,0)');
    ctx.fillStyle = rift;
    ctx.fillRect(-bandWidth * 0.5, -34, bandWidth, 68);
    ctx.restore();

    // 4. Generate spectral starfield (with extra density along galactic band)
    this.stars = [];
    const starColors = [
      '#c8deff', // B-type blue-white
      '#dce9ff', // A-type crisp blue-white
      '#f8faff', // F-type white
      '#fff4dc', // G-type warm cream
      '#ffdfb3', // K-type faint amber
    ];
    const starCount = Math.min(720, Math.max(280, Math.floor((w * h) / 2100)));

    for (let i = 0; i < starCount; i++) {
      const isGalactic = Math.random() < 0.34;
      let sx: number;
      let sy: number;

      if (isGalactic) {
        const u = (Math.random() - 0.5) * w * 1.25;
        const v = (Math.random() + Math.random() + Math.random() - 1.5) * (h * 0.16);
        const cos = Math.cos(-0.42);
        const sin = Math.sin(-0.42);
        sx = w * 0.44 + u * cos - v * sin;
        sy = h * 0.36 + u * sin + v * cos;
        if (sx < 0 || sx > w || sy < 0 || sy > this.lakeTopY - 6) {
          sx = Math.random() * w;
          sy = Math.random() * (this.lakeTopY - 12);
        }
      } else {
        sx = Math.random() * w;
        sy = Math.random() * (this.lakeTopY - 10);
      }

      const altFade = clamp(1 - Math.pow(sy / this.lakeTopY, 2.5) * 0.65, 0.25, 1);
      const brightnessRoll = Math.random();
      const bright = brightnessRoll > 0.962;
      const medium = brightnessRoll > 0.82;

      const radius = bright
        ? randomRange(1.35, 2.15)
        : medium
          ? randomRange(0.85, 1.3)
          : randomRange(0.45, 0.88);
      const baseAlpha =
        (bright
          ? randomRange(0.75, 0.98)
          : medium
            ? randomRange(0.38, 0.68)
            : randomRange(0.16, 0.4)) * altFade;

      const color =
        starColors[
          Math.random() < 0.18 ? 0 : Math.random() < 0.48 ? 2 : Math.random() < 0.72 ? 1 : Math.random() < 0.88 ? 3 : 4
        ];

      this.stars.push({
        x: sx,
        y: sy,
        radius,
        baseAlpha,
        color,
        twinkleSpeed: randomRange(0.6, 2.4),
        twinklePhase: Math.random() * Math.PI * 2,
        bright,
      });

      // Draw static non-bright stars directly onto sky cache for peak 60fps performance
      if (!bright) {
        ctx.globalAlpha = baseAlpha;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(sx, sy, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // 5. Dark calm alpine lake base at bottom strip tinted to level sky
    const lvlLake = getLevelDefinition(this.level);
    const lakeGrad = ctx.createLinearGradient(0, this.lakeTopY, 0, h);
    lakeGrad.addColorStop(0, lvlLake.lakeStops[0]);
    lakeGrad.addColorStop(0.35, lvlLake.lakeStops[1]);
    lakeGrad.addColorStop(1, lvlLake.lakeStops[2]);
    ctx.fillStyle = lakeGrad;
    ctx.fillRect(0, this.lakeTopY, w, h - this.lakeTopY);

    // Faint horizon mist sheen across water surface
    const [sr, sg, sb] = lvlLake.sheenRgb;
    const sheen = ctx.createLinearGradient(0, this.lakeTopY, 0, this.lakeTopY + 18);
    sheen.addColorStop(0, `rgba(${sr}, ${sg}, ${sb}, 0.16)`);
    sheen.addColorStop(1, `rgba(${sr}, ${sg}, ${sb}, 0)`);
    ctx.fillStyle = sheen;
    ctx.fillRect(0, this.lakeTopY, w, 18);
  }

  private buildRidgeCache(): void {
    const w = this.width;
    const h = this.height;
    this.ridgeCache.width = Math.floor(w * this.dpr);
    this.ridgeCache.height = Math.floor(h * this.dpr);
    const ctx = this.ridgeCache.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Helper to paint an alpine mountain layer
    const drawLayer = (
      baseY: number,
      amp: number,
      seed: number,
      topColor: string,
      bottomColor: string,
      rimAlpha: number
    ) => {
      const steps = Math.max(100, Math.floor(w / 10));
      const pts: Array<[number, number]> = [];
      for (let i = 0; i <= steps; i++) {
        const xn = i / steps;
        const n = ridgeHeight(xn, seed, 4);
        // Sculpt gentle valley dip near center-right for wide sky composition
        const valley = Math.sin(xn * Math.PI) * 0.45;
        const peak = Math.pow(Math.abs(Math.sin((xn - 0.15) * Math.PI * 1.45)), 1.6) * 0.35;
        const y = baseY - (n * 0.55 + 0.5) * amp * (0.72 + peak - valley * 0.25);
        pts.push([xn * w, y]);
      }

      const grad = ctx.createLinearGradient(0, baseY - amp * 1.2, 0, this.lakeTopY + 2);
      grad.addColorStop(0, topColor);
      grad.addColorStop(1, bottomColor);

      ctx.beginPath();
      ctx.moveTo(0, this.lakeTopY + 2);
      for (const [px, py] of pts) {
        ctx.lineTo(px, py);
      }
      ctx.lineTo(w, this.lakeTopY + 2);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      // Ultra-subtle atmospheric moonlight edge along distant ridge crest
      if (rimAlpha > 0) {
        const [rr, rg, rb] = ridgeLvl.rimRgb;
        ctx.beginPath();
        pts.forEach(([px, py], idx) => {
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.strokeStyle = `rgba(${rr}, ${rg}, ${rb}, ${rimAlpha})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    };

    const ridgeLvl = getLevelDefinition(this.level);
    // Distant hazy range
    drawLayer(this.lakeTopY - 2, h * 0.085, 1.8, ridgeLvl.ridges[0][0], ridgeLvl.ridges[0][1], 0.16);
    // Mid range
    drawLayer(this.lakeTopY, h * 0.062, 4.9, ridgeLvl.ridges[1][0], ridgeLvl.ridges[1][1], 0.09);
    // Foreground dark shoreline ridge
    drawLayer(this.lakeTopY + 1, h * 0.036, 9.2, ridgeLvl.ridges[2][0], ridgeLvl.ridges[2][1], 0.0);

    // Subtle crisp dark shoreline seam
    ctx.fillStyle = 'rgba(2, 4, 9, 0.9)';
    ctx.fillRect(0, this.lakeTopY - 1, w, 2);

    // Subtle distant silhouette reflection into the upper lake edge
    ctx.save();
    ctx.globalAlpha = 0.25;
    const lakeGrad = ctx.createLinearGradient(0, this.lakeTopY, 0, this.lakeTopY + (h - this.lakeTopY) * 0.6);
    lakeGrad.addColorStop(0, 'rgba(3, 6, 13, 0.9)');
    lakeGrad.addColorStop(1, 'rgba(3, 6, 13, 0)');
    ctx.fillStyle = lakeGrad;
    ctx.fillRect(0, this.lakeTopY, w, (h - this.lakeTopY) * 0.6);
    ctx.restore();
  }

  /** Fire a welcoming hero meteor and place a patrol squadron across the upper sky */
  private seedInitialScene(): void {
    this.launchMeteor({
      x: this.width * 0.24,
      y: this.height * 0.14,
      angleDeg: 26,
      speedKms: 56,
      massGrams: 28,
      composition: 'magnesium',
      isUserAction: false,
    });
    if (this.config.showFighters) {
      this.spawnFighterWave(5, true);
    }
    this.triggerLevelBanner(1);
    this.spawnTimer = 1.6;
  }

  public spawnFighterWave(count = 4, spreadAcrossSky = false): void {
    const bands = [0.12, 0.19, 0.26, 0.33, 0.16, 0.29, 0.38];
    const pool: FighterKind[] =
      this.level <= 1
        ? ['scout', 'scout', 'interceptor', 'interceptor', 'scout']
        : this.level === 2
          ? ['scout', 'interceptor', 'striker', 'striker', 'interceptor']
          : this.level === 3
            ? ['interceptor', 'striker', 'twinblade', 'twinblade', 'twinblade', 'scout']
            : this.level === 4
              ? ['striker', 'twinblade', 'shieldship', 'shieldship', 'shieldship', 'interceptor']
              : this.level === 5
                ? ['twinblade', 'shieldship', 'bomber', 'bomber', 'bomber', 'striker']
                : ['twinblade', 'shieldship', 'bomber', 'ace', 'ace', 'striker'];

    for (let i = 0; i < count; i++) {
      // On fresh spread waves, guarantee at least one showcase unit of the newest level enemy
      const kind: FighterKind =
        spreadAcrossSky && i === 0 && this.level >= 2
          ? this.level === 2
            ? 'striker'
            : this.level === 3
              ? 'twinblade'
              : this.level === 4
                ? 'shieldship'
                : this.level === 5
                  ? 'bomber'
                  : 'ace'
          : pool[Math.floor(Math.random() * pool.length)];

      const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
      const bandY =
        kind === 'bomber'
          ? bands[i % 2]
          : bands[(i + Math.floor(Math.random() * bands.length)) % bands.length];
      const baseY = this.height * clamp(bandY + randomRange(-0.025, 0.025), 0.1, 0.42);
      const x = spreadAcrossSky
        ? randomRange(this.width * 0.14, this.width * 0.86)
        : dir === 1
          ? -randomRange(50, 220)
          : this.width + randomRange(50, 220);
      this.fighters.push(this.createFighter(kind, x, baseY, dir));
    }
  }

  private createFighter(kind: FighterKind, x: number, y: number, dir: 1 | -1): EnemyFighter {
    const def = getLevelDefinition(this.level);
    const viewportFactor = clamp(this.width / 1280, 0.78, 1.25);
    const lvScale = Math.max(0, this.level - 1);
    const speedMult = def.enemySpeedMult;

    const speedBase =
      (kind === 'scout'
        ? randomRange(108, 148)
        : kind === 'twinblade'
          ? randomRange(138, 178)
          : kind === 'ace'
            ? randomRange(122, 158)
            : kind === 'interceptor'
              ? randomRange(76, 112)
              : kind === 'shieldship'
                ? randomRange(56, 78)
                : kind === 'bomber'
                  ? randomRange(42, 60)
                  : randomRange(52, 74)) * speedMult;

    const scale =
      kind === 'scout'
        ? 0.82
        : kind === 'twinblade'
          ? 0.96
          : kind === 'interceptor'
            ? 1.02
            : kind === 'striker'
              ? 1.26
              : kind === 'shieldship'
                ? 1.22
                : kind === 'bomber'
                  ? 1.42
                  : 1.3;

    const baseHp =
      kind === 'scout'
        ? 1
        : kind === 'interceptor'
          ? 1.3
          : kind === 'twinblade'
            ? 1.7
            : kind === 'striker'
              ? 2.6
              : kind === 'shieldship'
                ? 2.2
                : kind === 'bomber'
                  ? 3.8
                  : 4.5;

    const maxHp = Math.max(1, Math.round(baseHp * def.enemyHpMult * 2) / 2);
    const maxShieldHp =
      kind === 'shieldship'
        ? Math.max(2, Math.round(2.4 * def.enemyHpMult))
        : kind === 'ace'
          ? Math.max(1.5, Math.round(1.8 * def.enemyHpMult))
          : 0;

    const radius =
      (kind === 'scout'
        ? 17
        : kind === 'twinblade'
          ? 20
          : kind === 'interceptor'
            ? 22
            : kind === 'striker'
              ? 28
              : kind === 'shieldship'
                ? 30
                : kind === 'bomber'
                  ? 34
                  : 29) * viewportFactor;

    const waveAmp =
      (kind === 'twinblade'
        ? randomRange(24, 38)
        : kind === 'ace'
          ? randomRange(20, 32)
          : kind === 'scout'
            ? randomRange(10, 20)
            : kind === 'bomber'
              ? randomRange(4, 8)
              : randomRange(6, 14)) * Math.min(1.45, 1 + lvScale * 0.05);

    const waveFreq =
      (kind === 'twinblade'
        ? randomRange(2.1, 2.9)
        : kind === 'ace'
          ? randomRange(1.4, 2.0)
          : kind === 'scout'
            ? randomRange(1.0, 1.6)
            : kind === 'bomber'
              ? randomRange(0.38, 0.55)
              : randomRange(0.55, 1.0)) * Math.min(1.35, 1 + lvScale * 0.03);

    return {
      id: this.nextFighterId++,
      kind,
      x,
      y,
      baseY: y,
      vx: dir * speedBase * viewportFactor,
      vy: 0,
      dir,
      radius,
      scale: scale * viewportFactor,
      hp: maxHp,
      maxHp,
      shieldHp: maxShieldHp,
      maxShieldHp,
      shieldFlash: 0,
      wavePhase: Math.random() * Math.PI * 2,
      waveAmp,
      waveFreq,
      strobePhase: Math.random() * Math.PI * 2,
      hitFlash: 0,
      smokeAccum: 0,
      tilt: 0,
      dead: false,
    };
  }

  public launchMeteor(opts: {
    x: number;
    y: number;
    angleDeg?: number;
    speedKms?: number;
    massGrams?: number;
    composition?: CompositionId;
    isFragment?: boolean;
    fragmentDepth?: number;
    isUserAction?: boolean;
  }): void {
    const preset = SHOWER_PRESETS[this.activePreset];
    const comp = opts.composition ?? this.config.composition;
    const speedKms = clamp(opts.speedKms ?? this.config.entrySpeedKms, 10, 78);
    const massGrams = clamp(opts.massGrams ?? this.config.massGrams, 0.08, 600);

    // Convert angle in screen degrees (0 = right, 90 = down)
    const fallbackAngle = preset.radiantAngleDeg;
    const angleRad = ((opts.angleDeg ?? fallbackAngle) * Math.PI) / 180;

    // Visual pixel velocity scaled from real km/s (responsive and cinematic across viewport sizes)
    const viewportFactor = clamp(this.width / 1280, 0.72, 1.35);
    const speedPx = (240 + speedKms * 11.5) * viewportFactor;

    const train: SmokeTrain = {
      nodes: [],
      dead: false,
      composition: comp,
    };
    this.trains.push(train);
    if (this.trains.length > MAX_TRAINS) {
      this.trains.shift();
    }

    const altitudeKm = this.yToAltitudeKm(opts.y);
    const meteor: Meteor = {
      id: this.nextMeteorId++,
      x: opts.x,
      y: opts.y,
      prevX: opts.x,
      prevY: opts.y,
      vx: Math.cos(angleRad) * speedPx,
      vy: Math.sin(angleRad) * speedPx,
      initialSpeedKms: speedKms,
      speedKms,
      mass: massGrams,
      initialMass: massGrams,
      luminosity: opts.isFragment ? 0.95 : 0.25,
      peakLuminosity: 0,
      magnitude: 2,
      altitudeKm,
      composition: comp,
      age: 0,
      maxAge: opts.isFragment ? randomRange(0.55, 1.35) : randomRange(1.4, 3.8),
      hasFragmented: false,
      isFragment: opts.isFragment ?? false,
      fragmentDepth: opts.fragmentDepth ?? 0,
      train,
      sparkAccum: 0,
      nodeAccum: 0,
      strengthJitter: randomRange(0.72, 1.35),
      flickerPhase: Math.random() * Math.PI * 2,
      dead: false,
    };

    this.meteors.push(meteor);
    if (!opts.isFragment) {
      this.totalLaunched += 1;
      this.sound.playMeteorLaunch(massGrams, speedKms, opts.x / Math.max(1, this.width));
    }
    if (opts.isUserAction && !this.userHasLaunched) {
      this.userHasLaunched = true;
      this.callbacks.onFirstUserLaunch?.();
    }
  }

  /** Launch a staggered burst of meteors across the sky matching the active shower preset */
  public launchShowerBurst(count = 7): void {
    const preset = SHOWER_PRESETS[this.activePreset];
    for (let i = 0; i < count; i++) {
      const delayMs = i * randomRange(90, 210);
      window.setTimeout(() => {
        if (!this.canvas.isConnected) return;
        const comp =
          i === 0
            ? this.config.composition
            : preset.compositions[Math.floor(Math.random() * preset.compositions.length)];
        const fromRight = preset.radiantAngleDeg > 90;
        const x = fromRight
          ? randomRange(this.width * 0.28, this.width * 0.96)
          : randomRange(this.width * 0.04, this.width * 0.72);
        const y = randomRange(this.height * 0.04, this.height * 0.36);
        const angleDeg = preset.radiantAngleDeg + randomRange(-preset.angleSpreadDeg, preset.angleSpreadDeg);
        const mass =
          i === Math.floor(count / 2)
            ? randomRange(32, 110) // guarantee one dramatic bolide in the burst
            : this.sampleLogMass(preset.massRange[0], preset.massRange[1]);
        const speed = clamp(preset.typicalSpeedKms + randomRange(-8, 10), 18, 74);

        this.launchMeteor({
          x,
          y,
          angleDeg,
          speedKms: speed,
          massGrams: mass,
          composition: comp,
          isUserAction: true,
        });
      }, delayMs);
    }
    this.setEventLabel(`${preset.label} outburst`);
  }

  public clearSky(): void {
    this.meteors = [];
    this.trains = [];
    this.particles = [];
    this.shockwaves = [];
    this.wreckage = [];
    this.smokePuffs = [];
    this.hitRings = [];
    this.projectiles = [];
    this.flashIntensity = 0;
    this.screenShake = 0;
    this.eventLabelText = null;
    this.eventLabelTimer = 0;
    this.resetPlayerPosition();
    if (this.config.showFighters) {
      this.fighters = [];
      this.spawnFighterWave(4, true);
    }
  }

  /** Pointer interaction handlers for direct hand/cursor fighter control or slingshot aiming */
  private updatePointerTarget(clientX: number, clientY: number, pointerType: string): void {
    const rect = this.canvas.getBoundingClientRect();
    const isTouch = pointerType === 'touch';
    const rawX = clientX - rect.left;
    const rawY = clientY - rect.top - (isTouch ? 56 : 0);
    const minX = 36;
    const maxX = Math.max(minX, this.width - 36);
    const minY = Math.max(96, this.height * 0.24);
    const maxY = Math.max(minY, this.lakeTopY - 58);

    this.pointerTarget.x = clamp(rawX, minX, maxX);
    this.pointerTarget.y = clamp(rawY, minY, maxY);
    this.pointerTarget.touchOffset = isTouch;
    this.pointerTarget.active = true;
  }

  public handlePointerDown(clientX: number, clientY: number, pointerType = 'mouse'): void {
    if (this.config.showPlayerFighter) {
      this.updatePointerTarget(clientX, clientY, pointerType);
      this.pointerTarget.firing = true;
      return;
    }

    const rect = this.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = Math.min(clientY - rect.top, this.lakeTopY - 20);
    this.aim = {
      active: true,
      startX: x,
      startY: y,
      currX: x,
      currY: y,
    };
  }

  public handlePointerMove(clientX: number, clientY: number, pointerType = 'mouse'): void {
    if (this.config.showPlayerFighter) {
      if (pointerType === 'touch' && !this.pointerTarget.firing) return;
      this.updatePointerTarget(clientX, clientY, pointerType);
      return;
    }

    if (!this.aim.active) return;
    const rect = this.canvas.getBoundingClientRect();
    this.aim.currX = clientX - rect.left;
    this.aim.currY = clientY - rect.top;
  }

  public handlePointerUp(clientX: number, clientY: number): void {
    if (this.config.showPlayerFighter) {
      this.pointerTarget.firing = false;
      if (this.pointerTarget.touchOffset) {
        this.pointerTarget.active = false;
      }
      return;
    }

    if (!this.aim.active) return;
    const rect = this.canvas.getBoundingClientRect();
    const endX = clientX - rect.left;
    const endY = clientY - rect.top;
    const dx = endX - this.aim.startX;
    const dy = endY - this.aim.startY;
    const dist = Math.hypot(dx, dy);

    if (dist < 14) {
      // Check if user clicked on or near an enemy fighter to fire a clean interceptor streak straight through it
      const clickedFighter = this.findFighterNear(this.aim.startX, this.aim.startY, 54);
      if (clickedFighter && this.config.showFighters) {
        const launchOffsetX = clamp(
          clickedFighter.x + (clickedFighter.x > this.width * 0.5 ? -210 : 210),
          40,
          this.width - 40
        );
        const launchOffsetY = Math.min(this.lakeTopY - 40, clickedFighter.y + 190);
        const leadX = clickedFighter.x + clickedFighter.vx * 0.22;
        const leadY = clickedFighter.y;
        const aimAngle = (Math.atan2(leadY - launchOffsetY, leadX - launchOffsetX) * 180) / Math.PI;
        this.launchMeteor({
          x: launchOffsetX,
          y: launchOffsetY,
          angleDeg: aimAngle,
          speedKms: Math.max(this.config.entrySpeedKms, 56),
          massGrams: this.config.massGrams,
          composition: this.config.composition,
          isUserAction: true,
        });
      } else {
        // Quick click in empty sky: launch along active radiant angle
        const preset = SHOWER_PRESETS[this.activePreset];
        const angleDeg = preset.radiantAngleDeg + randomRange(-8, 8);
        this.launchMeteor({
          x: this.aim.startX,
          y: this.aim.startY,
          angleDeg,
          speedKms: this.config.entrySpeedKms,
          massGrams: this.config.massGrams,
          composition: this.config.composition,
          isUserAction: true,
        });
      }
    } else {
      // Slingshot / drag aim: launch from start point toward drag release vector
      const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
      const mappedSpeed = clamp(16 + (dist / 260) * 56, 14, 74);
      this.launchMeteor({
        x: this.aim.startX,
        y: this.aim.startY,
        angleDeg,
        speedKms: mappedSpeed,
        massGrams: this.config.massGrams,
        composition: this.config.composition,
        isUserAction: true,
      });
    }

    this.aim.active = false;
  }

  public cancelPointer(): void {
    this.aim.active = false;
    this.pointerTarget.firing = false;
    if (this.pointerTarget.touchOffset) {
      this.pointerTarget.active = false;
    }
  }

  public handlePointerLeave(): void {
    this.pointerTarget.firing = false;
    if (!this.pointerTarget.touchOffset) {
      this.pointerTarget.active = false;
    }
  }

  private setEventLabel(text: string): void {
    this.eventLabelText = text;
    this.eventLabelTimer = 2.6;
  }

  private sampleLogMass(minG: number, maxG: number): number {
    const a = Math.log(minG);
    const b = Math.log(maxG);
    return Math.exp(lerp(a, b, Math.random()));
  }

  private yToAltitudeKm(y: number): number {
    const frac = clamp(y / Math.max(1, this.horizonY), 0, 1);
    return lerp(ALT_TOP_KM, ALT_HORIZON_KM, frac);
  }

  /** Smooth harmonic upper-atmosphere wind shear field */
  private sampleWind(x: number, y: number, t: number): [number, number] {
    const strength = this.config.windStrength;
    if (strength <= 0.001) return [0, 0];
    const scale = 0.0032;
    const bandShift = Math.sin(y * 0.011 + t * 0.14) * 26;
    const curlX = Math.cos(y * scale * 2.1 + t * 0.22) * 14 + bandShift;
    const curlY = Math.sin(x * scale * 1.4 - t * 0.18) * 7;
    return [curlX * strength, curlY * strength];
  }

  private update(dt: number): void {
    this.time += dt;
    if (this.config.paused) {
      return;
    }

    // Fade ambient sky illumination flash
    this.flashIntensity *= Math.exp(-dt * 4.8);
    if (this.flashIntensity < 0.002) this.flashIntensity = 0;

    if (this.eventLabelTimer > 0) {
      this.eventLabelTimer -= dt;
      if (this.eventLabelTimer <= 0) this.eventLabelText = null;
    }
    if (this.levelBanner.timer > 0) {
      this.levelBanner.timer = Math.max(0, this.levelBanner.timer - dt);
    }

    // 1. Automatic meteor shower spawner
    if (this.config.showerRate > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        const preset = SHOWER_PRESETS[this.activePreset];
        const meanInterval = 60 / this.config.showerRate;
        // Slight Poisson-like randomness so timing feels naturally celestial
        this.spawnTimer = meanInterval * randomRange(0.45, 1.55);

        const comp = preset.compositions[Math.floor(Math.random() * preset.compositions.length)];
        const fromRight = preset.radiantAngleDeg > 90;
        const x = fromRight
          ? randomRange(this.width * 0.18, this.width * 1.02)
          : randomRange(-this.width * 0.02, this.width * 0.82);
        const y = randomRange(this.height * 0.02, this.height * 0.38);
        const angleDeg = preset.radiantAngleDeg + randomRange(-preset.angleSpreadDeg, preset.angleSpreadDeg);
        const mass = this.sampleLogMass(preset.massRange[0], preset.massRange[1]);
        const speed = clamp(preset.typicalSpeedKms + randomRange(-7, 9), 14, 74);

        this.launchMeteor({
          x,
          y,
          angleDeg,
          speedKms: speed,
          massGrams: mass,
          composition: comp,
          isUserAction: false,
        });
      }
    }

    // 2. Update meteors with atmospheric entry physics
    const gravityPx = 115 * this.config.gravityScale;
    const dragMultiplier = this.config.dragScale;
    const newFragments: Meteor[] = [];

    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      const spec = COMPOSITIONS[m.composition];
      m.prevX = m.x;
      m.prevY = m.y;
      m.age += dt;

      // Altitude & exponential mesospheric density
      m.altitudeKm = this.yToAltitudeKm(m.y);
      // Scale height ~ 7.6 km; rises steeply as meteor descends below ~95 km
      const rho = Math.exp((82 - m.altitudeKm) / 14.5) * dragMultiplier;

      const speedPx = Math.hypot(m.vx, m.vy);
      const vNorm = m.speedKms / 40; // normalized around 40 km/s

      // Ballistic drag deceleration (F_d / m ~ rho * v^2 / m^(1/3))
      const crossSectionFactor = Math.pow(Math.max(0.05, m.mass), -0.28);
      const dragDecelKms = 2.6 * rho * vNorm * vNorm * crossSectionFactor;
      m.speedKms = Math.max(4, m.speedKms - dragDecelKms * dt);

      const speedScale = speedPx > 1 ? Math.max(0.82, 1 - (dragDecelKms * dt) / Math.max(8, m.speedKms + 10)) : 1;
      m.vx *= speedScale;
      m.vy = m.vy * speedScale + gravityPx * dt;

      m.x += m.vx * dt;
      m.y += m.vy * dt;

      // Aerodynamic heating & ablation mass loss (dm/dt ~ -rho * v^3 * m^(2/3))
      const ramPressure = 0.5 * rho * vNorm * vNorm;
      const ablationLoss =
        m.initialMass * (0.14 * rho * Math.pow(vNorm, 2.3) * spec.ablationRate * dt) +
        (m.mass * 0.08 * dt);
      m.mass = Math.max(0, m.mass - Math.min(m.mass, ablationLoss * 0.9));

      // Instantaneous optical luminosity from kinetic ablation power + subtle plasma flicker
      const massGlow = Math.pow(clamp(m.initialMass, 0.1, 350), 0.34) * 0.42;
      const rawLum =
        (0.22 + rho * Math.pow(vNorm, 2.15) * 0.92) *
        massGlow *
        clamp(m.mass / Math.max(0.05, m.initialMass) * 1.45, 0, 1);

      const rampIn = clamp(m.age / 0.11, 0, 1);
      const flicker = 0.9 + 0.1 * Math.sin(m.age * 38 + m.flickerPhase);
      m.luminosity = rawLum * rampIn * flicker;
      if (m.luminosity > m.peakLuminosity) m.peakLuminosity = m.luminosity;

      // Convert luminosity to realistic apparent magnitude (+4 faint -> -8 superbolide)
      m.magnitude = clamp(2.6 - Math.log10(m.luminosity * 16 + 0.08) * 3.4, -9.5, 5.5);

      // Subtle sky illumination from bright flying bolides
      if (m.luminosity > 1.35) {
        const glowPush = clamp((m.luminosity - 1.35) * 0.055, 0, 0.14);
        if (glowPush > this.flashIntensity) {
          this.flashIntensity = glowPush;
          this.flashX = m.x / this.width;
          this.flashY = m.y / this.height;
          this.flashRgb = spec.headRgb;
        }
      }

      // Fragmentation / airburst check when ram pressure exceeds structural tensile strength
      const burstThreshold = spec.strength * (m.isFragment ? 1.55 : 0.72) * m.strengthJitter;
      const canFragment =
        this.config.fragmentation &&
        !m.hasFragmented &&
        m.fragmentDepth < 1 &&
        m.mass > 1.8 &&
        m.age > 0.16 &&
        m.y < this.lakeTopY - 60 &&
        ramPressure > burstThreshold;

      if (canFragment) {
        m.hasFragmented = true;
        this.triggerFragmentation(m, newFragments);
      }

      // Record persistent ionization trail node
      if (this.config.persistentTrails) {
        m.nodeAccum += Math.hypot(m.x - m.prevX, m.y - m.prevY);
        if (m.nodeAccum >= 5.5 || m.train.nodes.length === 0) {
          m.nodeAccum = 0;
          const massWidth = clamp(1.2 + Math.pow(m.mass, 0.28) * 1.15, 1.2, 8.5);
          m.train.nodes.push({
            x: m.x,
            y: m.y,
            vx: 0,
            vy: 0,
            age: 0,
            maxAge: (1.5 + clamp(m.initialMass / 14, 0, 2.8)) * spec.trainPersistence * (m.isFragment ? 0.55 : 1),
            width: massWidth,
            alpha: clamp(m.luminosity * 0.52, 0.08, 0.92),
            rgb: spec.trailRgb,
            hotRgb: spec.headRgb,
          });
        }
      }

      // Spawn glowing ablation spark & plasma particles continuously along traveled segment
      const segDist = Math.hypot(m.x - m.prevX, m.y - m.prevY);
      const emitDensity = clamp(0.42 + m.luminosity * 0.52, 0.25, 1.55);
      m.sparkAccum += segDist * 0.34 * emitDensity;

      const dirX = segDist > 0.01 ? (m.x - m.prevX) / segDist : 1;
      const dirY = segDist > 0.01 ? (m.y - m.prevY) / segDist : 0;
      const perpX = -dirY;
      const perpY = dirX;

      while (m.sparkAccum >= 1 && this.particles.length < MAX_PARTICLES) {
        m.sparkAccum -= 1;
        const frac = Math.random();
        const sx = lerp(m.prevX, m.x, frac);
        const sy = lerp(m.prevY, m.y, frac);

        const isEmber = Math.random() < (m.composition === 'iron' ? 0.52 : 0.28);
        const lateral = randomRange(-1, 1) * (24 + m.luminosity * 26);
        const backward = randomRange(0.08, 0.36);

        this.particles.push({
          x: sx + perpX * randomRange(-1.2, 1.2),
          y: sy + perpY * randomRange(-1.2, 1.2),
          vx: m.vx * backward + perpX * lateral,
          vy: m.vy * backward + perpY * lateral,
          age: 0,
          maxAge: isEmber ? randomRange(0.55, 1.45) : randomRange(0.18, 0.58),
          size: isEmber
            ? randomRange(1.2, 2.8) * clamp(Math.pow(m.initialMass, 0.14), 0.9, 1.8)
            : randomRange(1.4, 3.6) * clamp(Math.pow(m.initialMass, 0.15), 0.85, 1.75),
          drag: isEmber ? randomRange(2.4, 3.8) : randomRange(3.2, 5.2),
          gravityFactor: isEmber ? randomRange(0.65, 1.2) : randomRange(0.15, 0.45),
          intensity: clamp(m.luminosity * 0.72, 0.22, 1.45),
          kind: isEmber ? 'ember' : Math.random() < 0.3 ? 'plasma' : 'spark',
          composition: m.composition,
          seed: Math.random() * 100,
        });
      }

      // Collision check against patrolling enemy fighters (segment-to-circle prevents fast-meteor tunneling)
      let hitDestroyedMeteor = false;
      if (this.config.showFighters && this.fighters.length > 0) {
        for (let fi = this.fighters.length - 1; fi >= 0; fi--) {
          const f = this.fighters[fi];
          if (f.dead) continue;
          const dSq = distToSegmentSq(f.x, f.y, m.prevX, m.prevY, m.x, m.y);
          const hitRadius = f.radius + clamp(Math.pow(m.mass, 0.2) * 3.2, 4, 14);
          if (dSq <= hitRadius * hitRadius) {
            this.handleMeteorHitFighter(m, f);
            // Lighter meteors shatter on impact; massive bolides punch straight through
            if (m.mass < 38 || m.isFragment) {
              hitDestroyedMeteor = true;
              break;
            }
          }
        }
      }

      // Fade/kill criteria: exhausted mass, out of frame, crossed alpine lake horizon, maxAge, or armor impact
      const outOfBounds =
        m.x < -140 ||
        m.x > this.width + 140 ||
        m.y < -140 ||
        m.y > this.lakeTopY + 12;
      if (
        hitDestroyedMeteor ||
        outOfBounds ||
        m.mass <= 0.04 ||
        m.age >= m.maxAge ||
        (m.age > 0.3 && m.luminosity < 0.045)
      ) {
        m.dead = true;
        m.train.dead = true;
        this.meteors.splice(i, 1);
      }
    }

    if (newFragments.length > 0) {
      this.meteors.push(...newFragments);
    }

    // 2b. Update patrolling enemy fighters & player jet + projectiles
    if (this.screenShake > 0.01) {
      this.screenShake *= Math.exp(-dt * 12);
    } else {
      this.screenShake = 0;
    }

    if (this.config.showPlayerFighter) {
      this.updatePlayerFighter(dt);
    }
    if (this.config.showFighters) {
      this.updateFighters(dt, gravityPx);
    }
    this.updateProjectiles(dt);
    this.updateWreckageAndSmoke(dt, gravityPx);
    if (this.lightningCooldown > 0) {
      this.lightningCooldown = Math.max(0, this.lightningCooldown - dt);
    }
    for (let i = this.lightningBolts.length - 1; i >= 0; i--) {
      this.lightningBolts[i].age += dt;
      if (this.lightningBolts[i].age >= this.lightningBolts[i].maxAge) {
        this.lightningBolts.splice(i, 1);
      }
    }

    // 3. Update wind-sheared smoke/ionization trains
    for (let i = this.trains.length - 1; i >= 0; i--) {
      const tr = this.trains[i];
      let aliveNodes = 0;
      for (let j = tr.nodes.length - 1; j >= 0; j--) {
        const node = tr.nodes[j];
        node.age += dt;
        if (node.age >= node.maxAge) {
          tr.nodes.splice(j, 1);
          continue;
        }
        aliveNodes += 1;
        const [wx, wy] = this.sampleWind(node.x, node.y, this.time);
        // Smooth organic diffusion + wind drift as train ages
        const ageNorm = node.age / node.maxAge;
        node.x += wx * dt * (0.28 + ageNorm * 0.85);
        node.y += wy * dt * (0.28 + ageNorm * 0.85);
      }
      if (tr.dead && aliveNodes === 0) {
        this.trains.splice(i, 1);
      }
    }

    // 4. Update glowing ablation particles (drag + gravity + upper wind)
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.particles.splice(i, 1);
        continue;
      }

      const dragFactor = Math.exp(-p.drag * dt);
      p.vx *= dragFactor;
      p.vy = p.vy * dragFactor + gravityPx * p.gravityFactor * dt;

      const [wx, wy] = this.sampleWind(p.x, p.y, this.time);
      p.x += (p.vx + wx * 0.35) * dt;
      p.y += (p.vy + wy * 0.35) * dt;

      if (p.y > this.lakeTopY + 4) {
        this.particles.splice(i, 1);
      }
    }

    // 5. Update airburst shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.age += dt;
      if (sw.age >= sw.maxAge) {
        this.shockwaves.splice(i, 1);
      }
    }

    // 6. Emit throttled live telemetry to React (~12Hz)
    this.telemetryTimer += dt;
    if (this.telemetryTimer >= 0.085) {
      this.telemetryTimer = 0;
      this.emitTelemetry();
    }
  }

  private triggerFragmentation(parent: Meteor, outFragments: Meteor[]): void {
    const spec = COMPOSITIONS[parent.composition];
    const power = clamp(Math.log10(parent.mass + 2) * 0.55, 0.35, 1.35);

    // Sky illumination flash
    this.flashIntensity = Math.max(this.flashIntensity, clamp(0.28 + power * 0.34, 0.25, 0.62));
    this.flashX = parent.x / this.width;
    this.flashY = parent.y / this.height;
    this.flashRgb = spec.headRgb;

    // Shockwave ring + diffraction burst
    this.shockwaves.push({
      x: parent.x,
      y: parent.y,
      age: 0,
      maxAge: 0.48 + power * 0.28,
      maxRadius: 68 + power * 105,
      intensity: clamp(0.8 + power * 0.45, 0.65, 1.4),
      composition: parent.composition,
    });

    // Radial explosion spark shower
    const burstCount = Math.min(95, Math.floor(34 + power * 48));
    for (let i = 0; i < burstCount && this.particles.length < MAX_PARTICLES; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = randomRange(45, 220) * (0.65 + power * 0.45);
      this.particles.push({
        x: parent.x,
        y: parent.y,
        vx: parent.vx * 0.28 + Math.cos(ang) * spd,
        vy: parent.vy * 0.28 + Math.sin(ang) * spd,
        age: 0,
        maxAge: randomRange(0.42, 1.25),
        size: randomRange(1.8, 4.4) * (0.8 + power * 0.35),
        drag: randomRange(2.1, 3.8),
        gravityFactor: randomRange(0.45, 1.0),
        intensity: clamp(1.0 + power * 0.35, 0.8, 1.6),
        kind: i % 3 === 0 ? 'ember' : 'spark',
        composition: parent.composition,
        seed: Math.random() * 100,
      });
    }

    // Spawn 3 to 5 glowing ballistic sub-fragments fanning outward
    const fragCount = parent.mass > 45 ? 5 : parent.mass > 14 ? 4 : 3;
    const baseAngle = Math.atan2(parent.vy, parent.vx);
    const parentSpeed = Math.hypot(parent.vx, parent.vy);
    const fragMassBase = (parent.mass * 0.72) / fragCount;

    for (let f = 0; f < fragCount; f++) {
      const spread = ((f - (fragCount - 1) / 2) / Math.max(1, fragCount - 1)) * 0.22 + randomRange(-0.04, 0.04);
      const fragSpeed = parentSpeed * randomRange(0.84, 1.06);
      const fragTrain: SmokeTrain = {
        nodes: [],
        dead: false,
        composition: parent.composition,
      };
      this.trains.push(fragTrain);

      outFragments.push({
        id: this.nextMeteorId++,
        x: parent.x,
        y: parent.y,
        prevX: parent.x,
        prevY: parent.y,
        vx: Math.cos(baseAngle + spread) * fragSpeed,
        vy: Math.sin(baseAngle + spread) * fragSpeed,
        initialSpeedKms: parent.speedKms * randomRange(0.88, 1.02),
        speedKms: parent.speedKms * randomRange(0.86, 1.02),
        mass: Math.max(0.25, fragMassBase * randomRange(0.65, 1.35)),
        initialMass: Math.max(0.25, fragMassBase * 1.2),
        luminosity: clamp(parent.luminosity * 0.88, 0.5, 2.2),
        peakLuminosity: parent.luminosity * 0.88,
        magnitude: parent.magnitude + 0.8,
        altitudeKm: parent.altitudeKm,
        composition: parent.composition,
        age: 0,
        maxAge: randomRange(0.45, 1.25),
        hasFragmented: true,
        isFragment: true,
        fragmentDepth: parent.fragmentDepth + 1,
        train: fragTrain,
        sparkAccum: 0,
        nodeAccum: 0,
        strengthJitter: 1.4,
        flickerPhase: Math.random() * Math.PI * 2,
        dead: false,
      });
    }

    // Reduce parent mass noticeably so it dims into the main trailing chunk
    parent.mass *= 0.28;
    parent.luminosity *= 1.35;
    this.sound.playAirburst(power, parent.x / Math.max(1, this.width));
    this.setEventLabel(`Airburst at ${parent.altitudeKm.toFixed(0)} km`);
  }

  private findFighterNear(x: number, y: number, pad: number): EnemyFighter | null {
    let best: EnemyFighter | null = null;
    let bestDistSq = Infinity;
    for (const f of this.fighters) {
      if (f.dead) continue;
      const r = f.radius + pad;
      const dx = f.x - x;
      const dy = f.y - y;
      const dSq = dx * dx + dy * dy;
      if (dSq <= r * r && dSq < bestDistSq) {
        bestDistSq = dSq;
        best = f;
      }
    }
    return best;
  }

  private updateFighters(dt: number, gravityPx: number): void {
    const levelDef = getLevelDefinition(this.level);
    // Squadron size scales cleanly per level stage
    const targetCount = levelDef.maxFighters;
    if (this.fighters.length < targetCount) {
      this.fighterSpawnTimer -= dt;
      if (this.fighterSpawnTimer <= 0) {
        this.fighterSpawnTimer = Math.max(0.7, randomRange(1.4, 2.4) / levelDef.fireRateMult);
        const batch = this.fighters.length <= 2 ? 2 : 1;
        this.spawnFighterWave(batch, false);
      }
    }

    for (let i = this.fighters.length - 1; i >= 0; i--) {
      const f = this.fighters[i];
      if (f.dead) {
        this.fighters.splice(i, 1);
        continue;
      }

      const prevY = f.y;
      f.x += f.vx * dt;
      const harmonic =
        f.kind === 'ace'
          ? Math.sin(this.time * f.waveFreq + f.wavePhase) * f.waveAmp +
            Math.cos(this.time * f.waveFreq * 2.1 + f.wavePhase) * (f.waveAmp * 0.35)
          : f.kind === 'twinblade'
            ? Math.sin(this.time * f.waveFreq + f.wavePhase) * f.waveAmp +
              Math.sin(this.time * f.waveFreq * 2.3) * 8
            : Math.sin(this.time * f.waveFreq + f.wavePhase) * f.waveAmp;
      const waveY = clamp(f.baseY + harmonic, this.height * 0.08, this.height * 0.48);
      f.y = lerp(f.y, waveY, Math.min(1, dt * (f.kind === 'twinblade' ? 7.2 : 4.5)));
      f.vy = (f.y - prevY) / Math.max(0.001, dt);
      f.tilt = clamp(f.vy * 0.0032 * f.dir, -0.26, 0.26);

      if (f.hitFlash > 0) {
        f.hitFlash = Math.max(0, f.hitFlash - dt * 5.2);
      }
      if (f.shieldFlash > 0) {
        f.shieldFlash = Math.max(0, f.shieldFlash - dt * 4.4);
      }

      // Wrap fighters smoothly around edges so they keep patrolling across the top sky
      const margin = 180;
      if (f.dir === 1 && f.x > this.width + margin) {
        f.x = -margin * 0.7;
        f.baseY = this.height * randomRange(0.1, 0.4);
        f.y = f.baseY;
      } else if (f.dir === -1 && f.x < -margin) {
        f.x = this.width + margin * 0.7;
        f.baseY = this.height * randomRange(0.1, 0.4);
        f.y = f.baseY;
      }

      // Subtle glowing contrail / jet exhaust embers
      if (Math.random() < dt * (f.kind === 'scout' ? 18 : 12) && this.particles.length < MAX_PARTICLES) {
        const exhaustX = f.x - f.dir * 20 * f.scale;
        const exhaustY = f.y + randomRange(-2, 2) * f.scale;
        this.particles.push({
          x: exhaustX,
          y: exhaustY,
          vx: -f.dir * randomRange(55, 95) + f.vx * 0.15,
          vy: randomRange(-12, 12),
          age: 0,
          maxAge: randomRange(0.16, 0.34),
          size: randomRange(1.2, 2.2) * f.scale,
          drag: 3.4,
          gravityFactor: 0.02,
          intensity: 0.55,
          kind: Math.random() < 0.35 ? 'ember' : 'spark',
          composition: 'sodium',
          seed: Math.random() * 100,
        });
      }

      // If wounded (heavy striker at 1 HP), trail dark smoke and burning sparks
      if (f.hp < f.maxHp) {
        f.smokeAccum += dt;
        if (f.smokeAccum >= 0.045) {
          f.smokeAccum = 0;
          if (this.smokePuffs.length < MAX_SMOKE_PUFFS) {
            this.smokePuffs.push({
              x: f.x - f.dir * 8 * f.scale + randomRange(-3, 3),
              y: f.y + randomRange(-3, 3),
              vx: -f.vx * 0.15 + randomRange(-10, 10),
              vy: randomRange(-18, -4),
              radius: randomRange(4, 7.5) * f.scale,
              age: 0,
              maxAge: randomRange(0.85, 1.45),
              alpha: 0.42,
              hot: 0.7,
            });
          }
          if (this.particles.length < MAX_PARTICLES) {
            this.particles.push({
              x: f.x - f.dir * 6 * f.scale,
              y: f.y,
              vx: -f.vx * 0.25 + randomRange(-26, 26),
              vy: randomRange(-28, 12) + gravityPx * 0.08,
              age: 0,
              maxAge: randomRange(0.32, 0.72),
              size: randomRange(1.5, 2.8),
              drag: 2.2,
              gravityFactor: 0.6,
              intensity: 0.95,
              kind: 'ember',
              composition: 'iron',
              seed: Math.random() * 100,
            });
          }
        }
      }
    }

    // Escalating downward plasma fire with distinct attack signatures per enemy class
    if (this.config.showPlayerFighter && this.player.respawnTimer <= 0) {
      this.enemyFireTimer -= dt;
      if (this.enemyFireTimer <= 0 && this.fighters.length > 0) {
        this.enemyFireTimer = randomRange(1.0, 1.95) / levelDef.fireRateMult;
        const shooter = this.fighters[Math.floor(Math.random() * this.fighters.length)];
        if (shooter && shooter.x > 60 && shooter.x < this.width - 60) {
          const scatter = Math.max(16, 62 - (this.level - 1) * 6);
          const aimX = this.player.x - shooter.x + randomRange(-scatter, scatter);
          const aimY = Math.max(80, this.player.y - shooter.y);
          const baseAng = Math.atan2(aimY, aimX);
          const mult = Math.min(1.45, levelDef.enemySpeedMult);

          let offsets: number[] = [0];
          let speed = 410 * mult;
          let style: 'bolt' | 'orb' = 'bolt';
          let colorRgb: [number, number, number] = [255, 86, 108];

          if (shooter.kind === 'striker') {
            offsets = this.level >= 5 ? [-0.16, 0, 0.16] : [-0.09, 0.09];
            speed = 355 * mult;
            colorRgb = [255, 112, 86];
          } else if (shooter.kind === 'twinblade') {
            offsets = [-0.055, 0.055];
            speed = 465 * mult;
            colorRgb = [251, 191, 36];
          } else if (shooter.kind === 'shieldship') {
            offsets = [-0.22, 0, 0.22];
            speed = 330 * mult;
            colorRgb = [244, 63, 94];
          } else if (shooter.kind === 'bomber') {
            offsets = [-0.34, -0.11, 0.11, 0.34];
            speed = 235 * mult;
            style = 'orb';
            colorRgb = [192, 132, 252];
          } else if (shooter.kind === 'ace') {
            offsets = [-0.34, -0.17, 0, 0.17, 0.34];
            speed = 395 * mult;
            colorRgb = [253, 224, 71];
          }

          for (const offset of offsets) {
            const ang = baseAng + offset;
            this.projectiles.push({
              from: 'enemy',
              x: shooter.x,
              y: shooter.y + 12,
              prevX: shooter.x,
              prevY: shooter.y + 12,
              vx: Math.cos(ang) * speed,
              vy: Math.sin(ang) * speed,
              age: 0,
              maxAge: style === 'orb' ? 3.8 : 2.6,
              composition: 'iron',
              damage: 1,
              style,
              colorRgb,
            });
          }
        }
      }
    }
  }

  private updatePlayerFighter(dt: number): void {
    const p = this.player;
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt * 5.2);
    if (p.muzzleFlash > 0) p.muzzleFlash = Math.max(0, p.muzzleFlash - dt * 11);
    if (p.fireCooldown > 0) p.fireCooldown -= dt;

    if (p.respawnTimer > 0) {
      p.respawnTimer -= dt;
      if (p.respawnTimer <= 0) {
        this.resetPlayerPosition();
        this.setEventLabel('Fighter relaunched');
      }
      return;
    }

    // Passive shield regeneration upgrade
    if (this.upgrades.regen > 1 && p.hp < p.maxHp) {
      this.timeSinceHit += dt;
      const regenDelay = [999, 8.5, 6.2, 4.4, 2.9][Math.min(4, this.upgrades.regen - 1)];
      if (this.timeSinceHit >= regenDelay) {
        this.timeSinceHit = 0;
        p.hp = Math.min(p.maxHp, p.hp + 1);
        this.hitRings.push({
          x: p.x,
          y: p.y,
          age: 0,
          maxAge: 0.45,
          radius: p.radius * 1.9,
          destroyed: false,
        });
        this.floatingLabels.push({
          x: p.x,
          y: p.y - 24,
          vy: -28,
          text: '+1 Shield',
          age: 0,
          maxAge: 0.9,
          color: '#7dd3fc',
        });
      }
    }

    const input = this.playerInput;
    const engineMult = 1 + (this.upgrades.engines - 1) * 0.18;
    const isFiring = input.fire || this.pointerTarget.firing;
    let isBoosting = input.boost;
    let moveMag = 0;

    if (this.pointerTarget.active) {
      // Direct hand/pointer tracking with smooth spring-velocity damping
      const dx = this.pointerTarget.x - p.x;
      const dy = this.pointerTarget.y - p.y;
      const dist = Math.hypot(dx, dy);
      const followGain = 11.5 * Math.pow(engineMult, 0.55);
      const maxFollowSpeed = 760 * engineMult * (input.boost ? 1.35 : 1.0);
      let targetVx = dx * followGain;
      let targetVy = dy * followGain;
      const targetSpd = Math.hypot(targetVx, targetVy);
      if (targetSpd > maxFollowSpeed) {
        targetVx = (targetVx / targetSpd) * maxFollowSpeed;
        targetVy = (targetVy / targetSpd) * maxFollowSpeed;
      }

      const blend = 1 - Math.exp(-18 * dt);
      p.vx = lerp(p.vx, targetVx, blend);
      p.vy = lerp(p.vy, targetVy, blend);
      moveMag = clamp(dist / 85, 0, 1);
      if (targetSpd > 340 * engineMult) {
        isBoosting = true;
      }
    } else {
      let ix = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      let iy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
      moveMag = Math.hypot(ix, iy);
      if (moveMag > 1) {
        ix /= moveMag;
        iy /= moveMag;
      }

      const boostMult = input.boost ? 1.52 : 1.0;
      const accel = 1950 * engineMult * boostMult;
      const drag = Math.exp(-5.4 * dt);

      p.vx = (p.vx + ix * accel * dt) * drag;
      p.vy = (p.vy + iy * accel * dt) * drag;

      const maxSpeed = 420 * engineMult * boostMult;
      const speed = Math.hypot(p.vx, p.vy);
      if (speed > maxSpeed) {
        p.vx = (p.vx / speed) * maxSpeed;
        p.vy = (p.vy / speed) * maxSpeed;
      }
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Keep player fighter gracefully inside navigable night sky above mountain ridge
    const minX = 36;
    const maxX = this.width - 36;
    const minY = Math.max(96, this.height * 0.24);
    const maxY = this.lakeTopY - 58;
    if (p.x < minX) {
      p.x = minX;
      p.vx = Math.max(0, p.vx);
    } else if (p.x > maxX) {
      p.x = maxX;
      p.vx = Math.min(0, p.vx);
    }
    if (p.y < minY) {
      p.y = minY;
      p.vy = Math.max(0, p.vy);
    } else if (p.y > maxY) {
      p.y = maxY;
      p.vy = Math.min(0, p.vy);
    }

    // Dynamic roll/bank animation when strafing horizontally
    const targetBank = clamp(p.vx / (360 * engineMult), -1, 1);
    p.bank = lerp(p.bank, targetBank, Math.min(1, dt * 12));

    const upwardVel = Math.max(0, -p.vy);
    const targetThrust =
      (isBoosting ? 1.32 : upwardVel > 120 ? 0.92 : moveMag > 0.1 ? 0.65 : 0.38) *
      (1 + (this.upgrades.engines - 1) * 0.1);
    p.thrustLevel = lerp(p.thrustLevel, targetThrust, Math.min(1, dt * 10));

    // Glowing afterburner thruster sparks
    p.sparkAccum += dt * (isBoosting ? 56 : 24) * (1 + (this.upgrades.engines - 1) * 0.15);
    while (p.sparkAccum >= 1 && this.particles.length < MAX_PARTICLES) {
      p.sparkAccum -= 1;
      const side = Math.random() < 0.5 ? -6.5 : 6.5;
      this.particles.push({
        x: p.x + side * (1 - Math.abs(p.bank) * 0.2),
        y: p.y + 20,
        vx: p.vx * 0.15 + randomRange(-18, 18),
        vy: randomRange(110, isBoosting ? 290 : 195) * (1 + (this.upgrades.engines - 1) * 0.08),
        age: 0,
        maxAge: randomRange(0.14, 0.28),
        size: randomRange(1.1, isBoosting ? 2.6 : 1.9),
        drag: 3.8,
        gravityFactor: 0.05,
        intensity: isBoosting ? 1.15 : 0.72,
        kind: 'spark',
        composition: this.config.composition,
        seed: Math.random() * 100,
      });
    }

    // Passive auto-lightning discharge while firing once Lightning Strike reaches Lv 3+
    if (isFiring && this.upgrades.lightning >= 3 && this.lightningCooldown <= 0 && this.fighters.length > 0) {
      this.triggerLightningStrike();
    }

    // Upgraded starlight plasma cannon volleys
    if (isFiring && p.fireCooldown <= 0) {
      const baseCd = [0.14, 0.116, 0.096, 0.08, 0.067][Math.min(4, this.upgrades.fireRate - 1)];
      p.fireCooldown = isBoosting ? baseCd * 0.85 : baseCd;
      p.muzzleSide = p.muzzleSide === 1 ? -1 : 1;
      p.muzzleFlash = 1;

      const boltDamage = [1.0, 1.6, 2.3, 3.2, 4.4][Math.min(4, this.upgrades.damage - 1)];
      const shotSpeed = 860 + (this.upgrades.damage - 1) * 40;
      const bankX = 1 - Math.abs(p.bank) * 0.24;

      const spawnBolt = (offsetX: number, offsetY: number, angleOffsetRad = 0) => {
        this.projectiles.push({
          from: 'player',
          x: p.x + offsetX * bankX,
          y: p.y + offsetY,
          prevX: p.x + offsetX * bankX,
          prevY: p.y + offsetY,
          vx: p.vx * 0.14 + Math.sin(angleOffsetRad) * shotSpeed,
          vy: -Math.cos(angleOffsetRad) * shotSpeed,
          age: 0,
          maxAge: 1.4,
          composition: this.config.composition,
          damage: boltDamage,
        });
      };

      const cannonLv = this.upgrades.cannons;
      if (cannonLv === 1) {
        spawnBolt(p.muzzleSide * 15, -6, randomRange(-0.015, 0.015));
      } else if (cannonLv === 2) {
        spawnBolt(p.muzzleSide * 14, -8, randomRange(-0.01, 0.01));
        if (Math.random() < 0.35) {
          spawnBolt(-p.muzzleSide * 14, -8, randomRange(-0.01, 0.01));
        }
      } else if (cannonLv === 3) {
        // Dual simultaneous cannons
        spawnBolt(-14, -6, -0.012);
        spawnBolt(14, -6, 0.012);
      } else if (cannonLv === 4) {
        // Triple spread volley
        spawnBolt(0, -18, 0);
        spawnBolt(-16, -5, -0.085);
        spawnBolt(16, -5, 0.085);
      } else {
        // Quad heavy starlight array
        spawnBolt(-8, -14, -0.018);
        spawnBolt(8, -14, 0.018);
        spawnBolt(-19, -3, -0.115);
        spawnBolt(19, -3, 0.115);
      }

      this.sound.playPlayerShot(p.x / Math.max(1, this.width));

      if (!this.userHasLaunched) {
        this.userHasLaunched = true;
        this.callbacks.onFirstUserLaunch?.();
      }
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const b = this.projectiles[i];
      b.prevX = b.x;
      b.prevY = b.y;
      b.age += dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      if (
        b.age >= b.maxAge ||
        b.x < -60 ||
        b.x > this.width + 60 ||
        b.y < -60 ||
        b.y > this.lakeTopY + 12
      ) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (b.from === 'player') {
        // Tiny glowing plasma wake behind player bolts
        if (Math.random() < dt * 45 && this.particles.length < MAX_PARTICLES) {
          this.particles.push({
            x: b.x,
            y: b.y + 4,
            vx: randomRange(-16, 16),
            vy: randomRange(10, 48),
            age: 0,
            maxAge: randomRange(0.1, 0.2),
            size: randomRange(1.0, 1.8),
            drag: 4.0,
            gravityFactor: 0,
            intensity: 0.68,
            kind: 'spark',
            composition: b.composition,
            seed: Math.random() * 100,
          });
        }

        // Hit check against patrolling enemy fighters
        let consumed = false;
        for (let fi = this.fighters.length - 1; fi >= 0; fi--) {
          const f = this.fighters[fi];
          if (f.dead) continue;
          const dSq = distToSegmentSq(f.x, f.y, b.prevX, b.prevY, b.x, b.y);
          const hitR = f.radius + 7;
          if (dSq <= hitR * hitR) {
            this.handleProjectileHitFighter(b, f);
            consumed = true;
            break;
          }
        }
        if (consumed) {
          this.projectiles.splice(i, 1);
        }
      } else if (this.config.showPlayerFighter && this.player.respawnTimer <= 0 && this.player.invulnTimer <= 0) {
        const dSq = distToSegmentSq(this.player.x, this.player.y, b.prevX, b.prevY, b.x, b.y);
        const hitR = this.player.radius + (b.style === 'orb' ? 7 : 4);
        if (dSq <= hitR * hitR) {
          this.handleEnemyHitPlayer(b);
          this.projectiles.splice(i, 1);
        }
      }
    }
  }

  private handleProjectileHitFighter(bolt: Projectile, fighter: EnemyFighter): void {
    const fakeMeteor: Meteor = {
      id: -1,
      x: bolt.x,
      y: bolt.y,
      prevX: bolt.prevX,
      prevY: bolt.prevY,
      vx: bolt.vx,
      vy: bolt.vy,
      initialSpeedKms: 60,
      speedKms: 60,
      mass: 8,
      initialMass: 8,
      luminosity: 1.2,
      peakLuminosity: 1.2,
      magnitude: -3,
      altitudeKm: this.yToAltitudeKm(bolt.y),
      composition: bolt.composition,
      age: 0,
      maxAge: 1,
      hasFragmented: false,
      isFragment: false,
      fragmentDepth: 0,
      train: { nodes: [], dead: true, composition: bolt.composition },
      sparkAccum: 0,
      nodeAccum: 0,
      strengthJitter: 1,
      flickerPhase: 0,
      dead: false,
    };
    this.handleMeteorHitFighter(fakeMeteor, fighter, bolt.damage);
    if (fighter.dead) {
      this.screenShake = Math.max(this.screenShake, 5.5);
    } else {
      this.screenShake = Math.max(this.screenShake, 2.5);
    }
  }

  private handleEnemyHitPlayer(bolt: Projectile): void {
    const p = this.player;
    p.hp -= bolt.damage;
    p.hitFlash = 1;
    p.invulnTimer = 1.15;
    this.timeSinceHit = 0;
    this.screenShake = Math.max(this.screenShake, 7.5);
    this.sound.playPlayerHit(p.x / Math.max(1, this.width));

    this.hitRings.push({
      x: p.x,
      y: p.y,
      age: 0,
      maxAge: 0.36,
      radius: p.radius * 1.9,
      destroyed: p.hp <= 0,
    });

    for (let i = 0; i < 24 && this.particles.length < MAX_PARTICLES; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = randomRange(45, 195);
      this.particles.push({
        x: p.x,
        y: p.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        age: 0,
        maxAge: randomRange(0.28, 0.72),
        size: randomRange(1.4, 3.0),
        drag: 2.5,
        gravityFactor: 0.4,
        intensity: 1.15,
        kind: i % 2 === 0 ? 'spark' : 'ember',
        composition: p.hp <= 0 ? 'iron' : this.config.composition,
        seed: Math.random() * 100,
      });
    }

    if (p.hp <= 0) {
      p.respawnTimer = 1.4;
      this.flashIntensity = Math.max(this.flashIntensity, 0.42);
      this.flashX = p.x / Math.max(1, this.width);
      this.flashY = p.y / Math.max(1, this.height);
      this.flashRgb = [255, 180, 120];
      this.sound.playFighterExplosion(0.95, p.x / Math.max(1, this.width));
      this.setEventLabel('Fighter down — relaunching');
    } else {
      this.setEventLabel(`Shields ${p.hp}/${p.maxHp}`);
    }
  }

  private handleMeteorHitFighter(
    meteor: Meteor,
    fighter: EnemyFighter,
    damageOverride?: number
  ): void {
    const damage = damageOverride ?? (meteor.mass >= 40 ? 4 : meteor.mass >= 20 ? 2.5 : 1.5);

    // Shielded enemies (Aegis corvette, Solar Ace) absorb damage with energy barrier first
    if (fighter.shieldHp > 0) {
      const absorbed = Math.min(fighter.shieldHp, damage);
      fighter.shieldHp -= absorbed;
      fighter.shieldFlash = 1;
      const overflow = damage - absorbed;
      if (overflow > 0) {
        fighter.hp -= overflow;
        fighter.hitFlash = 1;
      }

      if (fighter.shieldHp <= 0) {
        // Dramatic shield shatter burst
        this.sound.playFighterHit(fighter.x / Math.max(1, this.width));
        this.hitRings.push({
          x: fighter.x,
          y: fighter.y,
          age: 0,
          maxAge: 0.42,
          radius: fighter.radius * 1.9,
          destroyed: false,
        });
        for (let i = 0; i < 20 && this.particles.length < MAX_PARTICLES; i++) {
          const ang = (i / 20) * Math.PI * 2;
          const spd = randomRange(90, 210);
          this.particles.push({
            x: fighter.x + Math.cos(ang) * fighter.radius * 0.9,
            y: fighter.y + Math.sin(ang) * fighter.radius * 0.9,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            age: 0,
            maxAge: randomRange(0.28, 0.56),
            size: randomRange(1.6, 3.0),
            drag: 2.8,
            gravityFactor: 0.1,
            intensity: 1.25,
            kind: 'spark',
            composition: fighter.kind === 'ace' ? 'sodium' : 'calcium',
            seed: Math.random() * 100,
          });
        }
        this.floatingLabels.push({
          x: fighter.x,
          y: fighter.y - 24,
          vy: -26,
          text: 'Shield broken',
          age: 0,
          maxAge: 0.75,
          color: fighter.kind === 'ace' ? '#fde047' : '#fda4af',
        });
      } else {
        this.sound.playFighterHit(fighter.x / Math.max(1, this.width));
        this.hitRings.push({
          x: fighter.x,
          y: fighter.y,
          age: 0,
          maxAge: 0.28,
          radius: fighter.radius * 1.45,
          destroyed: false,
        });
        return;
      }
    } else {
      fighter.hp -= damage;
      fighter.hitFlash = 1;
    }

    // Slight kinetic knockback impulse from meteor strike
    fighter.y += clamp(meteor.vy * 0.015, -14, 14);

    if (fighter.hp > 0) {
      // Armor glanced / striker wounded
      this.sound.playFighterHit(fighter.x / Math.max(1, this.width));
      this.hitRings.push({
        x: fighter.x,
        y: fighter.y,
        age: 0,
        maxAge: 0.32,
        radius: fighter.radius * 1.4,
        destroyed: false,
      });

      for (let i = 0; i < 24 && this.particles.length < MAX_PARTICLES; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = randomRange(50, 180);
        this.particles.push({
          x: fighter.x,
          y: fighter.y,
          vx: fighter.vx * 0.3 + Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          age: 0,
          maxAge: randomRange(0.28, 0.75),
          size: randomRange(1.5, 3.2),
          drag: 2.4,
          gravityFactor: 0.55,
          intensity: 1.1,
          kind: i % 2 === 0 ? 'ember' : 'spark',
          composition: 'iron',
          seed: Math.random() * 100,
        });
      }
      const dmgName =
        fighter.kind === 'bomber'
          ? 'Bomber damaged'
          : fighter.kind === 'shieldship'
            ? 'Corvette damaged'
            : fighter.kind === 'ace'
              ? 'Ace damaged'
              : 'Target damaged';
      this.setEventLabel(dmgName);
      return;
    }

    // Destroyed! Trigger spectacular glowing aerial detonation
    fighter.dead = true;
    this.fightersDestroyed += 1;
    const scale = fighter.scale;

    this.flashIntensity = Math.max(this.flashIntensity, clamp(0.32 + scale * 0.16, 0.32, 0.58));
    this.flashX = fighter.x / Math.max(1, this.width);
    this.flashY = fighter.y / Math.max(1, this.height);
    this.flashRgb = [255, 198, 128];

    this.shockwaves.push({
      x: fighter.x,
      y: fighter.y,
      age: 0,
      maxAge: 0.56,
      maxRadius: 82 * scale,
      intensity: 1.25,
      composition: 'iron',
    });

    this.hitRings.push({
      x: fighter.x,
      y: fighter.y,
      age: 0,
      maxAge: 0.44,
      radius: fighter.radius * 2.1,
      destroyed: true,
    });

    // Core hot fireball & metallic sparks
    const sparkCount = Math.floor(54 * scale);
    for (let i = 0; i < sparkCount && this.particles.length < MAX_PARTICLES; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = randomRange(40, 265) * scale;
      const isEmber = i % 3 !== 0;
      this.particles.push({
        x: fighter.x + randomRange(-6, 6),
        y: fighter.y + randomRange(-6, 6),
        vx: fighter.vx * 0.25 + meteor.vx * 0.08 + Math.cos(ang) * spd,
        vy: meteor.vy * 0.08 + Math.sin(ang) * spd,
        age: 0,
        maxAge: randomRange(0.45, 1.45),
        size: randomRange(1.8, 4.6) * clamp(scale, 0.85, 1.35),
        drag: isEmber ? randomRange(1.9, 3.2) : randomRange(2.8, 4.6),
        gravityFactor: isEmber ? randomRange(0.55, 1.1) : randomRange(0.15, 0.45),
        intensity: randomRange(0.95, 1.5),
        kind: isEmber ? 'ember' : 'spark',
        composition: i % 5 === 0 ? meteor.composition : 'iron',
        seed: Math.random() * 100,
      });
    }

    // Thick glowing explosion smoke puffs
    for (let s = 0; s < 10 && this.smokePuffs.length < MAX_SMOKE_PUFFS; s++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = randomRange(12, 58);
      this.smokePuffs.push({
        x: fighter.x + randomRange(-6, 6),
        y: fighter.y + randomRange(-6, 6),
        vx: fighter.vx * 0.12 + Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 8,
        radius: randomRange(7, 16) * scale,
        age: 0,
        maxAge: randomRange(1.1, 2.2),
        alpha: randomRange(0.32, 0.55),
        hot: 1.0,
      });
    }

    // Tumbling burning wreckage chunks
    const shapes: Array<Wreckage['shape']> = ['wing', 'fuselage', 'tail', 'wing'];
    for (let w = 0; w < 4; w++) {
      const ang = randomRange(0, Math.PI * 2);
      const spd = randomRange(55, 155);
      this.wreckage.push({
        x: fighter.x + randomRange(-5, 5),
        y: fighter.y + randomRange(-5, 5),
        vx: fighter.vx * 0.35 + meteor.vx * 0.1 + Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        angle: randomRange(0, Math.PI * 2),
        spin: randomRange(-8, 8),
        size: randomRange(7, 13) * scale,
        age: 0,
        maxAge: randomRange(1.6, 3.1),
        smokeAccum: 0,
        shape: shapes[w % shapes.length],
      });
    }

    this.sound.playFighterExplosion(scale, fighter.x / Math.max(1, this.width));

    // Award salvage credits scaled by enemy class and current level
    const baseReward =
      fighter.kind === 'ace'
        ? 140
        : fighter.kind === 'bomber'
          ? 95
          : fighter.kind === 'shieldship'
            ? 75
            : fighter.kind === 'striker'
              ? 55
              : fighter.kind === 'twinblade'
                ? 45
                : fighter.kind === 'interceptor'
                  ? 32
                  : 22;
    const reward = Math.round(baseReward * (1 + (this.level - 1) * 0.2) / 5) * 5;
    this.credits += reward;
    this.levelKills += 1;

    this.floatingLabels.push({
      x: fighter.x,
      y: fighter.y - 12,
      vy: -32,
      text: `+${reward} cr`,
      age: 0,
      maxAge: 0.85,
      color: '#fde68a',
    });

    const targetKills = getLevelKillTarget(this.level);
    if (this.levelKills >= targetKills) {
      const completedDef = getLevelDefinition(this.level);
      this.levelKills -= targetKills;
      this.level += 1;
      this.credits += completedDef.creditBonus;
      if (this.level > this.bestLevel) {
        this.bestLevel = this.level;
        try {
          window.localStorage.setItem(BEST_LEVEL_STORAGE_KEY, String(this.bestLevel));
        } catch {
          // Ignore storage errors
        }
      }

      const nextDef = getLevelDefinition(this.level);
      this.activePreset = nextDef.preset;
      this.config.composition = nextDef.composition;
      this.config.showerRate = SHOWER_PRESETS[nextDef.preset].meteorsPerMin;
      this.config.entrySpeedKms = SHOWER_PRESETS[nextDef.preset].typicalSpeedKms;
      this.buildSkyCache();
      this.buildRidgeCache();

      // Restore 1 shield pip on level up + celebratory atmospheric transition
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 1);
      this.flashIntensity = Math.max(this.flashIntensity, 0.5);
      this.flashX = 0.5;
      this.flashY = 0.22;
      this.flashRgb = nextDef.airglowRgb;
      this.sound.playLevelUp();
      this.triggerLevelBanner(this.level);
      this.callbacks.onLevelChange?.(this.level);
      this.floatingLabels.push({
        x: this.player.x,
        y: this.player.y - 34,
        vy: -34,
        text: `+${completedDef.creditBonus} cr stage bonus`,
        age: 0,
        maxAge: 1.4,
        color: nextDef.swatch,
      });
      this.setEventLabel(`Level ${this.level} · ${nextDef.displayName}`);
      this.spawnFighterWave(Math.min(3, 1 + Math.floor(this.level / 2)), false);
      this.launchShowerBurst(4);
    } else {
      const kindLabel =
        fighter.kind === 'ace'
          ? 'Solar Ace'
          : fighter.kind === 'bomber'
            ? 'Plasma Bomber'
            : fighter.kind === 'shieldship'
              ? 'Aegis Corvette'
              : fighter.kind === 'twinblade'
                ? 'Twinblade'
                : fighter.kind === 'striker'
                  ? 'Heavy Striker'
                  : fighter.kind === 'scout'
                    ? 'Scout'
                    : 'Interceptor';
      this.setEventLabel(`${kindLabel} destroyed`);
    }
  }

  private updateWreckageAndSmoke(dt: number, gravityPx: number): void {
    for (let i = this.wreckage.length - 1; i >= 0; i--) {
      const wk = this.wreckage[i];
      wk.age += dt;
      if (wk.age >= wk.maxAge || wk.y > this.lakeTopY + 12) {
        this.wreckage.splice(i, 1);
        continue;
      }
      const drag = Math.exp(-0.55 * dt);
      wk.vx *= drag;
      wk.vy = wk.vy * drag + gravityPx * 1.15 * dt;
      wk.x += wk.vx * dt;
      wk.y += wk.vy * dt;
      wk.angle += wk.spin * dt;

      wk.smokeAccum += dt;
      if (wk.smokeAccum >= 0.04) {
        wk.smokeAccum = 0;
        if (this.smokePuffs.length < MAX_SMOKE_PUFFS) {
          this.smokePuffs.push({
            x: wk.x,
            y: wk.y,
            vx: randomRange(-8, 8),
            vy: randomRange(-18, -5),
            radius: randomRange(3.5, 6.5),
            age: 0,
            maxAge: randomRange(0.7, 1.3),
            alpha: 0.34,
            hot: clamp(1 - wk.age / 1.4, 0, 0.8),
          });
        }
        if (this.particles.length < MAX_PARTICLES && wk.age < 1.8) {
          this.particles.push({
            x: wk.x,
            y: wk.y,
            vx: randomRange(-14, 14),
            vy: randomRange(-14, 14),
            age: 0,
            maxAge: randomRange(0.24, 0.55),
            size: randomRange(1.4, 2.5),
            drag: 2.8,
            gravityFactor: 0.4,
            intensity: 0.9,
            kind: 'ember',
            composition: 'iron',
            seed: Math.random() * 100,
          });
        }
      }
    }

    for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
      const sp = this.smokePuffs[i];
      sp.age += dt;
      if (sp.age >= sp.maxAge) {
        this.smokePuffs.splice(i, 1);
        continue;
      }
      const [wx, wy] = this.sampleWind(sp.x, sp.y, this.time);
      sp.vx *= Math.exp(-1.5 * dt);
      sp.vy *= Math.exp(-1.5 * dt);
      sp.x += (sp.vx + wx * 0.4) * dt;
      sp.y += (sp.vy + wy * 0.4 - 6) * dt;
      sp.radius += dt * 11;
      sp.hot = Math.max(0, sp.hot - dt * 1.9);
    }

    for (let i = this.hitRings.length - 1; i >= 0; i--) {
      const hr = this.hitRings[i];
      hr.age += dt;
      if (hr.age >= hr.maxAge) {
        this.hitRings.splice(i, 1);
      }
    }

    for (let i = this.floatingLabels.length - 1; i >= 0; i--) {
      const fl = this.floatingLabels[i];
      fl.age += dt;
      fl.y += fl.vy * dt;
      fl.vy *= Math.exp(-1.8 * dt);
      if (fl.age >= fl.maxAge) {
        this.floatingLabels.splice(i, 1);
      }
    }
  }

  private emitTelemetry(): void {
    // Track brightest active meteor if present
    let lead: Meteor | null = null;
    for (const m of this.meteors) {
      if (!lead || m.luminosity > lead.luminosity) {
        lead = m;
      }
    }

    const levelDef = getLevelDefinition(this.level);
    const stageIndex = (this.level - 1) % 6;

    if (lead) {
      const spec = COMPOSITIONS[lead.composition];
      this.lastTelemetry = {
        activeMeteors: this.meteors.length,
        activeParticles: this.particles.length,
        totalLaunched: this.totalLaunched,
        fightersActive: this.fighters.length,
        fightersDestroyed: this.fightersDestroyed,
        playerHp: Math.max(0, this.player.hp),
        playerMaxHp: this.player.maxHp,
        lightningReady: this.getLightningReadyFraction(),
        level: this.level,
        stageIndex,
        levelName: levelDef.displayName,
        levelKills: this.levelKills,
        levelTarget: levelDef.killTarget,
        credits: this.credits,
        bestLevel: this.bestLevel,
        speedKms: lead.speedKms,
        altitudeKm: lead.altitudeKm,
        massGrams: lead.mass,
        magnitude: lead.magnitude,
        compositionName: spec.name,
        compositionSymbol: spec.symbol,
        isFragmented: lead.hasFragmented,
        hasActiveOrRecent: true,
        eventLabel: this.eventLabelText,
      };
    } else {
      this.lastTelemetry = {
        ...this.lastTelemetry,
        activeMeteors: 0,
        activeParticles: this.particles.length,
        totalLaunched: this.totalLaunched,
        fightersActive: this.fighters.length,
        fightersDestroyed: this.fightersDestroyed,
        playerHp: Math.max(0, this.player.hp),
        playerMaxHp: this.player.maxHp,
        lightningReady: this.getLightningReadyFraction(),
        level: this.level,
        stageIndex,
        levelName: levelDef.displayName,
        levelKills: this.levelKills,
        levelTarget: levelDef.killTarget,
        credits: this.credits,
        bestLevel: this.bestLevel,
        eventLabel: this.eventLabelText,
      };
    }

    this.callbacks.onTelemetry?.(this.lastTelemetry);
  }

  private render(): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const glow = this.config.glowIntensity;

    // Apply subtle impact camera shake
    ctx.save();
    if (this.screenShake > 0.1) {
      const sx = (Math.random() - 0.5) * this.screenShake * 2;
      const sy = (Math.random() - 0.5) * this.screenShake * 2;
      ctx.translate(sx, sy);
    }

    // 1. Blit cached sky & Milky Way gradient
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.skyCache, 0, 0, w, h);

    // 2. Subtle twinkling bright foreground stars
    for (let i = 0; i < this.stars.length; i++) {
      const s = this.stars[i];
      if (!s.bright) continue;
      const tw = 0.72 + 0.28 * Math.sin(this.time * s.twinkleSpeed + s.twinklePhase);
      ctx.globalAlpha = s.baseAlpha * tw;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.fill();

      // Whisper halo
      const haloR = s.radius * 5.2;
      ctx.globalAlpha = s.baseAlpha * tw * 0.22;
      ctx.drawImage(this.sprites.whiteCore, s.x - haloR, s.y - haloR, haloR * 2, haloR * 2);
    }
    ctx.globalAlpha = 1;

    // 2b. Animated level-specific celestial phenomenon (aurora / eclipse / nebula / storm)
    this.renderLevelAtmosphere(ctx, w, h);

    // 3. Atmospheric airburst illumination bloom across sky behind ridges
    if (this.flashIntensity > 0.005) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const fx = this.flashX * w;
      const fy = this.flashY * h;
      const radius = Math.max(w, h) * 0.68;
      const [r, g, b] = this.flashRgb;
      const fg = ctx.createRadialGradient(fx, fy, 0, fx, fy, radius);
      fg.addColorStop(0, `rgba(${r},${g},${b},${this.flashIntensity * 0.42})`);
      fg.addColorStop(0.35, `rgba(${r},${g},${b},${this.flashIntensity * 0.14})`);
      fg.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = fg;
      ctx.fillRect(0, 0, w, this.lakeTopY);
      ctx.restore();
    }

    // 3b. Smoke puffs from damaged fighters & aerial explosions
    if (this.smokePuffs.length > 0) {
      this.renderSmokePuffs(ctx);
    }

    // 3c. Patrolling enemy fighter silhouettes & afterburners in upper sky
    if (this.config.showFighters && this.fighters.length > 0) {
      this.renderFighters(ctx);
    }

    // 3d. Tumbling burning wreckage debris
    if (this.wreckage.length > 0) {
      this.renderWreckage(ctx);
    }

    // 3e. Glowing plasma projectiles (player & enemy)
    if (this.projectiles.length > 0) {
      this.renderProjectiles(ctx);
    }

    // 3f. Player's sleek night-sky interceptor jet
    if (this.config.showPlayerFighter && this.player.respawnTimer <= 0) {
      this.renderPlayerFighter(ctx);
    }

    // 4. Additive glowing layer: persistent trains, ablation particles, shockwaves, meteor heads
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // 4a. Wind-sheared persistent ionization / smoke trains
    if (this.config.persistentTrails) {
      for (let i = 0; i < this.trains.length; i++) {
        const tr = this.trains[i];
        const nodes = tr.nodes;
        if (nodes.length < 2) continue;

        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let j = 1; j < nodes.length; j++) {
          const a = nodes[j - 1];
          const b = nodes[j];
          const life = 1 - b.age / b.maxAge;
          if (life <= 0) continue;

          // Smooth fade curve: bright hot cyan/amber quickly relaxes to cool silvery vapor
          const fade = Math.pow(life, 1.85) * b.alpha * glow;
          if (fade < 0.012) continue;

          const coolMix = clamp(b.age / 0.45, 0, 1);
          const cr = Math.round(lerp(b.hotRgb[0], b.rgb[0], coolMix));
          const cg = Math.round(lerp(b.hotRgb[1], b.rgb[1], coolMix));
          const cb = Math.round(lerp(b.hotRgb[2], b.rgb[2], coolMix));

          // Wide soft outer vapor glow
          const widen = 1 + (1 - life) * 2.1;
          ctx.strokeStyle = `rgba(${cr},${cg},${cb},${clamp(fade * 0.24, 0, 0.48)})`;
          ctx.lineWidth = b.width * widen * 2.6;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();

          // Crisp inner ionized plasma spine when young
          if (life > 0.22) {
            const ir = Math.round(lerp(cr, 255, 0.45));
            const ig = Math.round(lerp(cg, 255, 0.45));
            const ib = Math.round(lerp(cb, 255, 0.45));
            ctx.strokeStyle = `rgba(${ir},${ig},${ib},${clamp(fade * 0.62, 0, 0.92)})`;
            ctx.lineWidth = Math.max(0.8, b.width * life * 0.85);
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }
    }

    // 4b. Glowing ablation sparks & cooling blackbody embers
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const t = p.age / p.maxAge;
      const life = 1 - t;
      const alpha = Math.pow(life, 1.4) * p.intensity * glow;
      if (alpha < 0.015) continue;

      let sprite: HTMLCanvasElement;
      if (p.kind === 'ember') {
        sprite = t < 0.48 ? this.sprites.emberWarm : this.sprites.emberDeep;
      } else {
        sprite = this.sprites.compSpark[p.composition];
      }

      const speed = Math.hypot(p.vx, p.vy);
      const drawR = p.size * (0.55 + life * 0.65) * 3.1;

      ctx.globalAlpha = clamp(alpha, 0, 1);
      if (speed > 85) {
        // Motion-stretch spark along its velocity vector for razor-crisp speed feel
        const ang = Math.atan2(p.vy, p.vx);
        const stretch = clamp(1 + speed / 190, 1, 3.8);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(ang);
        ctx.drawImage(sprite, -drawR * stretch, -drawR * 0.52, drawR * 2 * stretch, drawR * 1.04);
        ctx.restore();
      } else {
        ctx.drawImage(sprite, p.x - drawR, p.y - drawR, drawR * 2, drawR * 2);
      }
    }
    ctx.globalAlpha = 1;

    // 4c. Expanding airburst shockwave rings & diffraction flare
    for (let i = 0; i < this.shockwaves.length; i++) {
      const sw = this.shockwaves[i];
      const t = sw.age / sw.maxAge;
      const easeOut = 1 - Math.pow(1 - t, 3);
      const radius = sw.maxRadius * easeOut;
      const alpha = Math.pow(1 - t, 2.2) * sw.intensity * glow;
      const [r, g, b] = COMPOSITIONS[sw.composition].headRgb;

      // Delicate luminous expanding shock ring
      ctx.strokeStyle = `rgba(${r},${g},${b},${clamp(alpha * 0.45, 0, 0.7)})`;
      ctx.lineWidth = Math.max(0.8, 3.2 * (1 - t));
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, radius, 0, Math.PI * 2);
      ctx.stroke();

      // Optical starburst flare during early peak frames
      if (t < 0.75) {
        const starAlpha = Math.pow(1 - t / 0.75, 1.9) * sw.intensity * glow;
        const starR = (52 + sw.maxRadius * 0.65) * (0.45 + 0.55 * easeOut);
        ctx.globalAlpha = clamp(starAlpha, 0, 1);
        ctx.drawImage(this.sprites.starburst, sw.x - starR, sw.y - starR, starR * 2, starR * 2);
        ctx.globalAlpha = 1;
      }
    }

    // 4d. Active meteor ionized plasma heads + bow-shock glow
    for (let i = 0; i < this.meteors.length; i++) {
      const m = this.meteors[i];
      const spec = COMPOSITIONS[m.composition];
      const lum = clamp(m.luminosity * glow, 0.08, 3.6);
      const headSprite = this.sprites.compHead[m.composition];
      const trailSprite = this.sprites.compTrail[m.composition];

      const ang = Math.atan2(m.vy, m.vx);
      const speedPx = Math.hypot(m.vx, m.vy);
      const massScale = clamp(0.75 + Math.pow(m.mass, 0.25) * 0.52, 0.65, 2.35);

      // Luminous elongated coma streaking back behind the core
      const tailLen = clamp(speedPx * 0.088 * (0.7 + lum * 0.42), 24, 155) * (m.isFragment ? 0.62 : 1);
      const tailW = 12 * massScale * (0.75 + lum * 0.25);

      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(ang);
      ctx.globalAlpha = clamp(0.45 + lum * 0.35, 0, 1);
      ctx.drawImage(trailSprite, -tailLen, -tailW, tailLen * 1.15, tailW * 2);

      // Intense white-hot bow-shock needle right at the front tip
      ctx.globalAlpha = clamp(0.65 + lum * 0.32, 0, 1);
      ctx.drawImage(
        this.sprites.whiteCore,
        -tailLen * 0.46,
        -tailW * 0.36,
        tailLen * 0.58,
        tailW * 0.72
      );
      ctx.restore();

      // Multi-layered spectral plasma bloom halo
      const haloR = (16 + lum * 15) * massScale;
      ctx.globalAlpha = clamp(0.65 + lum * 0.25, 0, 1);
      ctx.drawImage(headSprite, m.x - haloR, m.y - haloR, haloR * 2, haloR * 2);

      // Crisp incandescent white core point
      const coreR = (4.8 + lum * 2.6) * clamp(massScale * 0.75, 0.7, 1.5);
      ctx.globalAlpha = 1;
      ctx.drawImage(this.sprites.whiteCore, m.x - coreR * 2, m.y - coreR * 2, coreR * 4, coreR * 4);

      // Faint diffraction spikes on very bright bolides
      if (lum > 1.55) {
        const spikeR = (28 + (lum - 1.55) * 32) * massScale;
        ctx.globalAlpha = clamp((lum - 1.55) * 0.34, 0, 0.78);
        ctx.drawImage(this.sprites.starburst, m.x - spikeR, m.y - spikeR, spikeR * 2, spikeR * 2);
      }

      // Optional precision physics vector & altitude cue overlay
      if (this.config.showVectors) {
        ctx.globalAlpha = 0.78;
        ctx.strokeStyle = `rgba(${spec.headRgb[0]},${spec.headRgb[1]},${spec.headRgb[2]},0.65)`;
        ctx.lineWidth = 1;
        const vecLen = 24 + (m.speedKms / 72) * 38;
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(m.x + Math.cos(ang) * vecLen, m.y + Math.sin(ang) * vecLen);
        ctx.stroke();

        ctx.font = '10px "IBM Plex Mono", monospace';
        ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
        ctx.fillText(`${m.speedKms.toFixed(0)} km/s · ${m.altitudeKm.toFixed(0)} km`, m.x + 12, m.y - 10);
      }
    }
    ctx.restore();

    // 5. Foreground alpine mountain ridge silhouettes (drawn cleanly over lower sky)
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.ridgeCache, 0, 0, w, h);

    // 6. Calm alpine lake shimmer reflections of bright meteors & sky airburst flash
    this.renderLakeReflections(ctx, w, h, glow);

    // 6a. High-voltage chain lightning bolts & sky thunderbolts
    if (this.lightningBolts.length > 0) {
      this.renderLightningBolts(ctx);
    }

    // 6b. Crisp tactical hit rings when fighters take hits or explode
    if (this.hitRings.length > 0) {
      this.renderHitRings(ctx);
    }

    // 7. Interactive slingshot trajectory preview guide when dragging
    if (this.aim.active) {
      this.renderAimGuide(ctx);
    }

    // 8. Minimal fading centered stage announcement banner
    if (this.levelBanner.timer > 0) {
      this.renderLevelBanner(ctx, w, h);
    }

    // Restore screen-shake canvas transform
    ctx.restore();
  }

  private renderLevelAtmosphere(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const def = getLevelDefinition(this.level);
    const t = this.time;

    if (def.atmosphere === 'aurora') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let b = 0; b < 3; b++) {
        const yBase = h * (0.2 + b * 0.085);
        ctx.beginPath();
        for (let x = 0; x <= w; x += 28) {
          const wave =
            Math.sin(x * 0.0045 + t * (0.38 + b * 0.12) + b * 1.9) * 32 +
            Math.cos(x * 0.009 - t * 0.25 + b) * 16;
          if (x === 0) ctx.moveTo(x, yBase + wave);
          else ctx.lineTo(x, yBase + wave);
        }
        ctx.lineTo(w, yBase + h * 0.2);
        ctx.lineTo(0, yBase + h * 0.2);
        ctx.closePath();

        const g = ctx.createLinearGradient(0, yBase - 40, 0, yBase + h * 0.2);
        const alpha = b === 0 ? 0.13 : b === 1 ? 0.095 : 0.065;
        g.addColorStop(0, `rgba(48, 224, 178, 0)`);
        g.addColorStop(0.28, b === 1 ? `rgba(74, 212, 232, ${alpha})` : `rgba(52, 211, 153, ${alpha})`);
        g.addColorStop(0.65, `rgba(18, 128, 122, ${alpha * 0.35})`);
        g.addColorStop(1, 'rgba(18, 128, 122, 0)');
        ctx.fillStyle = g;
        ctx.fill();
      }
      ctx.restore();
    } else if (def.atmosphere === 'eclipse') {
      const mx = w * 0.74;
      const my = h * 0.22;
      const r = Math.min(w, h) * 0.062;
      ctx.save();
      // Soft crimson corona halo
      const halo = ctx.createRadialGradient(mx, my, r * 0.85, mx, my, r * 3.4);
      halo.addColorStop(0, 'rgba(244, 92, 114, 0.32)');
      halo.addColorStop(0.32, 'rgba(196, 48, 76, 0.14)');
      halo.addColorStop(1, 'rgba(196, 48, 76, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(mx, my, r * 3.4, 0, Math.PI * 2);
      ctx.fill();

      // Lit rim disc + dark lunar umbra
      ctx.fillStyle = '#5c1424';
      ctx.beginPath();
      ctx.arc(mx, my, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 168, 178, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(mx, my, r + 0.5, 0, Math.PI * 2);
      ctx.stroke();

      const umbra = ctx.createRadialGradient(mx - r * 0.18, my - r * 0.12, r * 0.1, mx, my, r);
      umbra.addColorStop(0, 'rgba(12, 4, 9, 0.92)');
      umbra.addColorStop(0.75, 'rgba(28, 6, 14, 0.84)');
      umbra.addColorStop(1, 'rgba(180, 42, 68, 0.22)');
      ctx.fillStyle = umbra;
      ctx.beginPath();
      ctx.arc(mx, my, r * 0.96, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (def.atmosphere === 'nebula') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const clouds = [
        { x: w * 0.28 + Math.sin(t * 0.15) * 28, y: h * 0.28, rx: w * 0.34, ry: h * 0.22, c: 'rgba(148, 96, 246, 0.08)' },
        { x: w * 0.68 + Math.cos(t * 0.12) * 32, y: h * 0.34, rx: w * 0.3, ry: h * 0.2, c: 'rgba(196, 112, 232, 0.065)' },
        { x: w * 0.5, y: h * 0.18 + Math.sin(t * 0.18) * 14, rx: w * 0.26, ry: h * 0.16, c: 'rgba(104, 148, 255, 0.055)' },
      ];
      for (const cl of clouds) {
        const g = ctx.createRadialGradient(cl.x, cl.y, 20, cl.x, cl.y, cl.rx);
        g.addColorStop(0, cl.c);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(cl.x, cl.y, cl.rx, cl.ry, -0.18, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (def.atmosphere === 'storm') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let b = 0; b < 2; b++) {
        const yBase = h * (0.26 + b * 0.18);
        ctx.beginPath();
        for (let x = 0; x <= w; x += 32) {
          const wave = Math.sin(x * 0.0055 + t * (0.7 + b * 0.25)) * 22;
          if (x === 0) ctx.moveTo(x, yBase + wave);
          else ctx.lineTo(x, yBase + wave);
        }
        ctx.lineTo(w, yBase + h * 0.18);
        ctx.lineTo(0, yBase + h * 0.18);
        ctx.closePath();
        const g = ctx.createLinearGradient(0, yBase - 24, 0, yBase + h * 0.18);
        g.addColorStop(0, 'rgba(251, 191, 36, 0)');
        g.addColorStop(0.35, `rgba(245, 168, 52, ${0.075 + 0.025 * Math.sin(t * 2.2 + b)})`);
        g.addColorStop(1, 'rgba(245, 168, 52, 0)');
        ctx.fillStyle = g;
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private renderLevelBanner(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const b = this.levelBanner;
    const elapsed = b.maxTime - b.timer;
    const fadeIn = clamp(elapsed / 0.35, 0, 1);
    const fadeOut = clamp(b.timer / 0.65, 0, 1);
    const alpha = Math.min(fadeIn, fadeOut);
    if (alpha <= 0.01) return;

    const cy = h * 0.44 - (1 - fadeIn) * 8;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = '500 11px "IBM Plex Mono", monospace';
    ctx.fillStyle = b.color;
    ctx.fillText(`LEVEL ${b.level}`, w * 0.5, cy - 22);

    ctx.font = '600 28px "Outfit", sans-serif';
    ctx.fillStyle = 'rgba(248, 250, 252, 0.96)';
    ctx.fillText(b.name, w * 0.5, cy + 4);

    ctx.font = '400 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = 'rgba(203, 213, 225, 0.78)';
    ctx.fillText(b.subtitle, w * 0.5, cy + 29);

    ctx.restore();
  }

  private renderSmokePuffs(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (let i = 0; i < this.smokePuffs.length; i++) {
      const sp = this.smokePuffs[i];
      const life = 1 - sp.age / sp.maxAge;
      const a = life * life * sp.alpha;
      if (a < 0.01) continue;

      const r = Math.round(lerp(28, 255, sp.hot));
      const g = Math.round(lerp(32, 128, sp.hot));
      const b = Math.round(lerp(42, 48, sp.hot));

      const grad = ctx.createRadialGradient(sp.x, sp.y, sp.radius * 0.1, sp.x, sp.y, sp.radius);
      grad.addColorStop(0, `rgba(${r},${g},${b},${a})`);
      grad.addColorStop(0.6, `rgba(${Math.round(r * 0.6)},${Math.round(g * 0.6)},${Math.round(b * 0.65)},${a * 0.55})`);
      grad.addColorStop(1, 'rgba(18,22,30,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private renderFighters(ctx: CanvasRenderingContext2D): void {
    const glow = this.config.glowIntensity;
    for (let i = 0; i < this.fighters.length; i++) {
      const f = this.fighters[i];
      if (f.dead) continue;

      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.scale(f.dir * f.scale, f.scale);
      ctx.rotate(f.tilt);

      // Glowing jet afterburner plume behind tail (additive)
      const flicker = 0.78 + 0.22 * Math.sin(this.time * 42 + f.id * 3.1);
      const plumeLen =
        (f.kind === 'twinblade'
          ? 36
          : f.kind === 'ace'
            ? 34
            : f.kind === 'scout'
              ? 32
              : f.kind === 'bomber'
                ? 22
                : 27) * flicker;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      const exX =
        f.kind === 'striker' || f.kind === 'bomber'
          ? -21
          : f.kind === 'ace'
            ? -20
            : -18;
      const drawExhaust = (
        ey: number,
        len: number,
        width: number,
        colorMid = 'rgba(255,152,66,0.72)',
        colorOuter = 'rgba(235,84,38,0.24)'
      ) => {
        const g = ctx.createLinearGradient(exX, ey, exX - len, ey);
        g.addColorStop(0, 'rgba(255,248,230,0.95)');
        g.addColorStop(0.28, colorMid);
        g.addColorStop(0.65, colorOuter);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(exX, ey - width * 0.5);
        ctx.lineTo(exX - len, ey);
        ctx.lineTo(exX, ey + width * 0.5);
        ctx.closePath();
        ctx.fill();

        const bloomR = 11 * glow;
        ctx.globalAlpha = 0.44;
        ctx.drawImage(this.sprites.emberWarm, exX - bloomR, ey - bloomR, bloomR * 2, bloomR * 2);
        ctx.globalAlpha = 1;
      };

      if (f.kind === 'striker') {
        drawExhaust(-4.8, plumeLen, 4.6);
        drawExhaust(4.8, plumeLen, 4.6);
      } else if (f.kind === 'twinblade') {
        drawExhaust(-5.5, plumeLen, 3.6, 'rgba(251,191,36,0.8)', 'rgba(217,119,6,0.28)');
        drawExhaust(5.5, plumeLen, 3.6, 'rgba(251,191,36,0.8)', 'rgba(217,119,6,0.28)');
      } else if (f.kind === 'bomber') {
        drawExhaust(-10, plumeLen, 5.2, 'rgba(192,132,252,0.85)', 'rgba(126,34,206,0.28)');
        drawExhaust(10, plumeLen, 5.2, 'rgba(192,132,252,0.85)', 'rgba(126,34,206,0.28)');
      } else if (f.kind === 'shieldship') {
        drawExhaust(-5.8, plumeLen, 4.4, 'rgba(244,63,94,0.82)', 'rgba(159,18,57,0.26)');
        drawExhaust(5.8, plumeLen, 4.4, 'rgba(244,63,94,0.82)', 'rgba(159,18,57,0.26)');
      } else if (f.kind === 'ace') {
        drawExhaust(-6.2, plumeLen, 5.0, 'rgba(253,224,71,0.9)', 'rgba(245,158,11,0.34)');
        drawExhaust(6.2, plumeLen, 5.0, 'rgba(253,224,71,0.9)', 'rgba(245,158,11,0.34)');
      } else {
        drawExhaust(0, plumeLen, f.kind === 'scout' ? 3.8 : 4.8);
      }
      ctx.restore();

      // Hull palette per class
      const hullFill =
        f.hitFlash > 0.25
          ? '#ffe7cc'
          : f.kind === 'ace'
            ? '#241a0d'
            : f.kind === 'bomber'
              ? '#1a112c'
              : f.kind === 'shieldship'
                ? '#220e17'
                : f.kind === 'twinblade'
                  ? '#1f1712'
                  : '#101828';
      const rimStroke =
        f.hitFlash > 0.25
          ? '#ffffff'
          : f.kind === 'ace'
            ? 'rgba(253, 224, 71, 0.85)'
            : f.kind === 'bomber'
              ? 'rgba(192, 132, 252, 0.72)'
              : f.kind === 'shieldship'
                ? 'rgba(251, 113, 133, 0.72)'
                : f.kind === 'twinblade'
                  ? 'rgba(251, 191, 36, 0.72)'
                  : 'rgba(182, 206, 238, 0.52)';

      ctx.beginPath();
      if (f.kind === 'scout') {
        ctx.moveTo(22, 0);
        ctx.lineTo(4, -3.5);
        ctx.lineTo(-10, -11);
        ctx.lineTo(-14, -10.5);
        ctx.lineTo(-13, -3.2);
        ctx.lineTo(-19, -2.2);
        ctx.lineTo(-19, 2.2);
        ctx.lineTo(-13, 3.2);
        ctx.lineTo(-14, 10.5);
        ctx.lineTo(-10, 11);
        ctx.lineTo(4, 3.5);
      } else if (f.kind === 'twinblade') {
        // Aggressive forward-swept twin-blade dart raider
        ctx.moveTo(24, 0);
        ctx.lineTo(8, -4.5);
        ctx.lineTo(15, -16);
        ctx.lineTo(6, -15);
        ctx.lineTo(-6, -6.5);
        ctx.lineTo(-18, -9);
        ctx.lineTo(-16, -2);
        ctx.lineTo(-16, 2);
        ctx.lineTo(-18, 9);
        ctx.lineTo(-6, 6.5);
        ctx.lineTo(6, 15);
        ctx.lineTo(15, 16);
        ctx.lineTo(8, 4.5);
      } else if (f.kind === 'shieldship') {
        // Broad armored crescent Aegis corvette
        ctx.moveTo(20, 0);
        ctx.lineTo(12, -10);
        ctx.lineTo(-2, -19);
        ctx.lineTo(-14, -17);
        ctx.lineTo(-19, -8);
        ctx.lineTo(-16, 0);
        ctx.lineTo(-19, 8);
        ctx.lineTo(-14, 17);
        ctx.lineTo(-2, 19);
        ctx.lineTo(12, 10);
      } else if (f.kind === 'bomber') {
        // Wide stealth flying-wing plasma bomber
        ctx.moveTo(19, 0);
        ctx.lineTo(2, -10);
        ctx.lineTo(-10, -25);
        ctx.lineTo(-21, -22);
        ctx.lineTo(-17, -10);
        ctx.lineTo(-22, -5);
        ctx.lineTo(-19, 0);
        ctx.lineTo(-22, 5);
        ctx.lineTo(-17, 10);
        ctx.lineTo(-21, 22);
        ctx.lineTo(-10, 25);
        ctx.lineTo(2, 10);
      } else if (f.kind === 'ace') {
        // Gilded Solar Sovereign command fighter with swept canards
        ctx.moveTo(27, 0);
        ctx.lineTo(14, -3.5);
        ctx.lineTo(10, -10.5);
        ctx.lineTo(4, -5);
        ctx.lineTo(-6, -19);
        ctx.lineTo(-15, -16.5);
        ctx.lineTo(-12, -7.5);
        ctx.lineTo(-22, -10);
        ctx.lineTo(-20, 0);
        ctx.lineTo(-22, 10);
        ctx.lineTo(-12, 7.5);
        ctx.lineTo(-15, 16.5);
        ctx.lineTo(-6, 19);
        ctx.lineTo(4, 5);
        ctx.lineTo(10, 10.5);
        ctx.lineTo(14, 3.5);
      } else if (f.kind === 'striker') {
        ctx.moveTo(23, 0);
        ctx.lineTo(9, -5.2);
        ctx.lineTo(-2, -16.5);
        ctx.lineTo(-11, -15.5);
        ctx.lineTo(-10, -7.8);
        ctx.lineTo(-20, -10.5);
        ctx.lineTo(-22, -6.5);
        ctx.lineTo(-22, 6.5);
        ctx.lineTo(-20, 10.5);
        ctx.lineTo(-10, 7.8);
        ctx.lineTo(-11, 15.5);
        ctx.lineTo(-2, 16.5);
        ctx.lineTo(9, 5.2);
      } else {
        ctx.moveTo(23, 0);
        ctx.lineTo(6, -4.5);
        ctx.lineTo(-8, -14.5);
        ctx.lineTo(-16, -13);
        ctx.lineTo(-14, -4.5);
        ctx.lineTo(-18.5, -3.5);
        ctx.lineTo(-18.5, 3.5);
        ctx.lineTo(-14, 4.5);
        ctx.lineTo(-16, 13);
        ctx.lineTo(-8, 14.5);
        ctx.lineTo(6, 4.5);
      }
      ctx.closePath();
      ctx.fillStyle = hullFill;
      ctx.fill();
      ctx.lineWidth = f.kind === 'ace' ? 1.45 : 1.05;
      ctx.strokeStyle = rimStroke;
      ctx.stroke();

      // Special glowing wing cores on Plasma Bomber
      if (f.kind === 'bomber') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const pulse = 0.72 + 0.28 * Math.sin(this.time * 6 + f.id);
        for (const cy of [-11, 11]) {
          ctx.fillStyle = `rgba(216, 180, 254, ${0.85 * pulse})`;
          ctx.beginPath();
          ctx.arc(-6, cy, 3.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Cockpit visor slit tinted by enemy class
      const visorColor =
        f.hitFlash > 0.25
          ? '#ffffff'
          : f.kind === 'ace'
            ? 'rgba(253, 224, 71, 0.96)'
            : f.kind === 'bomber'
              ? 'rgba(216, 180, 254, 0.92)'
              : f.kind === 'twinblade'
                ? 'rgba(251, 191, 36, 0.92)'
                : 'rgba(251, 113, 133, 0.85)';
      ctx.fillStyle = visorColor;
      ctx.beginPath();
      ctx.ellipse(f.kind === 'ace' ? 12 : 9.5, 0, 4.6, 1.6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Blinking wingtip strobe beacons
      const strobe = Math.sin(this.time * 6.5 + f.strobePhase) > 0.45 ? 1 : 0.25;
      const tipY =
        f.kind === 'bomber'
          ? 22
          : f.kind === 'shieldship'
            ? 17
            : f.kind === 'ace'
              ? 17.5
              : f.kind === 'striker'
                ? 15.5
                : f.kind === 'twinblade'
                  ? 14.5
                  : f.kind === 'scout'
                    ? 10.2
                    : 13.4;
      const tipX = f.kind === 'twinblade' ? 10 : f.kind === 'striker' ? -7 : -11.5;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const beaconR = (strobe > 0.5 ? 7.5 : 4.2) * glow;
      ctx.globalAlpha = strobe * 0.88;
      ctx.drawImage(this.sprites.emberDeep, tipX - beaconR, -tipY - beaconR, beaconR * 2, beaconR * 2);
      ctx.drawImage(this.sprites.emberDeep, tipX - beaconR, tipY - beaconR, beaconR * 2, beaconR * 2);
      ctx.fillStyle =
        f.kind === 'ace'
          ? `rgba(253, 224, 71, ${strobe})`
          : f.kind === 'bomber'
            ? `rgba(216, 180, 254, ${strobe})`
            : `rgba(255, 92, 92, ${strobe})`;
      ctx.beginPath();
      ctx.arc(tipX, -tipY, 1.4, 0, Math.PI * 2);
      ctx.arc(tipX, tipY, 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.restore();

      // Pulsing energy shield dome on Shieldship / Ace while shieldHp > 0
      if (f.shieldHp > 0) {
        const sPulse = 0.72 + 0.28 * Math.sin(this.time * 4.5 + f.id);
        const sAlpha = Math.min(0.9, 0.26 * sPulse + f.shieldFlash * 0.55);
        const sR = f.radius * 1.15;
        ctx.save();
        ctx.strokeStyle =
          f.kind === 'ace'
            ? `rgba(253, 224, 71, ${sAlpha})`
            : `rgba(251, 113, 133, ${sAlpha})`;
        ctx.lineWidth = f.shieldFlash > 0.2 ? 2.4 : 1.3;
        ctx.beginPath();
        ctx.arc(f.x, f.y, sR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle =
          f.kind === 'ace'
            ? `rgba(253, 224, 71, ${0.06 + f.shieldFlash * 0.16})`
            : `rgba(244, 63, 94, ${0.07 + f.shieldFlash * 0.18})`;
        ctx.fill();
        ctx.restore();
      }

      // Minimal hairline shield + armor damage bar when damaged
      if (f.hp < f.maxHp || f.shieldHp < f.maxShieldHp) {
        const bw = 32 * f.scale;
        const bx = f.x - bw * 0.5;
        const by = f.y - f.radius - 11;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.fillRect(bx, by, bw, 3);
        ctx.fillStyle =
          f.kind === 'ace'
            ? '#fde047'
            : f.kind === 'bomber'
              ? '#c084fc'
              : '#fb7185';
        ctx.fillRect(bx, by, bw * Math.max(0, f.hp / f.maxHp), 3);

        if (f.maxShieldHp > 0 && f.shieldHp > 0) {
          ctx.fillStyle = f.kind === 'ace' ? '#fef08a' : '#fda4af';
          ctx.fillRect(bx, by - 4, bw * Math.max(0, f.shieldHp / f.maxShieldHp), 2);
        }
      }
    }
  }

  private renderWreckage(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (let i = 0; i < this.wreckage.length; i++) {
      const wk = this.wreckage[i];
      const life = clamp(1 - wk.age / wk.maxAge, 0, 1);
      ctx.save();
      ctx.translate(wk.x, wk.y);
      ctx.rotate(wk.angle);
      ctx.globalAlpha = Math.min(1, life * 1.4);
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.75)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (wk.shape === 'wing') {
        ctx.moveTo(wk.size, 0);
        ctx.lineTo(-wk.size * 0.7, -wk.size * 0.55);
        ctx.lineTo(-wk.size * 0.4, wk.size * 0.45);
      } else if (wk.shape === 'tail') {
        ctx.moveTo(wk.size * 0.8, 0);
        ctx.lineTo(-wk.size * 0.6, -wk.size * 0.4);
        ctx.lineTo(-wk.size * 0.8, wk.size * 0.35);
      } else {
        ctx.rect(-wk.size * 0.65, -wk.size * 0.25, wk.size * 1.3, wk.size * 0.5);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  private getLightningMaxCooldown(): number {
    const cds = [6.5, 5.2, 4.1, 3.2, 2.4];
    return cds[Math.min(4, Math.max(0, this.upgrades.lightning - 1))];
  }

  private getLightningReadyFraction(): number {
    const maxCd = this.getLightningMaxCooldown();
    return clamp(1 - this.lightningCooldown / maxCd, 0, 1);
  }

  private buildLightningPath(
    ax: number,
    ay: number,
    bx: number,
    by: number,
    jitter: number,
    segments = 9
  ): { points: Array<[number, number]>; forks: Array<Array<[number, number]>> } {
    const points: Array<[number, number]> = [[ax, ay]];
    const forks: Array<Array<[number, number]>> = [];
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.max(1, Math.hypot(dx, dy));
    const nx = -dy / len;
    const ny = dx / len;

    for (let i = 1; i < segments; i++) {
      const t = i / segments;
      const env = Math.sin(t * Math.PI);
      const disp = (Math.random() - 0.5) * 2 * jitter * env;
      const px = ax + dx * t + nx * disp;
      const py = ay + dy * t + ny * disp;
      points.push([px, py]);

      // Small side discharge forks branching organically from mid-segments
      if (Math.random() < 0.34 && env > 0.35) {
        const fLen = randomRange(16, 42);
        const fAng = Math.atan2(dy, dx) + (Math.random() < 0.5 ? -1 : 1) * randomRange(0.45, 0.95);
        const fx1 = px + Math.cos(fAng) * fLen * 0.55 + randomRange(-6, 6);
        const fy1 = py + Math.sin(fAng) * fLen * 0.55 + randomRange(-6, 6);
        const fx2 = px + Math.cos(fAng) * fLen;
        const fy2 = py + Math.sin(fAng) * fLen;
        forks.push([
          [px, py],
          [fx1, fy1],
          [fx2, fy2],
        ]);
      }
    }
    points.push([bx, by]);
    return { points, forks };
  }

  public triggerLightningStrike(): boolean {
    if (
      !this.config.showPlayerFighter ||
      !this.config.showFighters ||
      this.player.respawnTimer > 0 ||
      this.lightningCooldown > 0
    ) {
      return false;
    }

    const candidates = this.fighters.filter(
      (f) => !f.dead && f.x >= -10 && f.x <= this.width + 10
    );
    if (candidates.length === 0) return false;

    const lv = this.upgrades.lightning;
    const maxTargets = lv;
    const baseDmg = [3.0, 4.0, 5.2, 6.8, 9.0][Math.min(4, lv - 1)];

    // Greedy nearest-chain selection starting from player jet
    const chosen: EnemyFighter[] = [];
    const remaining = [...candidates];
    let curX = this.player.x;
    let curY = this.player.y - 18;

    while (chosen.length < maxTargets && remaining.length > 0) {
      let bestIdx = 0;
      let bestDistSq = Infinity;
      for (let i = 0; i < remaining.length; i++) {
        const f = remaining[i];
        const dSq = (f.x - curX) ** 2 + (f.y - curY) ** 2;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
      const next = remaining.splice(bestIdx, 1)[0];
      chosen.push(next);
      curX = next.x;
      curY = next.y;
    }

    if (chosen.length === 0) return false;

    this.lightningCooldown = this.getLightningMaxCooldown();
    this.screenShake = Math.max(this.screenShake, 4.5 + lv * 0.7);
    this.flashIntensity = Math.max(this.flashIntensity, 0.36 + lv * 0.05);
    this.flashX = chosen[0].x / Math.max(1, this.width);
    this.flashY = chosen[0].y / Math.max(1, this.height);
    this.flashRgb = [165, 226, 255];

    // Primary chain arc from player nose through targets
    let prevX = this.player.x;
    let prevY = this.player.y - 20;
    let avgX = 0;

    for (let i = 0; i < chosen.length; i++) {
      const target = chosen[i];
      avgX += target.x;

      const dist = Math.hypot(target.x - prevX, target.y - prevY);
      const chainBolt = this.buildLightningPath(
        prevX,
        prevY,
        target.x,
        target.y,
        clamp(dist * 0.14, 14, 42),
        Math.max(6, Math.min(14, Math.floor(dist / 36)))
      );
      this.lightningBolts.push({
        points: chainBolt.points,
        forks: chainBolt.forks,
        age: 0,
        maxAge: 0.34,
        thickness: i === 0 ? 2.8 : 2.1,
      });

      // Dramatic sky-down thunderbolt onto primary target (Lv 2+) and final target (Lv 5)
      if ((lv >= 2 && i === 0) || (lv >= 5 && i === chosen.length - 1)) {
        const skyBolt = this.buildLightningPath(
          target.x + randomRange(-60, 60),
          0,
          target.x,
          target.y,
          36,
          11
        );
        this.lightningBolts.push({
          points: skyBolt.points,
          forks: skyBolt.forks,
          age: 0,
          maxAge: 0.42,
          thickness: 3.1,
        });
      }

      // Electric discharge sparks radiating from struck enemy
      for (let s = 0; s < 18 && this.particles.length < MAX_PARTICLES; s++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = randomRange(65, 220);
        this.particles.push({
          x: target.x,
          y: target.y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          age: 0,
          maxAge: randomRange(0.2, 0.48),
          size: randomRange(1.4, 2.8),
          drag: 3.4,
          gravityFactor: 0.08,
          intensity: 1.35,
          kind: 'spark',
          composition: 'calcium',
          seed: Math.random() * 100,
        });
      }

      // 2x damage bonus vs energy shields!
      const effectiveDamage = target.shieldHp > 0 ? baseDmg * 2 : baseDmg;
      const fakeMeteor: Meteor = {
        id: -2,
        x: target.x,
        y: target.y,
        prevX,
        prevY,
        vx: 0,
        vy: 0,
        initialSpeedKms: 60,
        speedKms: 60,
        mass: 30,
        initialMass: 30,
        luminosity: 1,
        peakLuminosity: 1,
        magnitude: -4,
        altitudeKm: 60,
        composition: 'calcium',
        age: 0,
        maxAge: 1,
        hasFragmented: false,
        isFragment: false,
        fragmentDepth: 0,
        train: { nodes: [], dead: true, composition: 'calcium' },
        sparkAccum: 0,
        nodeAccum: 0,
        strengthJitter: 1,
        flickerPhase: 0,
        dead: true,
      };
      this.handleMeteorHitFighter(fakeMeteor, target, effectiveDamage);

      prevX = target.x;
      prevY = target.y;
    }

    this.sound.playLightningStrike(avgX / chosen.length / Math.max(1, this.width));
    this.setEventLabel(
      chosen.length > 1 ? `Chain lightning · ${chosen.length} hits` : 'Lightning strike'
    );
    if (!this.userHasLaunched) {
      this.userHasLaunched = true;
      this.callbacks.onFirstUserLaunch?.();
    }
    return true;
  }

  private renderLightningBolts(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const drawPoly = (pts: Array<[number, number]>) => {
      if (pts.length < 2) return;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i][0], pts[i][1]);
      }
      ctx.stroke();
    };

    for (let i = 0; i < this.lightningBolts.length; i++) {
      const bolt = this.lightningBolts[i];
      const life = 1 - bolt.age / bolt.maxAge;
      const flicker = Math.sin(this.time * 90 + i * 7) > -0.25 ? 1 : 0.45;
      const a = clamp(life * 1.25 * flicker, 0, 1);

      // Wide electric blue-violet plasma halo
      ctx.strokeStyle = `rgba(125, 211, 252, ${a * 0.34})`;
      ctx.lineWidth = bolt.thickness * 6.5;
      drawPoly(bolt.points);

      // Crisp cyan mid core
      ctx.strokeStyle = `rgba(56, 189, 248, ${a * 0.78})`;
      ctx.lineWidth = bolt.thickness * 2.4;
      drawPoly(bolt.points);
      for (const fork of bolt.forks) {
        ctx.lineWidth = bolt.thickness * 1.25;
        drawPoly(fork);
      }

      // Razor white-hot discharge spine
      ctx.strokeStyle = `rgba(255, 255, 255, ${a})`;
      ctx.lineWidth = bolt.thickness * 0.85;
      drawPoly(bolt.points);
      for (const fork of bolt.forks) {
        ctx.lineWidth = bolt.thickness * 0.55;
        drawPoly(fork);
      }
    }
    ctx.restore();
  }

  private renderHitRings(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (let i = 0; i < this.hitRings.length; i++) {
      const hr = this.hitRings[i];
      const t = hr.age / hr.maxAge;
      const ease = 1 - Math.pow(1 - t, 3);
      const r = hr.radius * (0.45 + ease * 0.85);
      const alpha = (1 - t) * (hr.destroyed ? 0.85 : 0.65);

      ctx.strokeStyle = hr.destroyed
        ? `rgba(255, 198, 128, ${alpha})`
        : `rgba(251, 113, 133, ${alpha})`;
      ctx.lineWidth = hr.destroyed ? 1.5 : 1.1;
      ctx.beginPath();
      ctx.arc(hr.x, hr.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Subtle rising salvage & upgrade text labels
    if (this.floatingLabels.length > 0) {
      ctx.save();
      ctx.font = '500 11px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      for (let i = 0; i < this.floatingLabels.length; i++) {
        const fl = this.floatingLabels[i];
        const life = clamp(1 - fl.age / fl.maxAge, 0, 1);
        ctx.globalAlpha = life * life;
        ctx.fillStyle = fl.color;
        ctx.fillText(fl.text, fl.x, fl.y);
      }
      ctx.restore();
    }
  }

  private renderProjectiles(ctx: CanvasRenderingContext2D): void {
    const glow = this.config.glowIntensity;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < this.projectiles.length; i++) {
      const b = this.projectiles[i];
      const ang = Math.atan2(b.vy, b.vx);
      const isPlayer = b.from === 'player';
      const [r, g, bl] = isPlayer
        ? COMPOSITIONS[b.composition].headRgb
        : b.colorRgb ?? [255, 86, 108];

      if (!isPlayer && b.style === 'orb') {
        const orbR = 6.2 + Math.sin(this.time * 14 + b.x * 0.05) * 1.1;
        const haloR = orbR * 3.1 * clamp(glow, 0.75, 1.25);
        const og = ctx.createRadialGradient(b.x, b.y, orbR * 0.2, b.x, b.y, haloR);
        og.addColorStop(0, 'rgba(255,255,255,1)');
        og.addColorStop(0.26, `rgba(${r},${g},${bl},0.88)`);
        og.addColorStop(0.6, `rgba(${r},${g},${bl},0.22)`);
        og.addColorStop(1, `rgba(${r},${g},${bl},0)`);
        ctx.fillStyle = og;
        ctx.beginPath();
        ctx.arc(b.x, b.y, haloR, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      const len = isPlayer ? 28 + (this.upgrades.damage - 1) * 5 : 19;

      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(ang);

      // Soft outer glow streak
      const grad = ctx.createLinearGradient(-len, 0, 8, 0);
      grad.addColorStop(0, `rgba(${r},${g},${bl},0)`);
      grad.addColorStop(0.65, `rgba(${r},${g},${bl},${0.85 * clamp(glow, 0.7, 1.3)})`);
      grad.addColorStop(1, 'rgba(255,255,255,1)');

      ctx.strokeStyle = grad;
      ctx.lineWidth = isPlayer ? 3.2 + (this.upgrades.damage - 1) * 0.65 : 2.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-len, 0);
      ctx.lineTo(6, 0);
      ctx.stroke();

      // Intense white core tip
      const coreR = (isPlayer ? 8.5 : 7) * clamp(glow, 0.75, 1.25);
      ctx.globalAlpha = 0.85;
      ctx.drawImage(
        isPlayer ? this.sprites.compSpark[b.composition] : this.sprites.emberDeep,
        -coreR,
        -coreR,
        coreR * 2,
        coreR * 2
      );
      ctx.restore();
    }
    ctx.restore();
  }

  private renderPlayerFighter(ctx: CanvasRenderingContext2D): void {
    const p = this.player;
    const spec = COMPOSITIONS[this.config.composition];
    const [r, g, b] = spec.headRgb;
    const glow = this.config.glowIntensity;

    // Blink briefly while invulnerable after taking shield hit
    if (p.invulnTimer > 0 && Math.floor(p.invulnTimer * 18) % 2 === 0) {
      return;
    }

    const bankScaleX = 1 - Math.abs(p.bank) * 0.22;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.bank * 0.16);
    ctx.scale(bankScaleX, 1);

    // 1. Twin glowing plasma afterburners behind rear exhausts
    const flicker = 0.82 + 0.18 * Math.sin(this.time * 48);
    const plumeLen = (24 + p.thrustLevel * 28) * flicker;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (const exX of [-6.5, 6.5]) {
      const exGrad = ctx.createLinearGradient(exX, 18, exX, 18 + plumeLen);
      exGrad.addColorStop(0, 'rgba(255,255,255,0.96)');
      exGrad.addColorStop(0.26, `rgba(${r},${g},${b},0.85)`);
      exGrad.addColorStop(0.68, `rgba(${r},${g},${b},0.22)`);
      exGrad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = exGrad;
      ctx.beginPath();
      ctx.moveTo(exX - 3.2, 18);
      ctx.lineTo(exX, 18 + plumeLen);
      ctx.lineTo(exX + 3.2, 18);
      ctx.closePath();
      ctx.fill();

      const bloomR = (10 + p.thrustLevel * 7) * glow;
      ctx.globalAlpha = 0.55;
      ctx.drawImage(this.sprites.compSpark[this.config.composition], exX - bloomR, 18 - bloomR, bloomR * 2, bloomR * 2);
      ctx.globalAlpha = 1;
    }

    // Muzzle flash when firing cannons
    if (p.muzzleFlash > 0.15) {
      const mx = p.muzzleSide * 15;
      const my = -8;
      const mr = 14 * p.muzzleFlash * glow;
      ctx.globalAlpha = p.muzzleFlash;
      ctx.drawImage(this.sprites.compSpark[this.config.composition], mx - mr, my - mr, mr * 2, mr * 2);
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    // 2. Crisp twin-tail delta interceptor silhouette pointing upward
    const hullFill = p.hitFlash > 0.25 ? '#e0f2fe' : '#131d30';
    const rimStroke = p.hitFlash > 0.25 ? '#ffffff' : `rgba(${r},${g},${b},0.78)`;

    ctx.beginPath();
    ctx.moveTo(0, -25); // needle nose
    ctx.lineTo(5.5, -8);
    ctx.lineTo(19, 8); // right delta wingtip
    ctx.lineTo(19, 13.5);
    ctx.lineTo(9.5, 11.5);
    ctx.lineTo(11, 18.5); // right tail fin
    ctx.lineTo(4, 17.5);
    ctx.lineTo(0, 14.5);
    ctx.lineTo(-4, 17.5);
    ctx.lineTo(-11, 18.5); // left tail fin
    ctx.lineTo(-9.5, 11.5);
    ctx.lineTo(-19, 13.5);
    ctx.lineTo(-19, 8); // left delta wingtip
    ctx.lineTo(-5.5, -8);
    ctx.closePath();
    ctx.fillStyle = hullFill;
    ctx.fill();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = rimStroke;
    ctx.stroke();

    // Inner wing accent lines
    ctx.strokeStyle = `rgba(${r},${g},${b},0.35)`;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-4, -2);
    ctx.lineTo(-14, 10);
    ctx.moveTo(4, -2);
    ctx.lineTo(14, 10);
    ctx.stroke();

    // Visual evolution: forward swept canards once player upgrades jet systems
    const jetTier = this.upgrades.engines + this.upgrades.hull;
    if (jetTier >= 4) {
      ctx.fillStyle = hullFill;
      ctx.strokeStyle = rimStroke;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-4, -14);
      ctx.lineTo(-11, -9);
      ctx.lineTo(-4.5, -7.5);
      ctx.closePath();
      ctx.moveTo(4, -14);
      ctx.lineTo(11, -9);
      ctx.lineTo(4.5, -7.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Visual evolution: heavy twin wingtip plasma pods at high cannon levels
    if (this.upgrades.cannons >= 4) {
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = `rgba(${r},${g},${b},0.9)`;
      ctx.lineWidth = 1;
      ctx.fillRect(-20.5, 2, 3, 12);
      ctx.strokeRect(-20.5, 2, 3, 12);
      ctx.fillRect(17.5, 2, 3, 12);
      ctx.strokeRect(17.5, 2, 3, 12);
    }

    // Glowing cyan/spectral cockpit canopy
    ctx.fillStyle = p.hitFlash > 0.25 ? '#ffffff' : `rgba(${r},${g},${b},0.92)`;
    ctx.beginPath();
    ctx.ellipse(0, -8.5, 2.5, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wingtip cyan navigation strobes (clearly distinguishes your jet from enemy red!)
    const strobe = Math.sin(this.time * 7.2) > 0.35 ? 0.95 : 0.35;
    ctx.fillStyle = `rgba(${r},${g},${b},${strobe})`;
    ctx.beginPath();
    ctx.arc(-18.5, 10.5, 1.6, 0, Math.PI * 2);
    ctx.arc(18.5, 10.5, 1.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private renderLakeReflections(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    glow: number
  ): void {
    const lakeH = h - this.lakeTopY;
    if (lakeH <= 4) return;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, this.lakeTopY, w, lakeH);
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter';

    // Sky flash glow reflected as broad horizon band on water
    if (this.flashIntensity > 0.015) {
      const [r, g, b] = this.flashRgb;
      const fx = this.flashX * w;
      const grad = ctx.createRadialGradient(fx, this.lakeTopY, 6, fx, this.lakeTopY + lakeH * 0.4, w * 0.45);
      grad.addColorStop(0, `rgba(${r},${g},${b},${this.flashIntensity * 0.36})`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, this.lakeTopY, w, lakeH);
    }

    // Individual shimmering vertical reflections for bright active meteors
    for (let i = 0; i < this.meteors.length; i++) {
      const m = this.meteors[i];
      if (m.luminosity < 0.35) continue;
      const [r, g, b] = COMPOSITIONS[m.composition].headRgb;
      const reflAlpha = clamp(m.luminosity * 0.14 * glow, 0, 0.42);
      const colW = clamp(18 + m.luminosity * 24, 18, 95);

      const rg = ctx.createLinearGradient(m.x, this.lakeTopY, m.x, h);
      rg.addColorStop(0, `rgba(${r},${g},${b},${reflAlpha})`);
      rg.addColorStop(0.55, `rgba(${r},${g},${b},${reflAlpha * 0.35})`);
      rg.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = rg;
      ctx.fillRect(m.x - colW * 0.5, this.lakeTopY, colW, lakeH);

      // Horizontal water ripple glints
      ctx.fillStyle = `rgba(255,255,255,${reflAlpha * 0.45})`;
      for (let s = 0; s < 5; s++) {
        const sy = this.lakeTopY + 5 + s * (lakeH / 6);
        const shift = Math.sin(this.time * 2.2 + s * 1.9 + m.id) * 6;
        const sw = colW * (0.65 - s * 0.08);
        ctx.fillRect(m.x - sw * 0.5 + shift, sy, sw, 1);
      }
    }

    ctx.restore();
  }

  private renderAimGuide(ctx: CanvasRenderingContext2D): void {
    const { startX, startY, currX, currY } = this.aim;
    const dx = currX - startX;
    const dy = currY - startY;
    const dist = Math.hypot(dx, dy);
    const spec = COMPOSITIONS[this.config.composition];
    const [r, g, b] = spec.headRgb;

    ctx.save();

    // Soft ignition origin marker
    const originGlow = ctx.createRadialGradient(startX, startY, 0, startX, startY, 18);
    originGlow.addColorStop(0, `rgba(255,255,255,0.9)`);
    originGlow.addColorStop(0.3, `rgba(${r},${g},${b},0.45)`);
    originGlow.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = originGlow;
    ctx.beginPath();
    ctx.arc(startX, startY, 18, 0, Math.PI * 2);
    ctx.fill();

    if (dist >= 14) {
      // Hairline dashed vector preview
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = `rgba(${r},${g},${b},0.65)`;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(currX, currY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Small arrow tip
      const ang = Math.atan2(dy, dx);
      ctx.fillStyle = `rgba(${r},${g},${b},0.85)`;
      ctx.beginPath();
      ctx.moveTo(currX, currY);
      ctx.lineTo(currX - Math.cos(ang - 0.35) * 9, currY - Math.sin(ang - 0.35) * 9);
      ctx.lineTo(currX - Math.cos(ang + 0.35) * 9, currY - Math.sin(ang + 0.35) * 9);
      ctx.closePath();
      ctx.fill();

      // Compact live launch readout beside cursor
      const estSpeed = clamp(16 + (dist / 260) * 56, 14, 74);
      const deg = ((ang * 180) / Math.PI).toFixed(0);
      ctx.font = '11px "IBM Plex Mono", monospace';
      ctx.fillStyle = 'rgba(241, 245, 249, 0.9)';
      ctx.fillText(`${estSpeed.toFixed(0)} km/s · ${deg}°`, currX + 12, currY - 10);
    }

    ctx.restore();
  }
}
