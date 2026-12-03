import React, { useRef } from 'react';
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react';
import { CreditCard, Download, Printer, Shield } from 'lucide-react';
import {
  BankClient,
  encodeCardQrPayload,
  formatMoney,
} from '../types/bank';

interface SchoolCardPreviewProps {
  client: BankClient;
  bankName?: string;
  showActions?: boolean;
  compact?: boolean;
}

export const SchoolCardPreview: React.FC<SchoolCardPreviewProps> = ({
  client,
  bankName = 'AulaBank Escolar',
  showActions = true,
  compact = false,
}) => {
  const hiddenCanvasWrapRef = useRef<HTMLDivElement>(null);
  const qrPayload = encodeCardQrPayload(client);
  const isCredit = client.cardType === 'credito';
  const availableCredit = Math.max(0, client.creditLimit - client.creditUsed);

  const handleDownloadCard = () => {
    const qrCanvas = hiddenCanvasWrapRef.current?.querySelector('canvas');
    if (!qrCanvas) return;

    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 560;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background
    ctx.fillStyle = isCredit ? '#18181b' : '#0f172a';
    ctx.beginPath();
    ctx.roundRect(0, 0, 960, 560, 32);
    ctx.fill();

    // Accent strip
    ctx.fillStyle = isCredit ? '#d97706' : '#059669';
    ctx.fillRect(0, 0, 960, 14);

    // Header text
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 32px sans-serif';
    ctx.fillText(bankName, 48, 82);

    ctx.fillStyle = isCredit ? '#fbbf24' : '#34d399';
    ctx.font = '600 20px monospace';
    ctx.fillText(
      isCredit ? 'TARJETA DE CRÉDITO ESCOLAR' : 'TARJETA DE DÉBITO ESCOLAR',
      48,
      118
    );

    // Account Number
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 18px sans-serif';
    ctx.fillText('NÚMERO DE CUENTA', 48, 210);
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 30px monospace';
    ctx.fillText(client.accountNumber, 48, 248);

    // Card Number
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 28px monospace';
    ctx.fillText(client.cardNumber, 48, 338);

    // Holder & Grade
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 17px sans-serif';
    ctx.fillText('TITULAR', 48, 430);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 28px sans-serif';
    ctx.fillText(client.fullName, 48, 468);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 20px sans-serif';
    ctx.fillText(`Grupo: ${client.gradeGroup}`, 48, 504);

    // QR white box on right
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(620, 120, 290, 320, 20);
    ctx.fill();

    ctx.drawImage(qrCanvas, 645, 140, 240, 240);

    ctx.fillStyle = '#0f172a';
    ctx.font = '600 17px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('ESCANEAR EN CAJA', 765, 418);

    const link = document.createElement('a');
    link.download = `tarjeta_${client.accountNumber}_${client.fullName.replace(/\s+/g, '_')}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-3">
      <div
        className={`relative overflow-hidden rounded-2xl border ${
          isCredit
            ? 'bg-zinc-900 border-zinc-700 text-white'
            : 'bg-slate-900 border-slate-800 text-white'
        } ${compact ? 'p-5' : 'p-6 sm:p-7'}`}
      >
        {/* Top accent line */}
        <div
          className={`absolute inset-x-0 top-0 h-1.5 ${
            isCredit ? 'bg-amber-500' : 'bg-emerald-500'
          }`}
        />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          {/* Left side: Card details */}
          <div className="flex-1 min-w-0 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg overflow-hidden bg-slate-800 border border-slate-700 shrink-0 flex items-center justify-center">
                <img
                  src="/src/assets/images/card_emblem_vault_1796319814097.jpg"
                  alt="Emblema bancario"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                  }}
                />
                <Shield className="w-5 h-5 text-amber-400 hidden" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold tracking-tight text-white truncate">
                  {bankName}
                </div>
                <div
                  className={`text-xs font-mono tracking-wide ${
                    isCredit ? 'text-amber-400' : 'text-emerald-400'
                  }`}
                >
                  {isCredit ? 'Tarjeta de Crédito' : 'Tarjeta de Débito'}
                  {!client.active && ' · BLOQUEADA'}
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-xs text-slate-400">Número de cuenta</div>
              <div className="font-mono text-lg font-semibold tracking-wider text-white tabular-nums">
                {client.accountNumber}
              </div>
            </div>

            <div className="font-mono text-sm sm:text-base tracking-widest text-slate-300 tabular-nums">
              {client.cardNumber}
            </div>

            <div className="flex flex-wrap items-end justify-between gap-4 pt-1">
              <div className="min-w-0">
                <div className="text-xs text-slate-400">Titular</div>
                <div className="text-base font-semibold text-white truncate">
                  {client.fullName}
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  Grupo {client.gradeGroup}
                </div>
              </div>

              <div className="text-right">
                <div className="text-xs text-slate-400">
                  {isCredit ? 'Crédito disponible' : 'Saldo disponible'}
                </div>
                <div className="font-mono text-lg font-bold text-white tabular-nums">
                  {formatMoney(isCredit ? availableCredit : client.balance)}
                </div>
                {isCredit && (
                  <div className="text-xs text-amber-300 font-mono tabular-nums">
                    Deuda: {formatMoney(client.creditUsed)} / {formatMoney(client.creditLimit)}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right side: Scannable QR Code */}
          <div className="shrink-0 flex flex-col items-center bg-white rounded-xl p-3.5 text-slate-900 self-start sm:self-center">
            <QRCodeSVG
              value={qrPayload}
              size={compact ? 112 : 136}
              level="M"
              bgColor="#ffffff"
              fgColor="#0f172a"
            />
            <span className="mt-2 font-mono text-[11px] font-medium text-slate-700 tracking-tight whitespace-nowrap">
              {client.accountNumber}
            </span>
          </div>
        </div>
      </div>

      {/* Offscreen canvas for PNG export */}
      <div ref={hiddenCanvasWrapRef} className="hidden" aria-hidden="true">
        <QRCodeCanvas value={qrPayload} size={240} level="M" />
      </div>

      {showActions && (
        <div className="flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <CreditCard className="w-4 h-4 text-slate-400" />
            <span>Muestra este código QR frente a la cámara del cajero para operar.</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadCard}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Descargar PNG
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir tarjeta
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
