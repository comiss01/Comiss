import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ControlDrawer, type DrawerTab } from './components/ControlDrawer';
import { Header } from './components/Header';
import { OfflineIndicator } from './components/OfflineIndicator';
import { TelemetryStrip } from './components/TelemetryStrip';
import { BolideEngine } from './physics/engine';
import {
  COMPOSITIONS,
  DEFAULT_CONFIG,
  DEFAULT_UPGRADES,
  getLevelDefinition,
  getLevelKillTarget,
  getUpgradeCost,
  type LiveTelemetry,
  type PlayerInputState,
  SHOWER_PRESETS,
  type ShowerPresetId,
  type SimulationConfig,
  UPGRADE_SPECS,
  type UpgradeKey,
  type UpgradeLevels,
} from './physics/types';

const INITIAL_TELEMETRY: LiveTelemetry = {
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
  compositionName: COMPOSITIONS[DEFAULT_CONFIG.composition].name,
  compositionSymbol: COMPOSITIONS[DEFAULT_CONFIG.composition].symbol,
  isFragmented: false,
  hasActiveOrRecent: false,
  eventLabel: null,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<BolideEngine | null>(null);

  const [config, setConfig] = useState<SimulationConfig>(() => ({ ...DEFAULT_CONFIG }));
  const [activePreset, setActivePreset] = useState<ShowerPresetId>('perseids');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('physics');
  const [showHint, setShowHint] = useState(true);
  const [telemetry, setTelemetry] = useState<LiveTelemetry>(INITIAL_TELEMETRY);
  const [upgrades, setUpgrades] = useState<UpgradeLevels>(() => ({ ...DEFAULT_UPGRADES }));

  const affordableCount = useMemo(
    () =>
      UPGRADE_SPECS.filter(
        (spec) =>
          upgrades[spec.key] < spec.maxLevel &&
          telemetry.credits >= getUpgradeCost(spec.key, upgrades[spec.key]),
      ).length,
    [telemetry.credits, upgrades],
  );

  // Respect prefers-reduced-motion slightly by slowing auto shower rate on mount if requested
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const bootConfig: SimulationConfig = prefersReduced
      ? { ...DEFAULT_CONFIG, showerRate: 8, glowIntensity: 0.9 }
      : { ...DEFAULT_CONFIG };

    if (prefersReduced) {
      setConfig(bootConfig);
    }

    const engine = new BolideEngine(canvas, bootConfig, {
      onTelemetry: (data) => setTelemetry(data),
      onFirstUserLaunch: () => setShowHint(false),
      onLevelChange: (newLevel) => {
        const def = getLevelDefinition(newLevel);
        setActivePreset(def.preset);
        setConfig((prev) => ({
          ...prev,
          composition: def.composition,
          showerRate: SHOWER_PRESETS[def.preset].meteorsPerMin,
          entrySpeedKms: SHOWER_PRESETS[def.preset].typicalSpeedKms,
        }));
      },
    });
    engineRef.current = engine;
    setUpgrades(engine.getUpgrades());
    engine.start();

    const handleResize = () => {
      engine.resize();
    };
    window.addEventListener('resize', handleResize);

    // Fade interaction hint after 9 seconds even if user is just admiring the sky
    const hintTimer = window.setTimeout(() => {
      setShowHint(false);
    }, 9000);

    return () => {
      window.clearTimeout(hintTimer);
      window.removeEventListener('resize', handleResize);
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  // Push config updates to live canvas engine without remounting or stuttering
  useEffect(() => {
    engineRef.current?.setConfig(config);
  }, [config]);

  const handleUpdateConfig = useCallback((patch: Partial<SimulationConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSelectPreset = useCallback((presetId: ShowerPresetId) => {
    setActivePreset(presetId);
    const preset = SHOWER_PRESETS[presetId];
    setConfig((prev) => ({
      ...prev,
      showerRate: preset.meteorsPerMin,
      entrySpeedKms: preset.typicalSpeedKms,
      composition: preset.compositions[0],
    }));
    engineRef.current?.setPreset(presetId);
    // Give immediate visual confirmation of the newly selected shower
    engineRef.current?.launchShowerBurst(presetId === 'calm' ? 2 : 5);
  }, []);

  const handleBurst = useCallback(() => {
    setShowHint(false);
    engineRef.current?.launchShowerBurst(8);
  }, []);

  const handleReset = useCallback(() => {
    setActivePreset('perseids');
    setConfig({ ...DEFAULT_CONFIG });
    engineRef.current?.setPreset('perseids');
  }, []);

  const handleClear = useCallback(() => {
    engineRef.current?.clearSky();
  }, []);

  const handleTogglePause = useCallback(() => {
    setConfig((prev) => ({ ...prev, paused: !prev.paused }));
  }, []);

  const handleToggleSound = useCallback(() => {
    setConfig((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  }, []);

  const handleToggleDrawer = useCallback(() => {
    setDrawerOpen((prev) => {
      if (!prev) {
        setDrawerTab('physics');
        return true;
      }
      return false;
    });
  }, []);

  const handleOpenUpgrades = useCallback(() => {
    setDrawerOpen((prev) => {
      if (prev && drawerTab === 'upgrades') {
        return false;
      }
      setDrawerTab('upgrades');
      return true;
    });
  }, [drawerTab]);

  const handlePurchaseUpgrade = useCallback((key: UpgradeKey) => {
    const engine = engineRef.current;
    if (!engine) return;
    if (engine.purchaseUpgrade(key)) {
      setUpgrades(engine.getUpgrades());
    }
  }, []);

  const handleResetRun = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.resetProgression();
    setActivePreset('perseids');
    setConfig((prev) => ({
      ...prev,
      composition: 'magnesium',
      showerRate: SHOWER_PRESETS.perseids.meteorsPerMin,
      entrySpeedKms: SHOWER_PRESETS.perseids.typicalSpeedKms,
    }));
    setUpgrades({ ...DEFAULT_UPGRADES });
  }, []);

  const handleSelectLevel = useCallback((levelNum: number) => {
    const engine = engineRef.current;
    if (!engine) return;
    const def = getLevelDefinition(levelNum);
    setActivePreset(def.preset);
    setConfig((prev) => ({
      ...prev,
      composition: def.composition,
      showerRate: SHOWER_PRESETS[def.preset].meteorsPerMin,
      entrySpeedKms: SHOWER_PRESETS[def.preset].typicalSpeedKms,
    }));
    engine.selectLevel(levelNum, true);
  }, []);

  const handleLightningStrike = useCallback(() => {
    engineRef.current?.triggerLightningStrike();
  }, []);

  // Keyboard shortcuts & continuous flight controls (WASD / Arrows / Space / Shift)
  useEffect(() => {
    const mapKey = (e: KeyboardEvent): keyof PlayerInputState | null => {
      switch (e.code) {
        case 'ArrowLeft':
        case 'KeyA':
          return 'left';
        case 'ArrowRight':
        case 'KeyD':
          return 'right';
        case 'ArrowUp':
        case 'KeyW':
          return 'up';
        case 'ArrowDown':
        case 'KeyS':
          return 'down';
        case 'ShiftLeft':
        case 'ShiftRight':
          return 'boost';
        default:
          return null;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }

      const moveKey = mapKey(e);
      if (moveKey && config.showPlayerFighter) {
        e.preventDefault();
        engineRef.current?.setPlayerInput({ [moveKey]: true });
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (config.showPlayerFighter) {
          engineRef.current?.setPlayerInput({ fire: true });
        } else {
          const engine = engineRef.current;
          if (!engine) return;
          const w = window.innerWidth;
          const h = window.innerHeight;
          engine.launchMeteor({
            x: w * (0.2 + Math.random() * 0.68),
            y: h * (0.06 + Math.random() * 0.28),
            massGrams: config.massGrams,
            speedKms: config.entrySpeedKms,
            composition: config.composition,
            isUserAction: true,
          });
        }
      } else if (e.key === 'l' || e.key === 'L') {
        handleLightningStrike();
      } else if (e.key === 'u' || e.key === 'U') {
        handleOpenUpgrades();
      } else if (e.key === 'b' || e.key === 'B') {
        handleBurst();
      } else if (e.key === 'c' || e.key === 'C') {
        handleToggleDrawer();
      } else if (e.key === 'p' || e.key === 'P') {
        handleTogglePause();
      } else if (e.key === 'm' || e.key === 'M') {
        handleToggleSound();
      } else if (e.key === 'Escape' && drawerOpen) {
        setDrawerOpen(false);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const moveKey = mapKey(e);
      if (moveKey) {
        engineRef.current?.setPlayerInput({ [moveKey]: false });
      }
      if (e.code === 'Space') {
        engineRef.current?.setPlayerInput({ fire: false });
      }
    };

    const onBlur = () => {
      engineRef.current?.setPlayerInput({
        left: false,
        right: false,
        up: false,
        down: false,
        fire: false,
        boost: false,
      });
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    config.composition,
    config.entrySpeedKms,
    config.massGrams,
    config.showPlayerFighter,
    drawerOpen,
    handleBurst,
    handleLightningStrike,
    handleOpenUpgrades,
    handleToggleDrawer,
    handleTogglePause,
    handleToggleSound,
  ]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#050811]">
      <canvas
        ref={canvasRef}
        aria-label="Interactive shooting star night sky simulation. Click and drag anywhere to launch a meteor."
        onPointerDown={(e) => {
          if (e.button !== 0 && e.pointerType === 'mouse') return;
          e.currentTarget.setPointerCapture(e.pointerId);
          engineRef.current?.handlePointerDown(e.clientX, e.clientY, e.pointerType);
        }}
        onPointerMove={(e) => {
          engineRef.current?.handlePointerMove(e.clientX, e.clientY, e.pointerType);
        }}
        onPointerUp={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
          engineRef.current?.handlePointerUp(e.clientX, e.clientY);
        }}
        onPointerCancel={() => {
          engineRef.current?.cancelPointer();
        }}
        onPointerLeave={() => {
          engineRef.current?.handlePointerLeave();
        }}
        className="block h-full w-full cursor-crosshair touch-none"
      />

      <Header
        activePreset={activePreset}
        drawerOpen={drawerOpen}
        onSelectPreset={handleSelectPreset}
        onToggleDrawer={handleToggleDrawer}
      />

      <OfflineIndicator />

      <TelemetryStrip
        telemetry={telemetry}
        paused={config.paused}
        soundEnabled={config.soundEnabled}
        showFighters={config.showFighters}
        showPlayerFighter={config.showPlayerFighter}
        showHint={showHint}
        drawerOpen={drawerOpen}
        affordableUpgrades={affordableCount}
        onTogglePause={handleTogglePause}
        onToggleSound={handleToggleSound}
        onBurst={handleBurst}
        onOpenUpgrades={handleOpenUpgrades}
        onLightningStrike={handleLightningStrike}
      />

      <ControlDrawer
        open={drawerOpen}
        tab={drawerTab}
        config={config}
        activePreset={activePreset}
        upgrades={upgrades}
        telemetry={telemetry}
        affordableCount={affordableCount}
        onChangeTab={setDrawerTab}
        onChangeConfig={handleUpdateConfig}
        onSelectPreset={handleSelectPreset}
        onSelectLevel={handleSelectLevel}
        onPurchaseUpgrade={handlePurchaseUpgrade}
        onResetRun={handleResetRun}
        onBurst={handleBurst}
        onReset={handleReset}
        onClear={handleClear}
      />
    </main>
  );
}
