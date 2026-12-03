import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Camera,
  CameraOff,
  CheckCircle2,
  CreditCard,
  FileImage,
  Receipt,
  Search,
  ShoppingBag,
  X,
} from 'lucide-react';
import {
  BankBusinessError,
  processClientTransaction,
} from '../services/bankService';
import {
  BankClient,
  BankTransaction,
  decodeCardQrPayload,
  formatMoney,
  PaymentMethod,
  StaffRole,
  TransactionType,
} from '../types/bank';
import { SchoolCardPreview } from './SchoolCardPreview';

interface QrPosTerminalProps {
  clients: BankClient[];
  bankName: string;
  operator: { uid: string; name: string; role: StaffRole };
}

type PosActionType = 'deposito' | 'retiro' | 'pago_tarjeta' | 'pago_credito';

function playScanBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.16);
  } catch {
    // Ignore audio context restriction errors
  }
}

export const QrPosTerminal: React.FC<QrPosTerminalProps> = ({
  clients,
  bankName,
  operator,
}) => {
  const scannerRegionId = 'aulabank-qr-reader';
  const qrInstanceRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameras, setCameras] = useState<{ id: string; label: string }[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [scanFeedback, setScanFeedback] = useState<string>('');
  const [scanError, setScanError] = useState<string>('');

  const [manualQuery, setManualQuery] = useState('');
  const [selectedClientId, setSelectedClientId] = useState<string>('');

  const [actionType, setActionType] = useState<PosActionType>('deposito');
  const [amountInput, setAmountInput] = useState<string>('');
  const [descriptionInput, setDescriptionInput] = useState<string>('');
  const [creditPayMethod, setCreditPayMethod] = useState<'efectivo' | 'sistema'>('efectivo');
  const [submitting, setSubmitting] = useState(false);
  const [opError, setOpError] = useState('');
  const [lastReceipt, setLastReceipt] = useState<BankTransaction | null>(null);

  const selectedClient = clients.find((c) => c.id === selectedClientId) || null;

  const stopCamera = async () => {
    try {
      if (qrInstanceRef.current && qrInstanceRef.current.isScanning) {
        await qrInstanceRef.current.stop();
      }
    } catch {
      // Ignore stop errors
    } finally {
      setCameraActive(false);
    }
  };

  useEffect(() => {
    return () => {
      if (qrInstanceRef.current && qrInstanceRef.current.isScanning) {
        qrInstanceRef.current.stop().catch(() => {});
      }
    };
  }, []);

  const handleDecodedQrText = (rawText: string) => {
    const parsed = decodeCardQrPayload(rawText);
    if (!parsed) {
      setScanError('El código QR escaneado no pertenece a una tarjeta de AulaBank.');
      return;
    }

    const matched = clients.find(
      (c) => c.id === parsed.clientId && c.accountNumber === parsed.accountNumber
    );
    if (!matched) {
      setScanError(`No se encontró la cuenta ${parsed.accountNumber} en el sistema.`);
      return;
    }
    if (matched.cardToken !== parsed.cardToken) {
      setScanError(
        `Esta tarjeta QR de ${matched.fullName} fue reemplazada por una nueva. Solicita la tarjeta vigente.`
      );
      return;
    }
    if (!matched.active) {
      setScanError(`La tarjeta de ${matched.fullName} (${matched.accountNumber}) está bloqueada.`);
      return;
    }

    playScanBeep();
    setScanError('');
    setScanFeedback(`Tarjeta leída: ${matched.fullName} · ${matched.accountNumber}`);
    setSelectedClientId(matched.id);
    setLastReceipt(null);
    setOpError('');
    stopCamera();
  };

  const startCamera = async () => {
    setScanError('');
    setScanFeedback('');
    setCameraStarting(true);

    try {
      const devices = await Html5Qrcode.getCameras();
      if (!devices || devices.length === 0) {
        setScanError(
          'No se detectó cámara disponible. Puedes subir una imagen del QR o buscar por número de cuenta.'
        );
        setCameraStarting(false);
        return;
      }

      setCameras(devices);
      const camId =
        selectedCameraId ||
        devices.find((d) => /back|rear|trasera|environment/i.test(d.label))?.id ||
        devices[0].id;
      setSelectedCameraId(camId);

      if (!qrInstanceRef.current) {
        qrInstanceRef.current = new Html5Qrcode(scannerRegionId);
      }

      if (qrInstanceRef.current.isScanning) {
        await qrInstanceRef.current.stop();
      }

      await qrInstanceRef.current.start(
        camId,
        { fps: 10, qrbox: { width: 230, height: 230 } },
        (decodedText) => {
          handleDecodedQrText(decodedText);
        },
        () => {
          // Per-frame decode misses are normal
        }
      );

      setCameraActive(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setScanError(
        `No se pudo iniciar la cámara (${msg}). Revisa los permisos del navegador o usa búsqueda manual.`
      );
    } finally {
      setCameraStarting(false);
    }
  };

  const handleScanImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setScanError('');
    try {
      await stopCamera();
      if (!qrInstanceRef.current) {
        qrInstanceRef.current = new Html5Qrcode(scannerRegionId);
      }
      const decoded = await qrInstanceRef.current.scanFile(file, true);
      handleDecodedQrText(decoded);
    } catch {
      setScanError('No se pudo leer ningún código QR válido en la imagen seleccionada.');
    }
  };

  const defaultDescriptionFor = (type: PosActionType): string => {
    if (type === 'deposito') return 'Depósito en efectivo en ventanilla';
    if (type === 'retiro') return 'Retiro de efectivo en ventanilla';
    if (type === 'pago_tarjeta') return 'Pago con tarjeta QR en establecimiento escolar';
    return 'Abono a saldo de tarjeta de crédito';
  };

  const handleSubmitOperation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient) return;

    setOpError('');
    const parsedAmount = Number(amountInput);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setOpError('Ingresa un monto válido mayor a $0.00.');
      return;
    }

    const paymentMethod: PaymentMethod =
      actionType === 'pago_tarjeta'
        ? 'qr_tarjeta'
        : actionType === 'pago_credito'
        ? creditPayMethod
        : 'efectivo';

    setSubmitting(true);
    try {
      const { transaction } = await processClientTransaction(
        {
          clientId: selectedClient.id,
          type: actionType as Extract<TransactionType, PosActionType>,
          amount: parsedAmount,
          description: descriptionInput.trim() || defaultDescriptionFor(actionType),
          paymentMethod,
        },
        operator
      );
      setLastReceipt(transaction);
      setAmountInput('');
      setDescriptionInput('');
    } catch (err) {
      if (err instanceof BankBusinessError) {
        setOpError(err.message);
      } else {
        setOpError('No se pudo completar la transacción. Verifica los datos e intenta de nuevo.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const filteredManualClients = manualQuery.trim()
    ? clients
        .filter((c) => {
          const q = manualQuery.trim().toLowerCase();
          return (
            c.fullName.toLowerCase().includes(q) ||
            c.accountNumber.toLowerCase().includes(q)
          );
        })
        .slice(0, 6)
    : clients.slice(0, 6);

  const parsedAmountPreview = Number(amountInput) || 0;
  const projectedDebitBalance = selectedClient
    ? actionType === 'deposito'
      ? selectedClient.balance + parsedAmountPreview
      : actionType === 'retiro' || (actionType === 'pago_tarjeta' && selectedClient.cardType === 'debito')
      ? selectedClient.balance - parsedAmountPreview
      : selectedClient.balance
    : 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Camera QR Scanner + Manual Lookup */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Lector de Tarjeta QR
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Escanea la tarjeta del alumno con la cámara como si fuera una terminal real.
            </p>
          </div>
          {cameraActive && (
            <button
              type="button"
              onClick={stopCamera}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CameraOff className="w-3.5 h-3.5" />
              Detener
            </button>
          )}
        </div>

        {/* Camera viewport */}
        <div className="relative rounded-xl overflow-hidden bg-slate-950 border border-slate-800 min-h-[260px] flex items-center justify-center">
          <div id={scannerRegionId} className="w-full" />
          {!cameraActive && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-slate-950/95">
              <div className="w-12 h-12 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center mb-3">
                <Camera className="w-6 h-6 text-emerald-400" />
              </div>
              <p className="text-sm font-medium text-white mb-1">
                Cámara lista para escanear
              </p>
              <p className="text-xs text-slate-400 max-w-xs mb-4">
                Acerca el código QR de la tarjeta escolar frente a la cámara web.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={cameraStarting}
                  onClick={startCamera}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-500 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  {cameraStarting ? 'Iniciando cámara...' : 'Activar cámara'}
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-200 bg-slate-800 border border-slate-700 rounded-lg hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileImage className="w-4 h-4" />
                  Subir imagen QR
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleScanImageFile}
                  className="hidden"
                />
              </div>
            </div>
          )}
        </div>

        {cameras.length > 1 && (
          <div className="flex items-center gap-2">
            <label htmlFor="pos-camera-select" className="text-xs font-medium text-slate-600 whitespace-nowrap">
              Cámara:
            </label>
            <select
              id="pos-camera-select"
              value={selectedCameraId}
              onChange={(e) => setSelectedCameraId(e.target.value)}
              className="flex-1 text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-800"
            >
              {cameras.map((cam) => (
                <option key={cam.id} value={cam.id}>
                  {cam.label || cam.id}
                </option>
              ))}
            </select>
          </div>
        )}

        {scanFeedback && (
          <div className="flex items-center gap-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{scanFeedback}</span>
          </div>
        )}

        {scanError && (
          <div className="flex items-start justify-between gap-2 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-lg px-3 py-2.5">
            <span>{scanError}</span>
            <button
              type="button"
              onClick={() => setScanError('')}
              className="text-red-500 hover:text-red-700 cursor-pointer"
              aria-label="Cerrar alerta"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Fallback manual client lookup */}
        <div className="pt-4 border-t border-slate-200 space-y-3">
          <div className="text-xs font-semibold text-slate-700">
            Búsqueda manual por cuenta o nombre
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={manualQuery}
              onChange={(e) => setManualQuery(e.target.value)}
              placeholder="Ej. ESC-1001 o Sofía..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
            />
          </div>
          {filteredManualClients.length > 0 ? (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
              {filteredManualClients.map((client) => {
                const isSelected = client.id === selectedClientId;
                return (
                  <button
                    key={client.id}
                    type="button"
                    onClick={() => {
                      setSelectedClientId(client.id);
                      setScanFeedback(`Cuenta seleccionada: ${client.fullName} · ${client.accountNumber}`);
                      setScanError('');
                      setLastReceipt(null);
                      setOpError('');
                    }}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors cursor-pointer ${
                      isSelected ? 'bg-emerald-50' : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">
                        {client.fullName}
                      </div>
                      <div className="text-xs text-slate-500 font-mono">
                        {client.accountNumber} · {client.cardType === 'credito' ? 'Crédito' : 'Débito'}
                      </div>
                    </div>
                    <div className="text-right font-mono text-xs font-semibold text-slate-900 tabular-nums shrink-0">
                      {formatMoney(client.balance)}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              No hay clientes registrados aún. Da de alta un alumno en la sección Clientes.
            </p>
          )}
        </div>
      </div>

      {/* Right Column: Loaded Card & Cashier Operation Panel */}
      <div className="lg:col-span-7 space-y-6">
        {selectedClient ? (
          <>
            <SchoolCardPreview
              client={selectedClient}
              bankName={bankName}
              showActions={false}
              compact
            />

            {/* Operation Form */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-base font-bold text-slate-900">
                  Operación en Ventanilla
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedClientId('');
                    setLastReceipt(null);
                    setScanFeedback('');
                  }}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Cambiar tarjeta
                </button>
              </div>

              {/* Action Type Segmented Selector */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setActionType('deposito');
                    setOpError('');
                  }}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    actionType === 'deposito'
                      ? 'bg-white text-emerald-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ArrowDownLeft className="w-3.5 h-3.5" />
                  Ingresar efectivo
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActionType('retiro');
                    setOpError('');
                  }}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    actionType === 'retiro'
                      ? 'bg-white text-red-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  Retirar efectivo
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActionType('pago_tarjeta');
                    setOpError('');
                  }}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    actionType === 'pago_tarjeta'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  Cobro con QR
                </button>
                {selectedClient.cardType === 'credito' && (
                  <button
                    type="button"
                    onClick={() => {
                      setActionType('pago_credito');
                      setOpError('');
                    }}
                    className={`flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      actionType === 'pago_credito'
                        ? 'bg-white text-amber-700 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    Pagar crédito
                  </button>
                )}
              </div>

              <form onSubmit={handleSubmitOperation} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Monto de la operación
                  </label>
                  <div className="flex flex-wrap gap-2 mb-2.5">
                    {[10, 20, 50, 100, 200, 500].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setAmountInput(String(preset))}
                        className="px-3 py-1.5 text-xs font-mono font-medium bg-slate-50 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer tabular-nums"
                      >
                        +${preset}
                      </button>
                    ))}
                  </div>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-slate-500 font-semibold">
                      $
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                      placeholder="0.00"
                      className="w-full pl-8 pr-4 py-2.5 font-mono text-lg font-semibold bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 tabular-nums"
                    />
                  </div>
                </div>

                {actionType === 'pago_credito' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Método de abono a tarjeta de crédito
                    </label>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setCreditPayMethod('efectivo')}
                        className={`flex-1 py-2 px-3 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                          creditPayMethod === 'efectivo'
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        Efectivo en ventanilla
                      </button>
                      <button
                        type="button"
                        onClick={() => setCreditPayMethod('sistema')}
                        className={`flex-1 py-2 px-3 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                          creditPayMethod === 'sistema'
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        Descontar de saldo ({formatMoney(selectedClient.balance)})
                      </button>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Concepto / Descripción
                  </label>
                  <input
                    type="text"
                    maxLength={150}
                    value={descriptionInput}
                    onChange={(e) => setDescriptionInput(e.target.value)}
                    placeholder={defaultDescriptionFor(actionType)}
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
                  />
                </div>

                {/* Live Impact Summary */}
                <div className="flex flex-wrap items-center justify-between gap-4 py-3 px-4 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                  <span className="text-slate-600">
                    {actionType === 'pago_tarjeta' && selectedClient.cardType === 'credito'
                      ? 'Crédito disponible después:'
                      : actionType === 'pago_credito'
                      ? 'Deuda de crédito después:'
                      : 'Saldo estimado en cuenta después:'}
                  </span>
                  <span className="font-mono font-bold text-slate-900 text-sm tabular-nums">
                    {actionType === 'pago_tarjeta' && selectedClient.cardType === 'credito'
                      ? formatMoney(
                          selectedClient.creditLimit -
                            selectedClient.creditUsed -
                            parsedAmountPreview
                        )
                      : actionType === 'pago_credito'
                      ? formatMoney(
                          Math.max(0, selectedClient.creditUsed - parsedAmountPreview)
                        )
                      : formatMoney(projectedDebitBalance)}
                  </span>
                </div>

                {opError && (
                  <div className="text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                    {opError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-500 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {submitting
                    ? 'Procesando transacción...'
                    : actionType === 'deposito'
                    ? 'Confirmar depósito en efectivo'
                    : actionType === 'retiro'
                    ? 'Confirmar retiro de efectivo'
                    : actionType === 'pago_tarjeta'
                    ? 'Autorizar cobro con tarjeta QR'
                    : 'Registrar pago a tarjeta de crédito'}
                </button>
              </form>
            </div>

            {/* Instant Digital Receipt */}
            {lastReceipt && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm">
                    <Receipt className="w-4 h-4 text-emerald-700" />
                    Comprobante de Operación Exitosa
                  </div>
                  <span className="font-mono text-xs text-emerald-800">
                    Folio {lastReceipt.id.slice(-8).toUpperCase()}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <div className="text-emerald-700">Cliente</div>
                    <div className="font-semibold text-emerald-950 truncate">
                      {lastReceipt.clientName}
                    </div>
                  </div>
                  <div>
                    <div className="text-emerald-700">Cuenta</div>
                    <div className="font-mono font-semibold text-emerald-950">
                      {lastReceipt.accountNumber}
                    </div>
                  </div>
                  <div>
                    <div className="text-emerald-700">Monto</div>
                    <div className="font-mono font-bold text-emerald-950 tabular-nums">
                      {formatMoney(lastReceipt.amount)}
                    </div>
                  </div>
                  <div>
                    <div className="text-emerald-700">Saldo resultante</div>
                    <div className="font-mono font-bold text-emerald-950 tabular-nums">
                      {formatMoney(lastReceipt.balanceAfter)}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
            <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
              <CreditCard className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900">
              Ninguna tarjeta seleccionada
            </h3>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              Activa la cámara para escanear el código QR de la tarjeta escolar de un alumno, o búscalo manualmente por nombre o número de cuenta en el panel izquierdo.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
