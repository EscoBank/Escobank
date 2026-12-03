import React, { useMemo, useState } from 'react';
import {
  CreditCard,
  Lock,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Unlock,
  UserPlus,
} from 'lucide-react';
import {
  BankBusinessError,
  createClient,
  updateClientProfile,
} from '../services/bankService';
import {
  BankClient,
  CardType,
  formatMoney,
  StaffRole,
} from '../types/bank';
import { SchoolCardPreview } from './SchoolCardPreview';

interface ClientsManagerProps {
  clients: BankClient[];
  bankName: string;
  operator: { uid: string; name: string; role: StaffRole };
}

export const ClientsManager: React.FC<ClientsManagerProps> = ({
  clients,
  bankName,
  operator,
}) => {
  const isGerente = operator.role === 'gerente';

  const nextAccountSuggestion = useMemo(() => {
    let maxNum = 1000;
    for (const c of clients) {
      const m = c.accountNumber.match(/^ESC-(\d+)$/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxNum) maxNum = n;
      }
    }
    return `ESC-${maxNum + 1}`;
  }, [clients]);

  const [showForm, setShowForm] = useState(false);
  const [fullName, setFullName] = useState('');
  const [gradeGroup, setGradeGroup] = useState('6° A');
  const [studentEmail, setStudentEmail] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [cardType, setCardType] = useState<CardType>('debito');
  const [initialDeposit, setInitialDeposit] = useState('100');
  const [creditLimit, setCreditLimit] = useState('300');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | CardType>('all');
  const [selectedClientId, setSelectedClientId] = useState<string>(
    clients[0]?.id || ''
  );
  const [actionMsg, setActionMsg] = useState('');

  const selectedClient =
    clients.find((c) => c.id === selectedClientId) || clients[0] || null;

  const filteredClients = clients.filter((c) => {
    if (typeFilter !== 'all' && c.cardType !== typeFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.accountNumber.toLowerCase().includes(q) ||
        c.gradeGroup.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleOpenNewForm = () => {
    setAccountNumber(nextAccountSuggestion);
    setFormError('');
    setShowForm(true);
  };

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const created = await createClient(
        {
          fullName,
          gradeGroup,
          studentEmail,
          accountNumber: accountNumber || nextAccountSuggestion,
          cardType,
          initialDeposit: Number(initialDeposit) || 0,
          creditLimit: cardType === 'credito' ? Number(creditLimit) || 0 : 0,
        },
        operator
      );
      setSelectedClientId(created.id);
      setFullName('');
      setStudentEmail('');
      setInitialDeposit('100');
      setShowForm(false);
      setActionMsg(`Cuenta ${created.accountNumber} creada con tarjeta QR lista.`);
    } catch (err) {
      setFormError(
        err instanceof BankBusinessError
          ? err.message
          : 'No se pudo dar de alta al cliente.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (client: BankClient) => {
    if (!isGerente) return;
    setActionMsg('');
    await updateClientProfile(client.id, {
      fullName: client.fullName,
      gradeGroup: client.gradeGroup,
      studentEmail: client.studentEmail,
      cardType: client.cardType,
      creditLimit: client.creditLimit,
      active: !client.active,
      accountNumber: client.accountNumber,
      cardNumber: client.cardNumber,
      cardToken: client.cardToken,
    });
    setActionMsg(
      !client.active
        ? `Tarjeta de ${client.fullName} desbloqueada.`
        : `Tarjeta de ${client.fullName} bloqueada.`
    );
  };

  const handleReissueQr = async (client: BankClient) => {
    if (!isGerente) return;
    setActionMsg('');
    await updateClientProfile(client.id, {
      fullName: client.fullName,
      gradeGroup: client.gradeGroup,
      studentEmail: client.studentEmail,
      cardType: client.cardType,
      creditLimit: client.creditLimit,
      active: client.active,
      accountNumber: client.accountNumber,
      cardNumber: client.cardNumber,
      cardToken: client.cardToken,
      regenerateToken: true,
    });
    setActionMsg(
      `Se generó un nuevo código QR para ${client.fullName}. La tarjeta anterior quedó invalidada.`
    );
  };

  return (
    <div className="space-y-6">
      {/* Header action bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Clientes Escolares y Tarjetas QR
          </h2>
          <p className="text-sm text-slate-500">
            Da de alta alumnos con su número de cuenta y genera su tarjeta de débito o crédito con código QR.
          </p>
        </div>
        <button
          type="button"
          onClick={handleOpenNewForm}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          Nuevo cliente
        </button>
      </div>

      {actionMsg && (
        <div className="no-print text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5">
          {actionMsg}
        </div>
      )}

      {/* Create Client Modal / Inline Panel */}
      {showForm && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 no-print">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">
              Alta de Nuevo Cliente Escolar
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Cancelar
            </button>
          </div>

          <form onSubmit={handleCreateClient} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nombre completo del alumno
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ej. Sofía Hernández López"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Grado y grupo
              </label>
              <input
                type="text"
                required
                maxLength={30}
                value={gradeGroup}
                onChange={(e) => setGradeGroup(e.target.value)}
                placeholder="Ej. 6° A"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Número de cuenta
              </label>
              <input
                type="text"
                required
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value.toUpperCase())}
                placeholder="ESC-1001"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tipo de tarjeta QR
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCardType('debito')}
                  className={`py-2 px-3 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                    cardType === 'debito'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Débito
                </button>
                <button
                  type="button"
                  onClick={() => setCardType('credito')}
                  className={`py-2 px-3 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                    cardType === 'credito'
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Crédito
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Depósito inicial en efectivo ($)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={initialDeposit}
                onChange={(e) => setInitialDeposit(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600 tabular-nums"
              />
            </div>

            {cardType === 'credito' ? (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Límite de crédito autorizado ($)
                </label>
                <input
                  type="number"
                  min="0"
                  step="10"
                  value={creditLimit}
                  onChange={(e) => setCreditLimit(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600 tabular-nums"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Correo Google del alumno (opcional)
                </label>
                <input
                  type="email"
                  maxLength={120}
                  value={studentEmail}
                  onChange={(e) => setStudentEmail(e.target.value)}
                  placeholder="Opcional, para acceso propio"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                />
              </div>
            )}

            {cardType === 'credito' && (
              <div className="md:col-span-2 lg:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Correo Google del alumno (opcional)
                </label>
                <input
                  type="email"
                  maxLength={120}
                  value={studentEmail}
                  onChange={(e) => setStudentEmail(e.target.value)}
                  placeholder="Opcional: si se registra, el alumno podrá ver su tarjeta al iniciar sesión"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                />
              </div>
            )}

            {formError && (
              <div className="md:col-span-2 lg:col-span-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {formError}
              </div>
            )}

            <div className="md:col-span-2 lg:col-span-3 flex justify-end gap-2 pt-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-500 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {saving ? 'Creando cuenta...' : 'Crear cuenta y generar tarjeta QR'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Main Split: Client List (left) + Selected QR Card Preview (right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden no-print">
          <div className="p-4 border-b border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar por nombre, grupo o cuenta..."
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(['all', 'debito', 'credito'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setTypeFilter(tab)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      typeFilter === tab
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab === 'all' ? 'Todas' : tab === 'debito' ? 'Débito' : 'Crédito'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {filteredClients.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <CreditCard className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-700">
                Aún no hay alumnos registrados.
              </p>
              <button
                type="button"
                onClick={handleOpenNewForm}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-500 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Registrar primer alumno
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
              {filteredClients.map((client) => {
                const isSelected = selectedClient?.id === client.id;
                return (
                  <button
                    key={client.id}
                    type="button"
                    onClick={() => setSelectedClientId(client.id)}
                    className={`w-full flex items-center justify-between gap-4 px-4 py-3.5 text-left transition-colors cursor-pointer ${
                      isSelected ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {client.fullName}
                        </span>
                        {!client.active && (
                          <span className="text-[11px] font-mono text-red-700">
                            · Bloqueada
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 font-mono mt-0.5">
                        {client.accountNumber} · {client.gradeGroup} ·{' '}
                        {client.cardType === 'credito' ? 'Crédito' : 'Débito'}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                        {formatMoney(client.balance)}
                      </div>
                      {client.cardType === 'credito' && (
                        <div className="text-[11px] font-mono text-amber-700 tabular-nums">
                          Deuda: {formatMoney(client.creditUsed)}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Card Preview & Gerente Controls */}
        <div className="lg:col-span-6 space-y-4">
          {selectedClient ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex items-center justify-between gap-3 no-print">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <QrCode className="w-4 h-4 text-emerald-600" />
                  Tarjeta Digital y Código QR
                </div>
                {isGerente && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleReissueQr(selectedClient)}
                      title="Generar nuevo token QR e invalidar el anterior"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Renovar QR
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleActive(selectedClient)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border rounded-lg cursor-pointer whitespace-nowrap ${
                        selectedClient.active
                          ? 'text-red-700 border-red-200 hover:bg-red-50'
                          : 'text-emerald-700 border-emerald-200 hover:bg-emerald-50'
                      }`}
                    >
                      {selectedClient.active ? (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          Bloquear
                        </>
                      ) : (
                        <>
                          <Unlock className="w-3.5 h-3.5" />
                          Desbloquear
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>

              <SchoolCardPreview client={selectedClient} bankName={bankName} />
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              Selecciona un cliente para visualizar su tarjeta QR imprimible.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
