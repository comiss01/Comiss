import { ArrowUpCircle, Pause, Play, Sparkles, Volume2, VolumeX, Zap } from 'lucide-react';
import type { LiveTelemetry } from '../physics/types';

interface TelemetryStripProps {
  telemetry: LiveTelemetry;
  paused: boolean;
  soundEnabled: boolean;
  showFighters: boolean;
  showPlayerFighter: boolean;
  showHint: boolean;
  drawerOpen: boolean;
  affordableUpgrades: number;
  onTogglePause: () => void;
  onToggleSound: () => void;
  onBurst: () => void;
  onOpenUpgrades: () => void;
  onLightningStrike: () => void;
}

function formatMagnitude(mag: number): string {
  return `${mag >= 0 ? '+' : ''}${mag.toFixed(1)} mag`;
}

export function TelemetryStrip({
  telemetry,
  paused,
  soundEnabled,
  showFighters,
  showPlayerFighter,
  showHint,
  drawerOpen,
  affordableUpgrades,
  onTogglePause,
  onToggleSound,
  onBurst,
  onOpenUpgrades,
  onLightningStrike,
}: TelemetryStripProps) {
  const showCombatHud = showPlayerFighter || showFighters;
  const strikeReady = telemetry.lightningReady >= 0.999;

  return (
    <div
      className={`pointer-events-none fixed bottom-0 left-0 z-10 flex items-end justify-between gap-4 px-6 py-5 sm:px-8 transition-[right] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        drawerOpen ? 'right-0 sm:right-[332px]' : 'right-0'
      }`}
    >
      {/* Left: Quiet unboxed tabular-nums physics & combat readout */}
      <div className="min-w-0 space-y-0.5 text-slate-200/85">
        {telemetry.hasActiveOrRecent ? (
          <>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono text-[11px] sm:text-xs tabular-nums tracking-[0.01em] text-white/90">
              <span>{telemetry.speedKms.toFixed(1)} km/s</span>
              <span aria-hidden="true" className="text-white/30">
                ·
              </span>
              <span>{telemetry.altitudeKm.toFixed(0)} km</span>
              <span aria-hidden="true" className="text-white/30">
                ·
              </span>
              <span>
                {telemetry.massGrams < 1
                  ? `${telemetry.massGrams.toFixed(2)} g`
                  : `${telemetry.massGrams.toFixed(1)} g`}
              </span>
              <span aria-hidden="true" className="text-white/30 hidden sm:inline">
                ·
              </span>
              <span className="hidden sm:inline">{formatMagnitude(telemetry.magnitude)}</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-300/65">
              <span>{telemetry.compositionName}</span>
              <span aria-hidden="true" className="text-white/25">
                ·
              </span>
              <span>{telemetry.compositionSymbol}</span>
              {showCombatHud && (
                <>
                  <span aria-hidden="true" className="text-white/25">
                    ·
                  </span>
                  <span className="font-mono tabular-nums text-white/90">
                    Lv {telemetry.level}
                  </span>
                  <span className="hidden md:inline text-slate-300/80">
                    {telemetry.levelName}
                  </span>
                  <span aria-hidden="true" className="text-white/25">
                    ·
                  </span>
                  <span className="font-mono tabular-nums text-slate-300/85">
                    {telemetry.levelKills}/{telemetry.levelTarget}
                  </span>
                  <span aria-hidden="true" className="text-white/25">
                    ·
                  </span>
                  <span className="font-mono tabular-nums text-amber-200/90">
                    {telemetry.credits} cr
                  </span>
                </>
              )}
              {showPlayerFighter && (
                <>
                  <span aria-hidden="true" className="text-white/25">
                    ·
                  </span>
                  <span className="font-mono tabular-nums text-sky-200/90">
                    Shield {telemetry.playerHp}/{telemetry.playerMaxHp}
                  </span>
                </>
              )}
              {showFighters && (
                <>
                  <span aria-hidden="true" className="text-white/25">
                    ·
                  </span>
                  <span className="font-mono tabular-nums text-rose-200/85">
                    {telemetry.fightersDestroyed} downed
                  </span>
                </>
              )}
              {telemetry.eventLabel && (
                <>
                  <span aria-hidden="true" className="text-white/25">
                    ·
                  </span>
                  <span className="text-sky-200/90">{telemetry.eventLabel}</span>
                </>
              )}
            </div>
          </>
        ) : (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-300/60">
            <span>Waiting for entry</span>
            {showCombatHud && (
              <>
                <span aria-hidden="true" className="text-white/25">
                  ·
                </span>
                <span className="font-mono tabular-nums text-white/85">
                  Lv {telemetry.level}
                </span>
                <span className="hidden md:inline text-slate-300/75">
                  {telemetry.levelName}
                </span>
                <span aria-hidden="true" className="text-white/25">
                  ·
                </span>
                <span className="font-mono tabular-nums text-amber-200/85">
                  {telemetry.credits} cr
                </span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Center subtle fading interaction hint */}
      <div
        className={`hidden xl:block absolute left-1/2 bottom-5 -translate-x-1/2 text-xs tracking-[0.015em] text-slate-200/55 whitespace-nowrap transition-opacity duration-700 ${
          showHint ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {showPlayerFighter
          ? 'Move hand or cursor to fly · Hold to fire · L for lightning · U to upgrade'
          : showFighters
            ? 'Click enemy fighters or drag upward to shoot them down'
            : 'Click and drag across the sky to launch a shooting star'}
      </div>

      {/* Right: Compact quick transport, lightning strike & upgrade controls */}
      <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
        {showPlayerFighter && showFighters && (
          <button
            type="button"
            disabled={!strikeReady}
            onClick={onLightningStrike}
            title={strikeReady ? 'Unleash Lightning Strike (L)' : 'Lightning recharging'}
            aria-label={strikeReady ? 'Unleash Lightning Strike' : 'Lightning recharging'}
            className={`relative overflow-hidden inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 sm:px-3 text-xs font-medium whitespace-nowrap shrink-0 backdrop-blur-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 ${
              strikeReady
                ? 'border-cyan-300/60 bg-cyan-400/20 text-cyan-100 hover:bg-cyan-400/32 cursor-pointer'
                : 'border-white/10 bg-[#060a14]/60 text-slate-400 cursor-default'
            }`}
          >
            <Zap className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">Strike</span>
            {!strikeReady && (
              <span
                aria-hidden="true"
                className="absolute bottom-0 left-0 h-[2px] bg-cyan-300/75 transition-[width] duration-100"
                style={{ width: `${Math.round(telemetry.lightningReady * 100)}%` }}
              />
            )}
          </button>
        )}
        {showCombatHud && (
          <button
            type="button"
            onClick={onOpenUpgrades}
            title="Open upgrades (U)"
            aria-label={
              affordableUpgrades > 0
                ? `Open upgrades, ${affordableUpgrades} available`
                : 'Open upgrades'
            }
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 sm:px-3 text-xs font-medium whitespace-nowrap shrink-0 backdrop-blur-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 ${
              affordableUpgrades > 0
                ? 'border-amber-300/50 bg-amber-400/18 text-amber-100 hover:bg-amber-400/28'
                : 'border-white/12 bg-[#060a14]/60 text-slate-200/90 hover:bg-white/12 hover:text-white'
            }`}
          >
            <ArrowUpCircle className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">Upgrades</span>
            {affordableUpgrades > 0 && (
              <span className="font-mono text-[11px] tabular-nums text-amber-200">
                {affordableUpgrades}
              </span>
            )}
          </button>
        )}
        <button
          type="button"
          onClick={onBurst}
          title="Fire shower burst (B)"
          aria-label="Fire shower burst"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 bg-[#060a14]/60 text-slate-200/90 backdrop-blur-md transition-colors hover:bg-white/12 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60"
        >
          <Sparkles className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onTogglePause}
          title={paused ? 'Resume simulation (P)' : 'Pause simulation (P)'}
          aria-label={paused ? 'Resume simulation' : 'Pause simulation'}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 bg-[#060a14]/60 text-slate-200/90 backdrop-blur-md transition-colors hover:bg-white/12 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60"
        >
          {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={onToggleSound}
          title={soundEnabled ? 'Mute audio (M)' : 'Enable audio (M)'}
          aria-label={soundEnabled ? 'Mute audio' : 'Enable audio'}
          className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border backdrop-blur-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 ${
            soundEnabled
              ? 'border-sky-300/45 bg-sky-400/20 text-sky-100 hover:bg-sky-400/30'
              : 'border-white/12 bg-[#060a14]/60 text-slate-200/90 hover:bg-white/12 hover:text-white'
          }`}
        >
          {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}
