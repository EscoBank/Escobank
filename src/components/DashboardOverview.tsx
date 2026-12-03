import React, { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Landmark,
  Percent,
  Search,
  Users,
  Wallet,
} from 'lucide-react';
import {
  BankClient,
  BankLoan,
  BankTransaction,
  formatMoney,
  formatTimestamp,
  TransactionType,
  TX_LABELS,
  VaultConfig,
} from '../types/bank';

interface DashboardOverviewProps {
  vault: VaultConfig | null;
  clients: BankClient[];
  loans: BankLoan[];
  transactions: BankTransaction[];
  onNavigate: (tab: string) => void;
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  vault,
  clients,
  loans,
  transactions,
  onNavigate,
}) => {
  const [txFilter, setTxFilter] = useState<'all' | TransactionType>('all');
  const [searchTx, setSearchTx] = useState('');

  const activeLoans = loans.filter((l) => l.status === 'activo');
  const activeLoansReceivable = activeLoans.reduce(
    (sum, l) => sum + l.remainingBalance,
    0
  );

  const filteredTx = transactions.filter((tx) => {
    if (txFilter !== 'all' && tx.type !== txFilter) return false;
    if (searchTx.trim()) {
      const q = searchTx.trim().toLowerCase();
      return (
        tx.clientName.toLowerCase().includes(q) ||
        tx.accountNumber.toLowerCase().includes(q) ||
        tx.description.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Cuenta Principal (Bóveda)</span>
            <Landmark className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {formatMoney(vault?.vaultBalance ?? 0)}
          </div>
          <div className="text-xs text-slate-500">
            Reserva líquida disponible · {vault?.currencyName ?? 'EscoPesos'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Ahorro de Clientes</span>
            <Users className="w-4 h-4 text-slate-600" />
          </div>
          <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {formatMoney(vault?.totalDeposits ?? 0)}
          </div>
          <div className="text-xs text-slate-500">
            {clients.length} {clients.length === 1 ? 'cuenta activa' : 'cuentas registradas'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Préstamos por Cobrar</span>
            <Wallet className="w-4 h-4 text-amber-600" />
          </div>
          <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {formatMoney(activeLoansReceivable)}
          </div>
          <div className="text-xs text-slate-500">
            {activeLoans.length} {activeLoans.length === 1 ? 'préstamo activo' : 'préstamos activos'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Intereses Ganados</span>
            <Percent className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="font-mono text-2xl font-bold text-emerald-700 tabular-nums">
            +{formatMoney(vault?.totalInterestEarned ?? 0)}
          </div>
          <div className="text-xs text-slate-500">
            Tasa base actual: {vault?.defaultInterestRate ?? 10}%
          </div>
        </div>
      </div>

      {/* Live Educational Monetary Circuit */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Circuito del Dinero en el Banco Escolar
            </h2>
            <p className="text-sm text-slate-500">
              Observa en tiempo real cómo circula el dinero entre la bóveda, los alumnos y los préstamos.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('aprende')}
            className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            Ver guía didáctica
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-1.5">
            <div className="text-xs font-semibold text-slate-700">
              01. Depósitos de Ahorro
            </div>
            <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
              {formatMoney(vault?.totalDeposits ?? 0)}
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Cuando un alumno deposita efectivo en ventanilla, su saldo sube y ese dinero resguardado entra a la Bóveda Principal.
            </p>
          </div>

          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-1.5">
            <div className="text-xs font-semibold text-slate-700">
              02. Crédito y Préstamos
            </div>
            <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
              {formatMoney(vault?.totalLoansIssued ?? 0)}
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              El banco presta parte de su reserva para proyectos o materiales escolares, pactando un plazo y un interés justo.
            </p>
          </div>

          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-1.5">
            <div className="text-xs font-semibold text-slate-700">
              03. Retorno con Intereses
            </div>
            <div className="font-mono text-lg font-bold text-emerald-700 tabular-nums">
              +{formatMoney(vault?.totalInterestEarned ?? 0)}
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Al abonar un préstamo, el capital regresa a la bóveda y el interés se convierte en ganancia para fortalecer el banco.
            </p>
          </div>
        </div>
      </div>

      {/* Recent Ledger Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Libro Mayor de Movimientos
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Historial inmutable de ingresos, retiros, pagos QR y préstamos.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTx}
                onChange={(e) => setSearchTx(e.target.value)}
                placeholder="Buscar alumno o cuenta..."
                className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>

            <select
              value={txFilter}
              onChange={(e) => setTxFilter(e.target.value as 'all' | TransactionType)}
              className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="all">Todos los movimientos</option>
              <option value="deposito">Depósitos</option>
              <option value="retiro">Retiros</option>
              <option value="pago_tarjeta">Pagos con QR</option>
              <option value="prestamo_otorgado">Préstamos otorgados</option>
              <option value="abono_prestamo">Abonos a préstamo</option>
              <option value="fondeo_boveda">Fondeos de bóveda</option>
            </select>
          </div>
        </div>

        {filteredTx.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700">
              No hay movimientos que mostrar todavía.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('pos')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-500 transition-colors cursor-pointer"
            >
              Ir a Terminal POS / QR
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Fecha</th>
                  <th className="py-2.5 px-4">Tipo</th>
                  <th className="py-2.5 px-4">Cuenta / Titular</th>
                  <th className="py-2.5 px-4">Concepto</th>
                  <th className="py-2.5 px-4">Atendió</th>
                  <th className="py-2.5 px-4 text-right">Monto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredTx.slice(0, 40).map((tx) => {
                  const meta = TX_LABELS[tx.type];
                  return (
                    <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 px-4 text-xs text-slate-500 font-mono whitespace-nowrap">
                        {formatTimestamp(tx.createdAt)}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-medium whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 ${
                            meta.tone === 'emerald'
                              ? 'text-emerald-700'
                              : meta.tone === 'crimson'
                              ? 'text-red-700'
                              : meta.tone === 'amber'
                              ? 'text-amber-700'
                              : 'text-slate-700'
                          }`}
                        >
                          {meta.sign === '+' ? (
                            <ArrowDownLeft className="w-3.5 h-3.5" />
                          ) : meta.sign === '-' ? (
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          ) : null}
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="text-xs font-semibold text-slate-900">
                          {tx.clientName}
                        </div>
                        <div className="text-xs font-mono text-slate-500">
                          {tx.accountNumber}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600 max-w-xs truncate">
                        {tx.description}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-500 whitespace-nowrap">
                        {tx.operatorName} · {tx.operatorRole === 'gerente' ? 'Gerente' : 'Cajero'}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono text-xs font-bold tabular-nums whitespace-nowrap ${
                          meta.tone === 'emerald'
                            ? 'text-emerald-700'
                            : meta.tone === 'crimson'
                            ? 'text-red-700'
                            : 'text-slate-900'
                        }`}
                      >
                        {meta.sign !== '·' ? meta.sign : ''}
                        {formatMoney(tx.amount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
