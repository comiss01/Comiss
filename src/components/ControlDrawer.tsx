import { ArrowUpCircle, RotateCcw, Sparkles, Trash2 } from 'lucide-react';
import {
  COMPOSITION_ORDER,
  COMPOSITIONS,
  getUpgradeCost,
  LEVEL_DEFS,
  type LiveTelemetry,
  SHOWER_ORDER,
  SHOWER_PRESETS,
  type ShowerPresetId,
  type SimulationConfig,
  UPGRADE_SPECS,
  type UpgradeKey,
  type UpgradeLevels,
  type UpgradeSpec,
} from '../physics/types';

export type DrawerTab = 'upgrades' | 'physics';

interface ControlDrawerProps {
  open: boolean;
  tab: DrawerTab;
  config: SimulationConfig;
  activePreset: ShowerPresetId;
  upgrades: UpgradeLevels;
  telemetry: LiveTelemetry;
  affordableCount: number;
  onChangeTab: (tab: DrawerTab) => void;
  onChangeConfig: (patch: Partial<SimulationConfig>) => void;
  onSelectPreset: (preset: ShowerPresetId) => void;
  onSelectLevel: (level: number) => void;
  onPurchaseUpgrade: (key: UpgradeKey) => void;
  onResetRun: () => void;
  onBurst: () => void;
  onReset: () => void;
  onClear: () => void;
}

const MIN_LOG_MASS = Math.log10(0.1);
const MAX_LOG_MASS = Math.log10(500);

function massToSlider(massGrams: number): number {
  const clamped = Math.max(0.1, Math.min(500, massGrams));
  return ((Math.log10(clamped) - MIN_LOG_MASS) / (MAX_LOG_MASS - MIN_LOG_MASS)) * 100;
}

function sliderToMass(val: number): number {
  const log = MIN_LOG_MASS + (val / 100) * (MAX_LOG_MASS - MIN_LOG_MASS);
  const raw = Math.pow(10, log);
  if (raw < 1) return Math.round(raw * 100) / 100;
  if (raw < 10) return Math.round(raw * 10) / 10;
  return Math.round(raw);
}

function formatMass(massGrams: number): string {
  if (massGrams < 1) return `${massGrams.toFixed(2)} g`;
  if (massGrams < 10) return `${massGrams.toFixed(1)} g`;
  return `${Math.round(massGrams)} g`;
}

interface SliderRowProps {
  id: string;
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
}

function SliderRow({ id, label, valueLabel, min, max, step, value, onChange }: SliderRowProps) {
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-xs font-medium text-slate-300 tracking-[0.01em]">
          {label}
        </label>
        <span className="font-mono text-xs tabular-nums text-slate-100">{valueLabel}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="bolide-slider"
      />
    </div>
  );
}

interface ToggleRowProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

function ToggleRow({ id, label, description, checked, onChange }: ToggleRowProps) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5 group">
      <label htmlFor={id} className="min-w-0 cursor-pointer flex-1">
        <div className="text-xs font-medium text-slate-200 group-hover:text-white transition-colors">
          {label}
        </div>
        <div className="text-[11px] text-slate-400/90 leading-snug">{description}</div>
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-5 w-9 shrink-0 rounded-full border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 cursor-pointer ${
          checked
            ? 'bg-sky-400/90 border-sky-300/80'
            : 'bg-slate-800/80 border-white/15 hover:border-white/25'
        }`}
      >
        <span
          aria-hidden="true"
          className={`absolute top-[2px] left-[2px] h-3.5 w-3.5 rounded-full bg-white shadow transition-transform duration-150 ${
            checked ? 'translate-x-4' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}

interface UpgradeRowProps {
  spec: UpgradeSpec;
  level: number;
  credits: number;
  onPurchase: (key: UpgradeKey) => void;
}

function UpgradeRow({ spec, level, credits, onPurchase }: UpgradeRowProps) {
  const isMaxed = level >= spec.maxLevel;
  const cost = getUpgradeCost(spec.key, level);
  const canAfford = !isMaxed && credits >= cost;

  return (
    <div className="space-y-2 py-2.5 border-b border-white/[0.06] last:border-b-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-baseline gap-2">
            <span className="text-xs font-medium text-slate-100">{spec.label}</span>
            <span className="font-mono text-[11px] tabular-nums text-sky-200/90">
              {spec.statLabel(level)}
            </span>
          </div>
          <p className="text-[11px] text-slate-400/90 leading-snug">{spec.description}</p>
        </div>
        <button
          type="button"
          disabled={!canAfford}
          onClick={() => onPurchase(spec.key)}
          className={`shrink-0 rounded-md border px-2.5 py-1.5 font-mono text-[11px] tabular-nums whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 ${
            isMaxed
              ? 'border-white/[0.08] bg-white/[0.03] text-slate-500 cursor-default'
              : canAfford
                ? 'border-amber-300/60 bg-amber-300/90 text-slate-950 font-semibold hover:bg-amber-200 cursor-pointer'
                : 'border-white/10 bg-white/[0.04] text-slate-400 cursor-not-allowed'
          }`}
        >
          {isMaxed ? 'Max' : `${cost} cr`}
        </button>
      </div>
      <div className="flex items-center gap-1" aria-label={`Level ${level} of ${spec.maxLevel}`}>
        {Array.from({ length: spec.maxLevel }, (_, idx) => {
          const filled = idx < level;
          return (
            <span
              key={idx}
              className={`h-1 flex-1 rounded-full transition-colors ${
                filled ? 'bg-sky-400/90' : 'bg-white/10'
              }`}
            />
          );
        })}
        <span className="ml-1.5 font-mono text-[10px] tabular-nums text-slate-400">
          {level}/{spec.maxLevel}
        </span>
      </div>
    </div>
  );
}

const WEAPON_UPGRADES = UPGRADE_SPECS.filter((s) => s.category === 'weapon');
const FIGHTER_UPGRADES = UPGRADE_SPECS.filter((s) => s.category === 'fighter');

export function ControlDrawer({
  open,
  tab,
  config,
  activePreset,
  upgrades,
  telemetry,
  affordableCount,
  onChangeTab,
  onChangeConfig,
  onSelectPreset,
  onSelectLevel,
  onPurchaseUpgrade,
  onResetRun,
  onBurst,
  onReset,
  onClear,
}: ControlDrawerProps) {
  const activeComp = COMPOSITIONS[config.composition];
  const levelProgress = Math.min(
    100,
    telemetry.levelTarget > 0 ? Math.round((telemetry.levelKills / telemetry.levelTarget) * 100) : 0,
  );

  return (
    <aside
      id="physics-control-drawer"
      aria-label={tab === 'upgrades' ? 'Ship upgrades' : 'Simulation controls'}
      aria-hidden={!open}
      className={`fixed top-0 right-0 bottom-0 z-20 flex w-full max-w-[332px] flex-col border-l border-white/10 bg-[#060a14]/86 backdrop-blur-xl transition-transform duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        open ? 'translate-x-0 pointer-events-auto' : 'translate-x-full pointer-events-none'
      }`}
    >
      {/* Spacer under top header bar with segmented tab switcher */}
      <div className="shrink-0 border-b border-white/[0.06] px-5 pt-[62px] pb-3">
        <div
          role="tablist"
          aria-label="Drawer sections"
          className="grid grid-cols-2 gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'upgrades'}
            onClick={() => onChangeTab('upgrades')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 ${
              tab === 'upgrades'
                ? 'bg-white text-slate-950'
                : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
            }`}
          >
            <ArrowUpCircle className="h-3.5 w-3.5 shrink-0" />
            <span>Upgrades</span>
            {affordableCount > 0 && (
              <span
                className={`font-mono text-[10px] tabular-nums ${
                  tab === 'upgrades' ? 'text-slate-700' : 'text-amber-300'
                }`}
              >
                {affordableCount}
              </span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'physics'}
            onClick={() => onChangeTab('physics')}
            className={`inline-flex items-center justify-center rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 ${
              tab === 'physics'
                ? 'bg-white text-slate-950'
                : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
            }`}
          >
            Physics
          </button>
        </div>
      </div>

      {tab === 'upgrades' ? (
        <>
          <div className="drawer-scroll flex-1 overflow-y-auto px-5 py-5 space-y-6">
            {/* Level & salvage status */}
            <section className="space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2">
                    <h2 className="text-sm font-semibold text-white tracking-[-0.01em] truncate">
                      Lv {telemetry.level} · {telemetry.levelName}
                    </h2>
                  </div>
                  <div className="font-mono text-[11px] tabular-nums text-slate-400">
                    Best Lv {telemetry.bestLevel}
                  </div>
                </div>
                <span className="font-mono text-sm font-medium tabular-nums text-amber-200 shrink-0">
                  {telemetry.credits} cr
                </span>
              </div>
              <div className="space-y-1">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                  <div
                    className="h-full rounded-full bg-sky-400/90 transition-[width] duration-300"
                    style={{ width: `${levelProgress}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span className="font-mono tabular-nums">
                    {telemetry.levelKills}/{telemetry.levelTarget} downed
                  </span>
                  <span>Shield {telemetry.playerHp}/{telemetry.playerMaxHp}</span>
                </div>
              </div>

              {/* Stage / Level Selector */}
              <div className="space-y-1.5 pt-1">
                <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-slate-400">
                  Sky Levels
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {LEVEL_DEFS.map((stage) => {
                    const isActive = telemetry.stageIndex === stage.id - 1;
                    return (
                      <button
                        key={stage.id}
                        type="button"
                        onClick={() => onSelectLevel(stage.id)}
                        title={stage.subtitle}
                        className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 cursor-pointer ${
                          isActive
                            ? 'border-white/40 bg-white/[0.12] text-white'
                            : 'border-white/[0.08] bg-white/[0.02] text-slate-300 hover:border-white/20 hover:bg-white/[0.06] hover:text-white'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{
                            backgroundColor: stage.swatch,
                            boxShadow: isActive ? `0 0 8px ${stage.swatch}` : 'none',
                          }}
                        />
                        <div className="min-w-0 leading-tight">
                          <div className="font-mono text-[10px] tabular-nums text-slate-400">
                            Lv {stage.id}
                          </div>
                          <div className="text-xs font-medium truncate">{stage.shortName}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            <div className="border-t border-white/[0.07]" />

            {/* Weapons */}
            <section className="space-y-1">
              <h3 className="text-[11px] font-medium uppercase tracking-[0.06em] text-slate-400 pb-1">
                Weapons
              </h3>
              {WEAPON_UPGRADES.map((spec) => (
                <UpgradeRow
                  key={spec.key}
                  spec={spec}
                  level={upgrades[spec.key]}
                  credits={telemetry.credits}
                  onPurchase={onPurchaseUpgrade}
                />
              ))}
            </section>

            {/* Fighter Jet */}
            <section className="space-y-1">
              <h3 className="text-[11px] font-medium uppercase tracking-[0.06em] text-slate-400 pb-1">
                Fighter Jet
              </h3>
              {FIGHTER_UPGRADES.map((spec) => (
                <UpgradeRow
                  key={spec.key}
                  spec={spec}
                  level={upgrades[spec.key]}
                  credits={telemetry.credits}
                  onPurchase={onPurchaseUpgrade}
                />
              ))}
            </section>
          </div>

          <div className="shrink-0 border-t border-white/[0.08] p-4 space-y-2.5 bg-[#050811]/60">
            <p className="text-[11px] text-slate-400 leading-snug">
              Each level boosts enemy speed, armor, and firepower. Downed fighters drop salvage credits.
            </p>
            <button
              type="button"
              onClick={onResetRun}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.09] hover:border-white/25 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Run</span>
            </button>
          </div>
        </>
      ) : (
        <>
          {/* Scrollable controls */}
          <div className="drawer-scroll flex-1 overflow-y-auto px-5 py-5 space-y-6">
        {/* Mobile shower preset selector */}
        <div className="md:hidden space-y-2.5">
          <div className="text-xs font-medium text-slate-300">Meteor Shower</div>
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-white/[0.04] border border-white/[0.08]">
            {SHOWER_ORDER.map((id) => {
              const preset = SHOWER_PRESETS[id];
              const isSelected = id === activePreset;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectPreset(id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'bg-white text-slate-950'
                      : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Composition / Emission Spectrum */}
        <section className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="text-xs font-medium text-slate-200">Spectral Composition</h2>
            <span className="font-mono text-[11px] text-slate-400">
              {activeComp.emissionLine}
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {COMPOSITION_ORDER.map((id) => {
              const spec = COMPOSITIONS[id];
              const selected = config.composition === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onChangeConfig({ composition: id })}
                  title={`${spec.name} — ${spec.description}`}
                  className={`flex flex-col items-center gap-1.5 rounded-lg border py-2.5 px-1 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 ${
                    selected
                      ? 'border-white/40 bg-white/[0.12] text-white'
                      : 'border-white/[0.08] bg-white/[0.02] text-slate-400 hover:border-white/20 hover:text-slate-200'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="h-3 w-3 rounded-full"
                    style={{
                      backgroundColor: spec.swatch,
                      boxShadow: selected ? `0 0 10px ${spec.swatch}` : 'none',
                    }}
                  />
                  <span className="font-mono text-[11px] leading-none">{spec.symbol}</span>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">{activeComp.description}</p>
        </section>

        <div className="border-t border-white/[0.07]" />

        {/* Meteoroid Entry Physics */}
        <section className="space-y-4">
          <h2 className="text-xs font-medium text-slate-200">Launch Parameters</h2>
          <SliderRow
            id="slider-mass"
            label="Meteoroid mass"
            valueLabel={formatMass(config.massGrams)}
            min={0}
            max={100}
            step={0.5}
            value={massToSlider(config.massGrams)}
            onChange={(val) => onChangeConfig({ massGrams: sliderToMass(val) })}
          />
          <SliderRow
            id="slider-speed"
            label="Entry velocity"
            valueLabel={`${config.entrySpeedKms.toFixed(0)} km/s`}
            min={12}
            max={72}
            step={1}
            value={config.entrySpeedKms}
            onChange={(val) => onChangeConfig({ entrySpeedKms: val })}
          />
          <SliderRow
            id="slider-gravity"
            label="Gravity"
            valueLabel={`${config.gravityScale.toFixed(1)} g`}
            min={0.2}
            max={2.0}
            step={0.1}
            value={config.gravityScale}
            onChange={(val) => onChangeConfig({ gravityScale: val })}
          />
          <SliderRow
            id="slider-drag"
            label="Atmospheric drag"
            valueLabel={`${config.dragScale.toFixed(1)}×`}
            min={0.2}
            max={2.5}
            step={0.1}
            value={config.dragScale}
            onChange={(val) => onChangeConfig({ dragScale: val })}
          />
        </section>

        <div className="border-t border-white/[0.07]" />

        {/* Atmosphere & Optical Response */}
        <section className="space-y-4">
          <h2 className="text-xs font-medium text-slate-200">Atmosphere &amp; Optics</h2>
          <SliderRow
            id="slider-wind"
            label="Upper-air wind shear"
            valueLabel={`${Math.round(config.windStrength * 100)}%`}
            min={0}
            max={1}
            step={0.05}
            value={config.windStrength}
            onChange={(val) => onChangeConfig({ windStrength: val })}
          />
          <SliderRow
            id="slider-glow"
            label="Plasma glow intensity"
            valueLabel={`${Math.round(config.glowIntensity * 100)}%`}
            min={0.5}
            max={1.5}
            step={0.05}
            value={config.glowIntensity}
            onChange={(val) => onChangeConfig({ glowIntensity: val })}
          />
          <SliderRow
            id="slider-rate"
            label="Auto shower rate"
            valueLabel={config.showerRate === 0 ? 'Manual' : `${config.showerRate} / min`}
            min={0}
            max={120}
            step={2}
            value={config.showerRate}
            onChange={(val) => onChangeConfig({ showerRate: val })}
          />
        </section>

        <div className="border-t border-white/[0.07]" />

        {/* Behavior toggles */}
        <section className="space-y-1">
          <h2 className="text-xs font-medium text-slate-200 mb-2">Simulation Effects</h2>
          <ToggleRow
            id="toggle-trails"
            label="Persistent trains"
            description="Linger and drift with wind shear"
            checked={config.persistentTrails}
            onChange={(checked) => onChangeConfig({ persistentTrails: checked })}
          />
          <ToggleRow
            id="toggle-fragment"
            label="Fragmentation bursts"
            description="High-pressure breakup & shockwaves"
            checked={config.fragmentation}
            onChange={(checked) => onChangeConfig({ fragmentation: checked })}
          />
          <ToggleRow
            id="toggle-fighters"
            label="Enemy fighters"
            description="Patrolling aircraft targets aloft"
            checked={config.showFighters}
            onChange={(checked) => onChangeConfig({ showFighters: checked })}
          />
          <ToggleRow
            id="toggle-player"
            label="My fighter"
            description="Follows your hand or cursor; hold to fire"
            checked={config.showPlayerFighter}
            onChange={(checked) => onChangeConfig({ showPlayerFighter: checked })}
          />
          <ToggleRow
            id="toggle-vectors"
            label="Velocity vectors"
            description="Display flight angle and altitude"
            checked={config.showVectors}
            onChange={(checked) => onChangeConfig({ showVectors: checked })}
          />
          <ToggleRow
            id="toggle-sound"
            label="Atmospheric audio"
            description="Synthesized sizzle & distant booms"
            checked={config.soundEnabled}
            onChange={(checked) => onChangeConfig({ soundEnabled: checked })}
          />
          <div className="pt-3 text-[11px] text-slate-400/85 font-mono flex flex-wrap gap-x-2 gap-y-1">
            <span>Move hand / cursor</span>
            <span aria-hidden="true" className="text-white/20">·</span>
            <span>Hold / Space fire</span>
            <span aria-hidden="true" className="text-white/20">·</span>
            <span>L lightning</span>
            <span aria-hidden="true" className="text-white/20">·</span>
            <span>U upgrades</span>
          </div>
        </section>
      </div>

      {/* Footer actions */}
      <div className="shrink-0 border-t border-white/[0.08] p-4 space-y-2.5 bg-[#050811]/60">
        <button
          type="button"
          onClick={onBurst}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-2.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>Fire Shower Burst</span>
        </button>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onReset}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.09] hover:border-white/25 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={onClear}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.09] hover:border-white/25 whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear Sky</span>
          </button>
        </div>
      </div>
        </>
      )}
    </aside>
  );
}
