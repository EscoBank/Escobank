import React from 'react';
import {
  BankClient,
  BankLoan,
  BankTransaction,
  formatMoney,
  formatTimestamp,
  TX_LABELS,
} from '../types/bank';
import { SchoolCardPreview } from './SchoolCardPreview';

interface StudentPortalProps {
  client: BankClient;
  loans: BankLoan[];
  transactions: BankTransaction[];
}

export const StudentPortal: React.FC<StudentPortalProps> = ({
  client,
  loans,
  transactions,
}) => {
  const activeLoans = loans.filter((l) => l.status === 'activo');

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Hola, {client.fullName}
        </h1>
        <p className="text-sm text-slate-500">
          Cuenta {client.accountNumber} · Grupo {client.gradeGroup} · Muestra tu QR al cajero para realizar operaciones.
        </p>
      </div>

      <SchoolCardPreview client={client} />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Active loans */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">
            Mis Préstamos Activos
          </h2>
          {activeLoans.length === 0 ? (
            <p className="text-xs text-slate-500">
              No tienes préstamos pendientes por pagar.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {activeLoans.map((l) => (
                <div key={l.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-semibold text-slate-900">{l.purpose}</div>
                    <div className="text-slate-500 font-mono">
                      Interés {l.interestRate}% · Plazo {l.termWeeks} sem
                    </div>
                  </div>
                  <div className="text-right font-mono font-bold text-amber-700 tabular-nums">
                    Resta {formatMoney(l.remainingBalance)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent transactions */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">
            Últimos Movimientos
          </h2>
          {transactions.length === 0 ? (
            <p className="text-xs text-slate-500">
              Aún no hay movimientos registrados en tu cuenta.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {transactions.slice(0, 8).map((tx) => {
                const meta = TX_LABELS[tx.type];
                return (
                  <div key={tx.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 truncate">
                        {meta.label}
                      </div>
                      <div className="text-slate-500 truncate">
                        {tx.description} · {formatTimestamp(tx.createdAt)}
                      </div>
                    </div>
                    <div className="font-mono font-bold text-slate-900 tabular-nums shrink-0">
                      {meta.sign !== '·' ? meta.sign : ''}
                      {formatMoney(tx.amount)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
