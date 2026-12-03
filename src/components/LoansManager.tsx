import React, { useState } from 'react';
import { CheckCircle2, Coins, Percent, Plus, Wallet } from 'lucide-react';
import {
  BankBusinessError,
  issueLoan,
  payLoanInstallment,
} from '../services/bankService';
import {
  BankClient,
  BankLoan,
  formatMoney,
  formatTimestamp,
  roundMoney,
  StaffRole,
} from '../types/bank';

interface LoansManagerProps {
  clients: BankClient[];
  loans: BankLoan[];
  defaultInterestRate: number;
  vaultBalance: number;
  operator: { uid: string; name: string; role: StaffRole };
}

export const LoansManager: React.FC<LoansManagerProps> = ({
  clients,
  loans,
  defaultInterestRate,
  vaultBalance,
  operator,
}) => {
  const [clientId, setClientId] = useState(clients[0]?.id || '');
  const [principal, setPrincipal] = useState(200);
  const [interestRate, setInterestRate] = useState(defaultInterestRate || 10);
  const [termWeeks, setTermWeeks] = useState(4);
  const [purpose, setPurpose] = useState('Proyecto de feria de ciencias');
  const [disbursementMethod, setDisbursementMethod] = useState<'cuenta' | 'efectivo'>('cuenta');
  const [issuing, setIssuing] = useState(false);
  const [loanError, setLoanError] = useState('');
  const [loanSuccess, setLoanSuccess] = useState('');

  // Payment panel state
  const [payingLoan, setPayingLoan] = useState<BankLoan | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [paySource, setPaySource] = useState<'efectivo' | 'cuenta'>('efectivo');
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState('');

  const [statusFilter, setStatusFilter] = useState<'all' | 'activo' | 'pagado'>('all');

  const interestAmount = roundMoney(principal * (interestRate / 100));
  const totalAmount = roundMoney(principal + interestAmount);
  const weeklyPayment = roundMoney(totalAmount / Math.max(1, termWeeks));
  const principalPct = totalAmount > 0 ? Math.round((principal / totalAmount) * 100) : 100;

  const handleIssueLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoanError('');
    setLoanSuccess('');

    const targetClientId = clientId || clients[0]?.id;
    if (!targetClientId) {
      setLoanError('Primero registra al menos un cliente escolar.');
      return;
    }

    setIssuing(true);
    try {
      const created = await issueLoan(
        {
          clientId: targetClientId,
          principal,
          interestRate,
          termWeeks,
          purpose,
          disbursementMethod,
        },
        operator
      );
      setLoanSuccess(
        `Préstamo otorgado a ${created.clientName} por ${formatMoney(created.principal)} (Total a pagar con interés: ${formatMoney(created.totalAmount)}).`
      );
    } catch (err) {
      setLoanError(
        err instanceof BankBusinessError
          ? err.message
          : 'No se pudo otorgar el préstamo.'
      );
    } finally {
      setIssuing(false);
    }
  };

  const handlePayLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingLoan) return;
    setPayError('');
    setPaying(true);
    try {
      await payLoanInstallment(
        {
          loanId: payingLoan.id,
          amount: Number(payAmount),
          paymentSource: paySource,
        },
        operator
      );
      setPayingLoan(null);
      setPayAmount('');
      setLoanSuccess('Abono al préstamo registrado correctamente.');
    } catch (err) {
      setPayError(
        err instanceof BankBusinessError
          ? err.message
          : 'No se pudo registrar el abono.'
      );
    } finally {
      setPaying(false);
    }
  };

  const filteredLoans = loans.filter((l) =>
    statusFilter === 'all' ? true : l.status === statusFilter
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900">
          Préstamos Escolares con Intereses
        </h2>
        <p className="text-sm text-slate-500">
          Calcula intereses en tiempo real, otorga préstamos desde la Cuenta Principal y recibe abonos semanales.
        </p>
      </div>

      {loanSuccess && (
        <div className="flex items-center gap-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{loanSuccess}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Loan Simulator & Issuance Form */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">
              Otorgar Nuevo Préstamo
            </h3>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              Bóveda: {formatMoney(vaultBalance)}
            </span>
          </div>

          <form onSubmit={handleIssueLoan} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Alumno solicitante
              </label>
              <select
                value={clientId || clients[0]?.id || ''}
                onChange={(e) => setClientId(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
              >
                {clients.length === 0 ? (
                  <option value="">Sin clientes registrados</option>
                ) : (
                  clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} ({c.accountNumber})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                <span>Monto solicitado (Capital)</span>
                <span className="font-mono text-slate-900 tabular-nums">
                  {formatMoney(principal)}
                </span>
              </div>
              <input
                type="range"
                min={20}
                max={2000}
                step={10}
                value={Math.min(2000, Math.max(20, principal))}
                onChange={(e) => setPrincipal(Number(e.target.value))}
                className="w-full accent-emerald-600 mb-2"
              />
              <input
                type="number"
                min={1}
                step="1"
                required
                value={principal}
                onChange={(e) => setPrincipal(Math.max(1, Number(e.target.value)))}
                className="w-full px-3 py-1.5 text-sm font-mono border border-slate-200 rounded-lg tabular-nums"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                  <span>Tasa de interés</span>
                  <span className="font-mono text-amber-700 tabular-nums">
                    {interestRate}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={50}
                  step={1}
                  value={interestRate}
                  onChange={(e) => setInterestRate(Number(e.target.value))}
                  className="w-full accent-amber-600 mb-1"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                  <span>Plazo (semanas)</span>
                  <span className="font-mono text-slate-900 tabular-nums">
                    {termWeeks} sem
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={24}
                  step={1}
                  value={termWeeks}
                  onChange={(e) => setTermWeeks(Number(e.target.value))}
                  className="w-full accent-slate-800 mb-1"
                />
              </div>
            </div>

            {/* Educational Visual Breakdown Bar */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>Desglose educativo del préstamo</span>
                <span className="font-mono text-slate-900 tabular-nums">
                  Total: {formatMoney(totalAmount)}
                </span>
              </div>

              <div className="h-3 w-full rounded-md overflow-hidden flex bg-slate-200">
                <div
                  style={{ width: `${principalPct}%` }}
                  className="bg-slate-900 transition-all"
                  title="Capital"
                />
                <div
                  style={{ width: `${100 - principalPct}%` }}
                  className="bg-amber-500 transition-all"
                  title="Interés"
                />
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div>
                  <div className="text-slate-500">Capital</div>
                  <div className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatMoney(principal)}
                  </div>
                </div>
                <div>
                  <div className="text-amber-700">Interés ({interestRate}%)</div>
                  <div className="font-mono font-semibold text-amber-700 tabular-nums">
                    +{formatMoney(interestAmount)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Cuota semanal</div>
                  <div className="font-mono font-semibold text-emerald-700 tabular-nums">
                    {formatMoney(weeklyPayment)}
                  </div>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Motivo del préstamo
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="Ej. Material para maqueta"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Entrega del dinero
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDisbursementMethod('cuenta')}
                  className={`py-2 px-3 text-xs font-medium rounded-lg border cursor-pointer ${
                    disbursementMethod === 'cuenta'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  Depositar a su cuenta
                </button>
                <button
                  type="button"
                  onClick={() => setDisbursementMethod('efectivo')}
                  className={`py-2 px-3 text-xs font-medium rounded-lg border cursor-pointer ${
                    disbursementMethod === 'efectivo'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  Entregar en efectivo
                </button>
              </div>
            </div>

            {loanError && (
              <div className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {loanError}
              </div>
            )}

            <button
              type="submit"
              disabled={issuing || clients.length === 0}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-500 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {issuing ? 'Autorizando préstamo...' : 'Autorizar y emitir préstamo'}
            </button>
          </form>
        </div>

        {/* Right: Active Loans List & Repayment Modal */}
        <div className="lg:col-span-7 space-y-4">
          {payingLoan && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-amber-950">
                    Registrar Abono · {payingLoan.clientName}
                  </h4>
                  <p className="text-xs text-amber-800 font-mono tabular-nums">
                    Saldo pendiente: {formatMoney(payingLoan.remainingBalance)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPayingLoan(null)}
                  className="text-xs font-medium text-amber-800 hover:text-amber-950 cursor-pointer"
                >
                  Cancelar
                </button>
              </div>

              <form onSubmit={handlePayLoan} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div>
                  <label className="block text-xs font-semibold text-amber-900 mb-1">
                    Monto a abonar ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={payingLoan.remainingBalance}
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-amber-300 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-amber-900 mb-1">
                    Forma de pago
                  </label>
                  <select
                    value={paySource}
                    onChange={(e) => setPaySource(e.target.value as 'efectivo' | 'cuenta')}
                    className="w-full px-3 py-2 text-sm bg-white border border-amber-300 rounded-lg"
                  >
                    <option value="efectivo">Efectivo en ventanilla</option>
                    <option value="cuenta">Descontar de su cuenta</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={paying}
                  className="py-2 px-4 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                >
                  {paying ? 'Aplicando...' : 'Confirmar abono'}
                </button>
              </form>

              {payError && (
                <p className="text-xs font-medium text-red-700">{payError}</p>
              )}
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-slate-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Cartera de Préstamos
                </h3>
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(['all', 'activo', 'pagado'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                      statusFilter === st
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {st === 'all' ? 'Todos' : st === 'activo' ? 'Activos' : 'Pagados'}
                  </button>
                ))}
              </div>
            </div>

            {filteredLoans.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <Coins className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm text-slate-500">
                  No hay préstamos en esta categoría todavía.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredLoans.map((loan) => {
                  const progressPct =
                    loan.totalAmount > 0
                      ? Math.min(100, Math.round((loan.paidAmount / loan.totalAmount) * 100))
                      : 0;
                  return (
                    <div key={loan.id} className="p-4 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-slate-900">
                              {loan.clientName}
                            </span>
                            <span className="font-mono text-xs text-slate-500">
                              · {loan.accountNumber}
                            </span>
                          </div>
                          <div className="text-xs text-slate-600 mt-0.5">
                            {loan.purpose} · Plazo {loan.termWeeks} sem · {formatTimestamp(loan.createdAt)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div
                            className={`text-xs font-semibold ${
                              loan.status === 'pagado'
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {loan.status === 'pagado' ? 'Liquidado' : 'Activo'}
                          </div>
                          <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                            Resta {formatMoney(loan.remainingBalance)}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                          <div
                            style={{ width: `${progressPct}%` }}
                            className="h-full bg-emerald-600 transition-all"
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 font-mono tabular-nums">
                          <span>
                            Capital: {formatMoney(loan.principal)} · Interés ({loan.interestRate}%):{' '}
                            {formatMoney(loan.interestAmount)}
                          </span>
                          <span>
                            Pagado: {formatMoney(loan.paidAmount)} / {formatMoney(loan.totalAmount)}
                          </span>
                        </div>
                      </div>

                      {loan.status !== 'pagado' && (
                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setPayingLoan(loan);
                              setPayAmount(
                                String(
                                  Math.min(
                                    loan.remainingBalance,
                                    roundMoney(loan.totalAmount / loan.termWeeks)
                                  )
                                )
                              );
                              setPayError('');
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                          >
                            <Percent className="w-3.5 h-3.5" />
                            Abonar / Pagar
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
