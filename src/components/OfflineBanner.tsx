import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export const OfflineBanner: React.FC<{ pendingCount?: number; note?: string }> = ({ pendingCount = 0, note }) => {
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);

  useEffect(() => {
    const onUp = () => setOnline(true);
    const onDown = () => setOnline(false);
    window.addEventListener('online', onUp);
    window.addEventListener('offline', onDown);
    return () => {
      window.removeEventListener('online', onUp);
      window.removeEventListener('offline', onDown);
    };
  }, []);

  if (online && pendingCount === 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print flex items-center justify-center gap-2 border-b border-amber-300 bg-amber-soft px-4 py-2 text-xs font-semibold text-amber-text"
    >
      <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>
        {!online
          ? note ?? 'You are offline. Changes cannot be confirmed until reconnected.'
          : `${pendingCount} offline QR scan(s) pending server sync.`}
      </span>
    </div>
  );
};
