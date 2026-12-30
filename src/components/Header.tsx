import { SlidersHorizontal, X } from 'lucide-react';
import { SHOWER_ORDER, SHOWER_PRESETS, type ShowerPresetId } from '../physics/types';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  activePreset: ShowerPresetId;
  drawerOpen: boolean;
  onSelectPreset: (preset: ShowerPresetId) => void;
  onToggleDrawer: () => void;
}

export function Header({
  activePreset,
  drawerOpen,
  onSelectPreset,
  onToggleDrawer,
}: HeaderProps) {
  return (
    <header className="pointer-events-none fixed top-0 left-0 right-0 z-30 flex items-center justify-between gap-8 px-6 py-4 sm:px-8">
      {/* Zone 1: Single-element brand wordmark */}
      <a
        href="#top"
        onClick={(e) => e.preventDefault()}
        className="pointer-events-auto font-display text-xl font-medium tracking-[0.02em] text-white/95 whitespace-nowrap shrink-0"
      >
        Bolide
      </a>

      {/* Zone 2: Clean single-line shower preset selector */}
      <nav
        aria-label="Meteor shower presets"
        className="pointer-events-auto hidden md:flex items-center gap-7"
      >
        {SHOWER_ORDER.map((id) => {
          const preset = SHOWER_PRESETS[id];
          const isActive = id === activePreset;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectPreset(id)}
              title={preset.note}
              className={`relative py-1 text-sm font-medium tracking-[0.01em] whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 focus-visible:ring-offset-4 focus-visible:ring-offset-[#050811] ${
                isActive ? 'text-white' : 'text-slate-300/65 hover:text-white/90'
              }`}
            >
              {preset.label}
              <span
                aria-hidden="true"
                className={`absolute left-0 right-0 -bottom-0.5 h-[1px] bg-white transition-opacity duration-200 ${
                  isActive ? 'opacity-85' : 'opacity-0'
                }`}
              />
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Install + primary controls trigger */}
      <div className="pointer-events-auto flex items-center gap-2 shrink-0">
        <PWAInstallButton variant="header" />
        <button
          type="button"
          onClick={onToggleDrawer}
          aria-expanded={drawerOpen}
          aria-controls="physics-control-drawer"
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium tracking-[0.02em] rounded-lg border whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 cursor-pointer ${
            drawerOpen
              ? 'bg-white text-slate-950 border-white hover:bg-slate-200'
              : 'bg-[#080d1a]/65 text-slate-100 border-white/15 hover:bg-white/12 hover:border-white/25 backdrop-blur-md'
          }`}
        >
          {drawerOpen ? <X className="h-3.5 w-3.5" /> : <SlidersHorizontal className="h-3.5 w-3.5" />}
          <span>{drawerOpen ? 'Close' : 'Controls'}</span>
        </button>
      </div>
    </header>
  );
}
