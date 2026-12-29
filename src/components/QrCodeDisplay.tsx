import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Printer } from 'lucide-react';

interface QrCodeDisplayProps {
  jarId: string;
  qrToken: string;
  supplierName: string;
  size?: number;
  showActions?: boolean;
}

/**
 * XSS-safe QR label renderer.
 * Zero document.write() / popup HTML concatenation — uses declarative React JSX + @media print.
 */
export const QrCodeDisplay: React.FC<QrCodeDisplayProps> = ({
  jarId,
  qrToken,
  supplierName,
  size = 180,
  showActions = true,
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(qrToken, {
      width: size * 2,
      margin: 2,
      color: { dark: '#111C22', light: '#FFFFFF' },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [qrToken, size]);

  const handleDownload = () => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${jarId}-qr-label.png`;
    link.click();
  };

  return (
    <div className="flex flex-col items-center rounded-lg border border-border-hair bg-surface p-4 text-center break-inside-avoid">
      <div className="text-[11px] font-bold tracking-wider text-petrol uppercase">{supplierName}</div>
      <div className="mt-1 font-mono text-lg font-bold text-ink tabular-nums">{jarId}</div>
      {dataUrl ? (
        <img
          src={dataUrl}
          alt={`QR code for ${jarId}`}
          style={{ width: size, height: size }}
          className="my-2 rounded border border-border-hair bg-white"
        />
      ) : (
        <div
          style={{ width: size, height: size }}
          className="my-2 flex items-center justify-center rounded border border-border-hair bg-porcelain text-xs text-ink-muted"
        >
          Generating QR...
        </div>
      )}
      <div className="max-w-full break-all font-mono text-[11px] text-ink-muted">{qrToken}</div>
      <div className="mt-1 text-[10px] font-medium text-ink-muted">20L Drinking Water • Scan to Verify</div>
      {showActions && (
        <div className="no-print mt-3 flex w-full gap-2">
          <button
            type="button"
            onClick={handleDownload}
            disabled={!dataUrl}
            aria-label={`Download PNG for ${jarId}`}
            className="tap-target flex flex-1 items-center justify-center gap-1.5 rounded-md border border-border-hair bg-porcelain px-3 py-2 text-xs font-semibold text-ink hover:bg-border-hair/40 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            PNG
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            aria-label={`Print QR for ${jarId}`}
            className="tap-target flex flex-1 items-center justify-center gap-1.5 rounded-md bg-petrol px-3 py-2 text-xs font-semibold text-white hover:bg-petrol-dark"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Print
          </button>
        </div>
      )}
    </div>
  );
};
