import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, Keyboard, QrCode, X } from 'lucide-react';

interface QrScannerPanelProps {
  modeLabel: string;
  onScanCode: (code: string) => void;
  quickPickJars?: Array<{ id: string; label: string }>;
  onClose?: () => void;
}

export const QrScannerPanel: React.FC<QrScannerPanelProps> = ({
  modeLabel,
  onScanCode,
  quickPickJars = [],
  onClose,
}) => {
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const readerId = 'ow-qr-reader';

  const stopCamera = async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        scannerRef.current.clear();
      } catch {
        // Ignore cleanup errors
      }
      scannerRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, []);

  const startCamera = async () => {
    setCameraError(null);
    try {
      const html5Qr = new Html5Qrcode(readerId);
      scannerRef.current = html5Qr;
      setCameraActive(true);
      await html5Qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          onScanCode(decodedText);
          void stopCamera();
        },
        () => {
          // Ignore per-frame decode misses
        }
      );
    } catch (err) {
      setCameraActive(false);
      setCameraError(
        err instanceof Error
          ? `Camera unavailable (${err.message}). Use manual Jar ID entry below.`
          : 'Camera permission denied or unavailable. Use manual Jar ID entry below.'
      );
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    onScanCode(manualCode.trim());
    setManualCode('');
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
            <QrCode className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900">{modeLabel}</div>
            <div className="text-xs text-slate-500">Scan jar QR or enter Jar ID manually</div>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={() => {
              void stopCamera();
              onClose();
            }}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close scanner"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Camera Viewport */}
      <div className="mb-3 overflow-hidden rounded-xl border border-dashed border-slate-300 bg-slate-950/5">
        <div id={readerId} className={cameraActive ? 'min-h-[240px] w-full' : 'hidden'} />
        {!cameraActive && (
          <div className="flex flex-col items-center justify-center px-4 py-6 text-center">
            <Camera className="mb-2 h-8 w-8 text-slate-400" />
            <p className="mb-3 text-xs text-slate-600">
              Camera permission is only requested when you tap Start Camera Scan.
            </p>
            <button
              type="button"
              onClick={startCamera}
              className="inline-flex items-center gap-2 rounded-xl bg-sky-700 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-sky-800 active:scale-[0.99]"
            >
              <Camera className="h-4 w-4" />
              Start Camera Scan
            </button>
          </div>
        )}
        {cameraActive && (
          <div className="border-t border-slate-200 bg-white p-2 text-center">
            <button
              type="button"
              onClick={() => void stopCamera()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <CameraOff className="h-3.5 w-3.5" />
              Stop Camera
            </button>
          </div>
        )}
      </div>

      {cameraError && (
        <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          {cameraError}
        </div>
      )}

      {/* Manual Jar ID / QR Token Fallback */}
      <form onSubmit={handleManualSubmit} className="space-y-2">
        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
          <Keyboard className="h-3.5 w-3.5 text-slate-500" />
          Manual Jar ID or QR Token Fallback
        </label>
        <div className="flex gap-2">
          <input
            type="text"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder="e.g. JAR-000011 or OWJ-BGP-..."
            className="flex-1 rounded-xl border border-slate-300 px-3.5 py-3 font-mono text-sm uppercase focus:border-sky-600 focus:ring-2 focus:ring-sky-100 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Verify
          </button>
        </div>
      </form>

      {quickPickJars.length > 0 && (
        <div className="mt-3 border-t border-slate-100 pt-3">
          <div className="mb-1.5 text-[11px] font-semibold text-slate-500 uppercase">
            Quick Demo Jar Tap (for testing without webcam)
          </div>
          <div className="flex flex-wrap gap-1.5">
            {quickPickJars.map((j) => (
              <button
                key={j.id}
                type="button"
                onClick={() => onScanCode(j.id)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs font-medium text-slate-700 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800"
              >
                {j.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
