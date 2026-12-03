import React, { useEffect, useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  Landmark,
  Settings,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  assignCashToCashier,
  BankBusinessError,
  createStaffInvite,
  fundVault,
  revokeStaffInvite,
  updateStaffMember,
  updateVaultSettings,
} from '../services/bankService';
import {
  formatMoney,
  StaffInvite,
  StaffMember,
  StaffRole,
  VaultConfig,
} from '../types/bank';

interface VaultAndStaffManagerProps {
  mode: 'vault' | 'staff';
  vault: VaultConfig | null;
  staffMembers: StaffMember[];
  staffInvites: StaffInvite[];
  operator: { uid: string; name: string; role: StaffRole };
}

export const VaultAndStaffManager: React.FC<VaultAndStaffManagerProps> = ({
  mode,
  vault,
  staffMembers,
  staffInvites,
  operator,
}) => {
  const isGerente = operator.role === 'gerente';

  // Vault state
  const [fundAmount, setFundAmount] = useState('1000');
  const [fundDesc, setFundDesc] = useState('Emisión escolar de reserva inicial');
  const [bankName, setBankName] = useState(vault?.bankName || 'AulaBank Escolar');
  const [currencyName, setCurrencyName] = useState(vault?.currencyName || 'EscoPesos');
  const [defaultRate, setDefaultRate] = useState(String(vault?.defaultInterestRate ?? 10));

  useEffect(() => {
    if (vault) {
      setBankName(vault.bankName);
      setCurrencyName(vault.currencyName);
      setDefaultRate(String(vault.defaultInterestRate));
    }
  }, [vault]);

  // Staff invite state
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<StaffRole>('cajero');
  const [inviteStation, setInviteStation] = useState('Ventanilla 1');

  // Cash drawer assignment
  const [drawerAmounts, setDrawerAmounts] = useState<Record<string, string>>({});

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleFundVault = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setFeedback('');
    setBusy(true);
    try {
      await fundVault(Number(fundAmount), fundDesc, operator);
      setFeedback(`Se inyectaron ${formatMoney(Number(fundAmount))} a la Cuenta Principal.`);
    } catch (err) {
      setErrorMsg(
        err instanceof BankBusinessError ? err.message : 'No se pudo fondear la bóveda.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setFeedback('');
    setBusy(true);
    try {
      await updateVaultSettings(
        {
          bankName,
          currencyName,
          defaultInterestRate: Number(defaultRate),
        },
        operator.uid
      );
      setFeedback('Configuración del banco escolar actualizada.');
    } catch (err) {
      setErrorMsg(
        err instanceof BankBusinessError ? err.message : 'Error al guardar configuración.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setFeedback('');
    setBusy(true);
    try {
      await createStaffInvite(
        {
          email: inviteEmail,
          fullName: inviteName,
          role: inviteRole,
          station: inviteStation,
        },
        operator.uid
      );
      setFeedback(
        `Alta registrada para ${inviteName} (${inviteRole}). Al iniciar sesión con Google (${inviteEmail.toLowerCase()}) tendrá acceso inmediato.`
      );
      setInviteEmail('');
      setInviteName('');
    } catch (err) {
      setErrorMsg(
        err instanceof BankBusinessError ? err.message : 'No se pudo dar de alta al personal.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleAssignDrawer = async (member: StaffMember) => {
    const val = Number(drawerAmounts[member.uid] || 200);
    setErrorMsg('');
    setFeedback('');
    setBusy(true);
    try {
      await assignCashToCashier(member, val, operator);
      setFeedback(`Se asignaron ${formatMoney(val)} a la caja de ${member.fullName}.`);
    } catch (err) {
      setErrorMsg(
        err instanceof BankBusinessError ? err.message : 'No se pudo asignar efectivo.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleToggleStaffActive = async (member: StaffMember) => {
    setErrorMsg('');
    setFeedback('');
    await updateStaffMember(member.uid, {
      fullName: member.fullName,
      role: member.role,
      station: member.station,
      active: !member.active,
    });
    setFeedback(
      !member.active
        ? `${member.fullName} reactivado.`
        : `${member.fullName} desactivado.`
    );
  };

  const handleChangeRole = async (member: StaffMember, nextRole: StaffRole) => {
    setErrorMsg('');
    setFeedback('');
    await updateStaffMember(member.uid, {
      fullName: member.fullName,
      role: nextRole,
      station: member.station,
      active: member.active,
    });
    setFeedback(`Rol de ${member.fullName} actualizado a ${nextRole}.`);
  };

  if (mode === 'vault') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Cuenta Principal (Bóveda Escolar)
          </h2>
          <p className="text-sm text-slate-500">
            Administra la reserva central del banco, fondea efectivo escolar y define la tasa de interés base.
          </p>
        </div>

        {feedback && (
          <div className="flex items-center gap-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}
        {errorMsg && (
          <div className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-slate-900 text-base">
                <Landmark className="w-5 h-5 text-emerald-600" />
                Reserva Actual en Bóveda
              </div>
              <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {formatMoney(vault?.vaultBalance ?? 0)}
              </span>
            </div>

            {isGerente ? (
              <form onSubmit={handleFundVault} className="space-y-4 pt-3 border-t border-slate-200">
                <h4 className="text-sm font-semibold text-slate-800">
                  Ingresar capital a Cuenta Principal
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Monto a emitir / ingresar ($)
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      required
                      value={fundAmount}
                      onChange={(e) => setFundAmount(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Concepto
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={150}
                      value={fundDesc}
                      onChange={(e) => setFundDesc(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                >
                  <Banknote className="w-4 h-4" />
                  Fondear Cuenta Principal
                </button>
              </form>
            ) : (
              <p className="text-xs text-slate-500 pt-3 border-t border-slate-200">
                Solo un usuario con rol de Gerente puede emitir capital adicional o cambiar las reglas de la bóveda.
              </p>
            )}
          </div>

          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2 font-bold text-slate-900 text-base">
              <Settings className="w-5 h-5 text-slate-600" />
              Parámetros del Banco Escolar
            </div>

            <form onSubmit={handleSaveSettings} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nombre de la institución escolar
                </label>
                <input
                  type="text"
                  disabled={!isGerente}
                  required
                  minLength={2}
                  maxLength={60}
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nombre de la moneda escolar
                  </label>
                  <input
                    type="text"
                    disabled={!isGerente}
                    required
                    minLength={2}
                    maxLength={30}
                    value={currencyName}
                    onChange={(e) => setCurrencyName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Interés base sugerido (%)
                  </label>
                  <input
                    type="number"
                    disabled={!isGerente}
                    min="0"
                    max="100"
                    step="0.5"
                    required
                    value={defaultRate}
                    onChange={(e) => setDefaultRate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-50 tabular-nums"
                  />
                </div>
              </div>

              {isGerente && (
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                >
                  Guardar parámetros
                </button>
              )}
            </form>
          </div>
        </div>
      </div>
    );
  }

  // Staff Mode (Gerentes y Empleados/Cajeros)
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900">
          Personal del Banco (Gerentes y Cajeros)
        </h2>
        <p className="text-sm text-slate-500">
          Da de alta a profesores como Gerentes o a alumnos como Empleados/Cajeros usando su correo de Google.
        </p>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {errorMsg && (
        <div className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {isGerente && (
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-base font-bold text-slate-900">
              <UserPlus className="w-5 h-5 text-emerald-600" />
              Dar de Alta Gerente o Empleado
            </div>
            <form onSubmit={handleCreateInvite} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nombre completo
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="Ej. Mateo Rivera"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Correo de Google para iniciar sesión
                </label>
                <input
                  type="email"
                  required
                  maxLength={120}
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="alumno.cajero@gmail.com"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Puesto / Rol
                  </label>
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as StaffRole)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                  >
                    <option value="cajero">Empleado / Cajero</option>
                    <option value="gerente">Gerente</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Caja o estación
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={inviteStation}
                    onChange={(e) => setInviteStation(e.target.value)}
                    placeholder="Ventanilla 1"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
              >
                Autorizar alta de personal
              </button>
            </form>
          </div>
        )}

        <div className={`${isGerente ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-6`}>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center gap-2">
              <Users className="w-4 h-4 text-slate-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Personal Activo en Sistema
              </h3>
            </div>
            <div className="divide-y divide-slate-100">
              {staffMembers.map((member) => (
                <div
                  key={member.uid}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900 truncate">
                        {member.fullName}
                      </span>
                      <span className="text-xs font-medium text-emerald-700">
                        · {member.role === 'gerente' ? 'Gerente' : 'Cajero'}
                      </span>
                      {!member.active && (
                        <span className="text-xs text-red-700">· Inactivo</span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {member.station} · {member.email}
                    </div>
                    <div className="text-xs font-mono text-slate-700 mt-1 tabular-nums">
                      Efectivo en caja: {formatMoney(member.drawerBalance)}
                    </div>
                  </div>

                  {isGerente && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min="10"
                          step="10"
                          value={drawerAmounts[member.uid] ?? '200'}
                          onChange={(e) =>
                            setDrawerAmounts((prev) => ({
                              ...prev,
                              [member.uid]: e.target.value,
                            }))
                          }
                          className="w-20 px-2 py-1 text-xs font-mono border border-slate-200 rounded-lg tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => handleAssignDrawer(member)}
                          className="px-2.5 py-1 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          Dotar caja
                        </button>
                      </div>

                      {member.uid !== operator.uid && (
                        <>
                          <select
                            value={member.role}
                            onChange={(e) =>
                              handleChangeRole(member, e.target.value as StaffRole)
                            }
                            className="px-2 py-1 text-xs bg-white border border-slate-200 rounded-lg"
                          >
                            <option value="cajero">Cajero</option>
                            <option value="gerente">Gerente</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => handleToggleStaffActive(member)}
                            className="px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                          >
                            {member.active ? 'Desactivar' : 'Activar'}
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {isGerente && staffInvites.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-slate-200 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-slate-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Altas Pendientes por Iniciar Sesión
                </h3>
              </div>
              <div className="divide-y divide-slate-100">
                {staffInvites.map((inv) => (
                  <div
                    key={inv.id}
                    className="px-4 py-3 flex items-center justify-between gap-4 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">
                        {inv.fullName} · {inv.role === 'gerente' ? 'Gerente' : 'Cajero'}
                      </div>
                      <div className="text-slate-500">
                        {inv.email} · {inv.station} · Estado: {inv.status}
                      </div>
                    </div>
                    {inv.status === 'pendiente' && (
                      <button
                        type="button"
                        onClick={() => revokeStaffInvite(inv.id)}
                        className="text-red-700 hover:text-red-900 font-medium cursor-pointer whitespace-nowrap"
                      >
                        Revocar
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
