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
      color: { dark: '#0f172a', light: '#ffffff' },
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

  const handlePrint = () => {
    const printWin = window.open('', '_blank', 'width=420,height=520');
    if (!printWin) {
      window.print();
      return;
    }
    printWin.document.write(`
      <html>
        <head>
          <title>QR Label - ${jarId}</title>
          <style>
            body { font-family: system-ui, sans-serif; display: flex; justify-content: center; padding: 24px; }
            .label { border: 2px solid #0f172a; border-radius: 12px; padding: 20px; text-align: center; width: 280px; }
            .supplier { font-size: 12px; font-weight: 700; color: #0369a1; text-transform: uppercase; letter-spacing: 0.05em; }
            .jar-id { font-size: 22px; font-weight: 800; margin: 6px 0; font-family: monospace; }
            .token { font-size: 11px; color: #475569; font-family: monospace; word-break: break-all; }
            img { width: 200px; height: 200px; margin: 10px 0; }
            .footer { font-size: 10px; color: #64748b; margin-top: 8px; }
          </style>
        </head>
        <body>
          <div class="label">
            <div class="supplier">${supplierName}</div>
            <div class="jar-id">${jarId}</div>
            <img src="${dataUrl}" alt="${jarId}" />
            <div class="token">${qrToken}</div>
            <div class="footer">20L Packaged Drinking Water • Scan to Verify</div>
          </div>
          <script>window.onload = () => { window.print(); }</script>
        </body>
      </html>
    `);
    printWin.document.close();
  };

  return (
    <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-4">
      <div className="text-[11px] font-semibold tracking-wider text-sky-700 uppercase">
        {supplierName}
      </div>
      <div className="mt-1 font-mono text-lg font-bold text-slate-900">{jarId}</div>
      {dataUrl ? (
        <img
          src={dataUrl}
          alt={`QR code for ${jarId}`}
          style={{ width: size, height: size }}
          className="my-2 rounded border border-slate-100"
        />
      ) : (
        <div
          style={{ width: size, height: size }}
          className="my-2 flex items-center justify-center rounded bg-slate-100 text-xs text-slate-500"
        >
          Generating QR...
        </div>
      )}
      <div className="font-mono text-[11px] text-slate-500">{qrToken}</div>
      {showActions && (
        <div className="mt-3 flex w-full gap-2">
          <button
            type="button"
            onClick={handleDownload}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <Download className="h-3.5 w-3.5" />
            Download PNG
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-sky-700 px-3 py-2 text-xs font-medium text-white hover:bg-sky-800"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Label
          </button>
        </div>
      )}
    </div>
  );
};
