import React, { useEffect, useId, useRef, useState } from 'react';
import { Camera, Keyboard, X } from 'lucide-react';

interface QrScannerModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  onScan: (code: string, source: 'CAMERA' | 'MANUAL_ENTRY') => Promise<void> | void;
  continuous?: boolean;
  lastFeedback?: { ok: boolean; message: string } | null;
}

/**
 * Lazy-loads `html5-qrcode` ONLY when the camera scanner opens, slashes initial bundle size!
 * Supports continuous scanning with 1.5s duplicate debounce + always-visible manual label_code fallback.
 */
export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  open,
  title,
  onClose,
  onScan,
  continuous = true,
  lastFeedback,
}) => {
  const containerId = useId().replace(/:/g, '');
  const [manualCode, setManualCode] = useState('');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const lastCodeRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const onScanRef = useRef(onScan);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!open) return;
    prevFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusSel = 'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';
    dialogRef.current?.querySelector<HTMLElement>('input:not([disabled]), button:not([disabled])')?.focus();
    let cancelled = false;
    setCameraError(null);

    const startCamera = async () => {
      try {
        const mod = await import('html5-qrcode');
        if (cancelled) return;
        const scanner = new mod.Html5Qrcode(containerId);
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 230, height: 230 } },
          async (decodedText: string) => {
            const now = Date.now();
            if (lastCodeRef.current.code === decodedText && now - lastCodeRef.current.at < 1500) {
              return;
            }
            lastCodeRef.current = { code: decodedText, at: now };
            await onScanRef.current(decodedText, 'CAMERA');
            if (!continuous && scannerRef.current) {
              try {
                await scannerRef.current.stop();
                scannerRef.current.clear();
              } catch {
                // ignore stop race
              }
              scannerRef.current = null;
              setCameraActive(false);
            }
          },
          () => {
            // ignore frame decode noise
          }
        );
        if (cancelled) {
          try {
            await scanner.stop();
            scanner.clear();
          } catch {
            try {
              scanner.clear();
            } catch {
              // ignore cleanup race
            }
          }
          return;
        }
        scannerRef.current = scanner;
        setCameraActive(true);
      } catch {
        if (!cancelled) {
          setCameraError('Camera unavailable or permission denied. Allow Camera access in your browser or type the jar label below (e.g. JAR-000001).');
          setCameraActive(false);
        }
      }
    };

    void startCamera();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const list = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(focusSel));
        if (list.length === 0) return;
        if (e.shiftKey && document.activeElement === list[0]) {
          e.preventDefault();
          list[list.length - 1].focus();
        } else if (!e.shiftKey && document.activeElement === list[list.length - 1]) {
          e.preventDefault();
          list[0].focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      cancelled = true;
      window.removeEventListener('keydown', onKey);
      const inst = scannerRef.current;
      scannerRef.current = null;
      if (inst) {
        try {
          const stopRes = inst.stop();
          Promise.resolve(stopRes)
            .catch(() => {})
            .finally(() => {
              try {
                inst.clear();
              } catch {
                /* ignore */
              }
            });
        } catch {
          try {
            inst.clear();
          } catch {
            /* ignore */
          }
        }
      }
      setCameraActive(false);
      prevFocusRef.current?.focus();
    };
  }, [open, containerId, continuous]);

  if (!open) return null;

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualCode.trim();
    if (!cleaned || busy) return;
    setBusy(true);
    try {
      await onScan(cleaned, 'MANUAL_ENTRY');
      setManualCode('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div ref={dialogRef} className="w-full max-w-md overflow-hidden rounded-lg border border-border-hair bg-surface">
        <div className="flex items-center justify-between bg-slate-deep px-4 py-3 text-white">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4" aria-hidden="true" />
            <h2 className="text-sm font-bold">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scanner"
            className="tap-target inline-flex items-center justify-center rounded-md text-white/80 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 p-4">
          {lastFeedback && (
            <div
              role="status"
              aria-live="assertive"
              className={`rounded-md border px-3 py-2 text-xs font-semibold ${
                lastFeedback.ok
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                  : 'border-rose-300 bg-rose-50 text-rose-900'
              }`}
            >
              {lastFeedback.message}
            </div>
          )}

          <div className="overflow-hidden rounded-md border border-border-hair bg-ink">
            <div id={containerId} className="min-h-[220px] w-full" />
          </div>

          {!cameraActive && cameraError && (
            <p className="rounded-md border border-amber-300 bg-amber-soft px-3 py-2 text-xs text-amber-text">
              {cameraError}
            </p>
          )}

          <form onSubmit={handleManualSubmit} className="space-y-2 border-t border-border-hair pt-3">
            <label htmlFor="manual-jar-code" className="flex items-center gap-1.5 text-xs font-semibold text-ink">
              <Keyboard className="h-4 w-4 text-petrol" aria-hidden="true" />
              Damaged sticker? Enter Jar Label Code manually
            </label>
            <div className="flex gap-2">
              <input
                id="manual-jar-code"
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="e.g. JAR-000021"
                className="tap-target flex-1 rounded-md border border-border-hair bg-surface px-3 text-sm font-mono uppercase text-ink placeholder:text-ink-muted"
              />
              <button
                type="submit"
                disabled={busy || !manualCode.trim()}
                className="tap-target rounded-md bg-petrol px-4 text-sm font-semibold text-white hover:bg-petrol-dark disabled:opacity-50"
              >
                {busy ? 'Checking…' : 'Verify'}
              </button>
            </div>
            <p className="text-[11px] text-ink-muted">
              Manual entries are audited as <span className="font-mono">MANUAL_ENTRY</span> in scan logs.
            </p>
          </form>
        </div>
      </div>
    </div>
  );
};
