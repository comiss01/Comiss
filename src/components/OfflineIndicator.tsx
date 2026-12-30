import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed top-16 left-6 sm:left-8 z-20 inline-flex items-center gap-1.5 rounded-lg border border-amber-300/25 bg-[#080d1a]/80 px-2.5 py-1.5 text-[11px] font-medium text-amber-100/90 backdrop-blur-md"
    >
      <WifiOff className="h-3 w-3 shrink-0 text-amber-300" />
      <span className="whitespace-nowrap">Offline · Playing locally</span>
    </div>
  );
}
