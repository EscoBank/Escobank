import React, { useState } from 'react';
import { CreditCard, Landmark, Percent, QrCode, Users } from 'lucide-react';
import { formatMoney, roundMoney } from '../types/bank';

export const LearnMonetarySystem: React.FC = () => {
  const [simAmount, setSimAmount] = useState(200);
  const [simRate, setSimRate] = useState(10);
  const [simWeeks, setSimWeeks] = useState(4);

  const interest = roundMoney(simAmount * (simRate / 100));
  const total = roundMoney(simAmount + interest);
  const weekly = roundMoney(total / Math.max(1, simWeeks));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900">
          ¿Cómo funciona nuestro Banco Escolar?
        </h2>
        <p className="text-sm text-slate-500">
          Guía visual interactiva para comprender el dinero, el ahorro, los préstamos con interés y las tarjetas QR.
        </p>
      </div>

      {/* 3 Roles & Vault Flow */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <div className="w-9 h-9 rounded-lg bg-slate-900 text-white flex items-center justify-center">
            <Landmark className="w-4 h-4" />
          </div>
          <h3 className="text-sm font-bold text-slate-900">
            01. Cuenta Principal y Gerente
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            La bóveda guarda la reserva total del salón. El Gerente cuida que haya suficiente dinero para prestar y asigna efectivo a las cajas de los cajeros.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center">
            <QrCode className="w-4 h-4" />
          </div>
          <h3 className="text-sm font-bold text-slate-900">
            02. Cajeros y Terminal QR
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Los Cajeros reciben el dinero físico en ventanilla, escanean la tarjeta QR del alumno con la cámara y registran depósitos, retiros y pagos.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <div className="w-9 h-9 rounded-lg bg-amber-600 text-white flex items-center justify-center">
            <Users className="w-4 h-4" />
          </div>
          <h3 className="text-sm font-bold text-slate-900">
            03. Clientes y Número de Cuenta
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Cada alumno tiene un número de cuenta único (ESC-XXXX) y una tarjeta con QR para ahorrar, comprar en la tiendita escolar o pedir un préstamo.
          </p>
        </div>
      </div>

      {/* Interactive Split: Debit vs Credit + Interest Sandbox */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-base font-bold text-slate-900">
            <CreditCard className="w-5 h-5 text-slate-700" />
            Tarjeta de Débito vs. Tarjeta de Crédito
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50 space-y-2">
              <div className="text-xs font-bold text-emerald-800">
                Tarjeta de Débito
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Gastas <strong>tu propio dinero ahorrado</strong>. Si tienes $150 en tu cuenta y pagas $40, te quedan $110. Nunca generas deudas.
              </p>
            </div>
            <div className="border border-slate-200 rounded-xl p-4 bg-amber-50/50 space-y-2">
              <div className="text-xs font-bold text-amber-800">
                Tarjeta de Crédito
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                El banco te <strong>presta dinero temporalmente</strong> hasta tu límite autorizado (ej. $300). Luego debes pagar lo que usaste.
              </p>
            </div>
          </div>
        </div>

        {/* Interactive Interest Lab */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Percent className="w-5 h-5 text-amber-600" />
            Laboratorio Interactivo de Intereses
          </div>
          <p className="text-xs text-slate-500">
            Mueve los controles para descubrir cuánto cuesta pedir un préstamo según el porcentaje de interés.
          </p>

          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                <span>Dinero prestado (Capital)</span>
                <span className="font-mono tabular-nums">{formatMoney(simAmount)}</span>
              </div>
              <input
                type="range"
                min={50}
                max={1000}
                step={50}
                value={simAmount}
                onChange={(e) => setSimAmount(Number(e.target.value))}
                className="w-full accent-slate-900"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                  <span>Tasa de interés</span>
                  <span className="font-mono text-amber-700 tabular-nums">{simRate}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={40}
                  step={5}
                  value={simRate}
                  onChange={(e) => setSimRate(Number(e.target.value))}
                  className="w-full accent-amber-600"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                  <span>Plazo en semanas</span>
                  <span className="font-mono tabular-nums">{simWeeks} sem</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={12}
                  step={1}
                  value={simWeeks}
                  onChange={(e) => setSimWeeks(Number(e.target.value))}
                  className="w-full accent-emerald-600"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-200 text-xs">
            <div>
              <div className="text-slate-500">Interés extra</div>
              <div className="font-mono text-base font-bold text-amber-700 tabular-nums">
                +{formatMoney(interest)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Total a devolver</div>
              <div className="font-mono text-base font-bold text-slate-900 tabular-nums">
                {formatMoney(total)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Abono por semana</div>
              <div className="font-mono text-base font-bold text-emerald-700 tabular-nums">
                {formatMoney(weekly)}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
