import React, { useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  BookOpen,
  CreditCard,
  Landmark,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Percent,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import { bootstrapSessionUser, SessionResolution } from './services/bankService';
import {
  BankClient,
  BankLoan,
  BankTransaction,
  StaffInvite,
  StaffMember,
  VaultConfig,
} from './types/bank';
import { DashboardOverview } from './components/DashboardOverview';
import { QrPosTerminal } from './components/QrPosTerminal';
import { ClientsManager } from './components/ClientsManager';
import { LoansManager } from './components/LoansManager';
import { VaultAndStaffManager } from './components/VaultAndStaffManager';
import { LearnMonetarySystem } from './components/LearnMonetarySystem';
import { StudentPortal } from './components/StudentPortal';

type ActiveTab =
  | 'resumen'
  | 'pos'
  | 'clientes'
  | 'prestamos'
  | 'boveda'
  | 'personal'
  | 'aprende';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [session, setSession] = useState<SessionResolution | null>(null);
  const [sessionLoading, setSessionLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const [activeTab, setActiveTab] = useState<ActiveTab>('resumen');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Live Firestore state
  const [vault, setVault] = useState<VaultConfig | null>(null);
  const [clients, setClients] = useState<BankClient[]>([]);
  const [loans, setLoans] = useState<BankLoan[]>([]);
  const [transactions, setTransactions] = useState<BankTransaction[]>([]);
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>([]);
  const [staffInvites, setStaffInvites] = useState<StaffInvite[]>([]);

  const resolveUserSession = async (currentUser: User) => {
    setSessionLoading(true);
    setAuthError('');
    try {
      const resolved = await bootstrapSessionUser(currentUser);
      setSession(resolved);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'No se pudo verificar el perfil en el banco escolar.'
      );
    } finally {
      setSessionLoading(false);
    }
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        await resolveUserSession(nextUser);
      } else {
        setSession(null);
        setVault(null);
        setClients([]);
        setLoans([]);
        setTransactions([]);
        setStaffMembers([]);
        setStaffInvites([]);
      }
    });
    return () => unsub();
  }, []);

  // Attach Firestore listeners only when auth & role are ready
  useEffect(() => {
    if (!authReady || !user || !session) return;

    const unsubscribers: (() => void)[] = [];

    if (session.role === 'gerente' || session.role === 'cajero') {
      unsubscribers.push(
        onSnapshot(
          doc(db, 'vault', 'main'),
          (snap) => {
            if (snap.exists()) setVault(snap.data() as VaultConfig);
          },
          (err) => handleFirestoreError(err, OperationType.GET, 'vault/main')
        )
      );

      unsubscribers.push(
        onSnapshot(
          collection(db, 'clients'),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as BankClient)
              .sort((a, b) => a.accountNumber.localeCompare(b.accountNumber));
            setClients(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'clients')
        )
      );

      unsubscribers.push(
        onSnapshot(
          collection(db, 'loans'),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as BankLoan)
              .sort(
                (a, b) =>
                  (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
              );
            setLoans(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'loans')
        )
      );

      unsubscribers.push(
        onSnapshot(
          collection(db, 'transactions'),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as BankTransaction)
              .sort(
                (a, b) =>
                  (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
              );
            setTransactions(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'transactions')
        )
      );

      unsubscribers.push(
        onSnapshot(
          collection(db, 'staff'),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as StaffMember);
            setStaffMembers(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'staff')
        )
      );

      if (session.role === 'gerente') {
        unsubscribers.push(
          onSnapshot(
            collection(db, 'staffInvites'),
            (snap) => {
              const list = snap.docs.map((d) => d.data() as StaffInvite);
              setStaffInvites(list);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'staffInvites')
          )
        );
      }
    } else if (session.role === 'cliente' && user.email) {
      const email = user.email.trim().toLowerCase();

      unsubscribers.push(
        onSnapshot(
          query(collection(db, 'clients'), where('studentEmail', '==', email)),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as BankClient);
            setClients(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'clients')
        )
      );

      unsubscribers.push(
        onSnapshot(
          query(collection(db, 'loans'), where('studentEmail', '==', email)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as BankLoan)
              .sort(
                (a, b) =>
                  (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
              );
            setLoans(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'loans')
        )
      );

      unsubscribers.push(
        onSnapshot(
          query(collection(db, 'transactions'), where('studentEmail', '==', email)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as BankTransaction)
              .sort(
                (a, b) =>
                  (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
              );
            setTransactions(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'transactions')
        )
      );
    }

    return () => {
      unsubscribers.forEach((fn) => fn());
    };
  }, [authReady, user, session]);

  const handleGoogleSignIn = async () => {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: string }).code)
          : '';
      if (code === 'auth/unauthorized-domain') {
        const host = window.location.hostname;
        setAuthError(
          `El dominio "${host}" aún no está autorizado en Firebase. Agrégalo en Firebase Console → Authentication → Settings → Authorized domains.`
        );
      } else if (code === 'auth/popup-blocked') {
        setAuthError(
          'El navegador bloqueó la ventana emergente de Google. Permite las ventanas emergentes para este sitio e intenta de nuevo.'
        );
      } else if (code === 'auth/popup-closed-by-user') {
        setAuthError('Se cerró la ventana de inicio de sesión antes de completar el acceso.');
      } else {
        setAuthError(
          err instanceof Error ? err.message : 'No se pudo iniciar sesión con Google.'
        );
      }
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  // Loading Splash
  if (!authReady || (user && sessionLoading && !session)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl px-8 py-6 text-center space-y-2">
          <div className="text-base font-bold text-slate-900">AulaBank Escolar</div>
          <div className="text-xs text-slate-500">Conectando con la bóveda del banco...</div>
        </div>
      </div>
    );
  }

  // Unauthenticated Landing Screen
  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
        {/* Strict 3-zone Top Bar Contract */}
        <header className="bg-white border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
            <a
              href="#inicio"
              className="text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            >
              AulaBank
            </a>

            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
              <a
                href="#como-funciona"
                className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
              >
                Cómo funciona
              </a>
              <a
                href="#tarjetas-qr"
                className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
              >
                Tarjetas QR
              </a>
              <a
                href="#prestamos"
                className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
              >
                Préstamos
              </a>
              <a
                href="#roles"
                className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
              >
                Roles
              </a>
            </nav>

            <div className="shrink-0">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                Iniciar sesión
              </button>
            </div>
          </div>
        </header>

        {/* Split Hero Section */}
        <main id="inicio" className="flex-1">
          <section className="max-w-7xl mx-auto px-6 py-12 lg:py-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
                <div className="text-xs font-semibold text-emerald-700 tracking-wide">
                  Educación financiera práctica para el aula
                </div>
                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight leading-[1.12] [text-wrap:balance]">
                  Un banco escolar real con bóveda, cajeros y tarjetas QR.
                </h1>
                <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                  Enseña a los niños cómo circula el dinero administrando una cuenta principal, dando de alta gerentes, cajeros y clientes, otorgando préstamos con intereses y escaneando tarjetas de débito o crédito con la cámara.
                </p>

                {authError && (
                  <div className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
                    {authError}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    className="inline-flex items-center gap-2.5 px-6 py-3 text-sm font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-500 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <LogIn className="w-4 h-4" />
                    Ingresar con Google
                  </button>
                  <a
                    href="#como-funciona"
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                  >
                    Explorar funciones
                  </a>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="h-full min-h-[280px] rounded-2xl overflow-hidden border border-slate-200 bg-slate-200 relative">
                  <img
                    src="/src/assets/images/hero_school_bank_1796319813190.jpg"
                    alt="Ventanilla del banco escolar con terminal de código QR y libros contables"
                    referrerPolicy="no-referrer"
                    className="w-full h-full lg:h-full object-cover"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = 'none';
                    }}
                  />
                </div>
              </div>
            </div>

            {/* 4-Column Feature Strip below Hero */}
            <div
              id="como-funciona"
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mt-14 pt-10 border-t border-slate-200"
            >
              <div id="roles" className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                <Landmark className="w-5 h-5 text-emerald-600" />
                <h2 className="text-sm font-bold text-slate-900">Cuenta Principal</h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Controla la reserva central de la escuela, emite efectivo inicial y supervisa los intereses ganados.
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                <Users className="w-5 h-5 text-slate-700" />
                <h2 className="text-sm font-bold text-slate-900">Gerentes y Cajeros</h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Da de alta profesores como gerentes y alumnos como cajeros con su propia caja asignada.
                </p>
              </div>

              <div id="tarjetas-qr" className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                <QrCode className="w-5 h-5 text-emerald-600" />
                <h2 className="text-sm font-bold text-slate-900">Tarjetas QR con Cámara</h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Genera tarjetas de débito o crédito imprimibles y léelas con la cámara web como una terminal real.
                </p>
              </div>

              <div id="prestamos" className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                <Percent className="w-5 h-5 text-amber-600" />
                <h2 className="text-sm font-bold text-slate-900">Préstamos con Intereses</h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Simula tasas de interés, calcula cuotas semanales y registra abonos en efectivo o desde cuenta.
                </p>
              </div>
            </div>
          </section>
        </main>
      </div>
    );
  }

  // Signed-in Student View
  if (session?.role === 'cliente') {
    const myClient = clients[0] || session.clientProfile;
    return (
      <div className="min-h-screen bg-slate-50">
        <header className="bg-white border-b border-slate-200 no-print">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-6">
            <span className="text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap">
              AulaBank · Mi Cuenta
            </span>
            <div className="flex items-center gap-4">
              <span className="hidden sm:inline text-xs text-slate-500">
                {user.email}
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                Salir
              </button>
            </div>
          </div>
        </header>

        {myClient ? (
          <StudentPortal
            client={myClient}
            loans={loans}
            transactions={transactions}
          />
        ) : (
          <div className="max-w-xl mx-auto px-6 py-16 text-center space-y-4">
            <p className="text-sm text-slate-600">
              No se encontró información de cuenta asociada a {user.email}.
            </p>
          </div>
        )}
      </div>
    );
  }

  // Signed-in Unassigned User View
  if (!session || session.role === 'sin_asignar') {
    return (
      <div className="min-h-screen bg-slate-50">
        <header className="bg-white border-b border-slate-200">
          <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between gap-6">
            <span className="text-lg font-extrabold tracking-tight text-slate-900">
              AulaBank Escolar
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Cerrar sesión
            </button>
          </div>
        </header>

        <main className="max-w-5xl mx-auto px-6 py-10 space-y-10">
          <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-4">
            <h1 className="text-xl font-bold text-slate-900">
              Acceso pendiente de asignación
            </h1>
            <p className="text-sm text-slate-600 max-w-2xl leading-relaxed">
              Iniciaste sesión con <span className="font-mono font-semibold text-slate-900">{user.email}</span>, pero tu correo aún no ha sido dado de alta como <strong>Gerente</strong>, <strong>Cajero</strong> ni vinculado a una cuenta de <strong>Cliente</strong>. Pídele al docente administrador que registre tu correo y presiona el botón para verificar.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() => resolveUserSession(user)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-500 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Verificar acceso ahora
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cambiar de cuenta Google
              </button>
            </div>
          </div>

          <LearnMonetarySystem />
        </main>
      </div>
    );
  }

  // Operator Workspace (Gerente or Cajero)
  const operatorInfo = {
    uid: user.uid,
    name: session.staffProfile?.fullName || user.displayName || 'Operador',
    role: session.role,
  };

  const navItems: { id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'resumen', label: 'Resumen', icon: LayoutDashboard },
    { id: 'pos', label: 'Terminal POS / QR', icon: QrCode },
    { id: 'clientes', label: 'Clientes y Tarjetas', icon: CreditCard },
    { id: 'prestamos', label: 'Préstamos', icon: Wallet },
    { id: 'boveda', label: 'Cuenta Principal', icon: Landmark },
    { id: 'personal', label: 'Personal', icon: ShieldCheck },
    { id: 'aprende', label: 'Cómo Funciona', icon: BookOpen },
  ];

  const currentTabTitle =
    navItems.find((n) => n.id === activeTab)?.label || 'Resumen';

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-white border-r border-slate-200 shrink-0 no-print">
        <div className="px-6 py-5 border-b border-slate-200">
          <div className="text-lg font-extrabold tracking-tight text-slate-900 truncate">
            {vault?.bankName || 'AulaBank Escolar'}
          </div>
          <div className="text-xs text-slate-500 mt-0.5 truncate">
            {session.staffProfile?.station || 'Sucursal Escolar'}
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-900 truncate">
              {operatorInfo.name}
            </div>
            <div className="text-xs text-emerald-700 font-medium">
              {operatorInfo.role === 'gerente' ? 'Gerente General' : 'Cajero de Ventanilla'}
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-72 max-w-full bg-white h-full flex flex-col border-r border-slate-200 z-10">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <span className="text-base font-extrabold text-slate-900">
                {vault?.bankName || 'AulaBank'}
              </span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                aria-label="Cerrar menú"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200">
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
              >
                <LogOut className="w-3.5 h-3.5" />
                Cerrar sesión
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 cursor-pointer"
              aria-label="Abrir menú"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 truncate">
              Banco Escolar <span aria-hidden="true">/</span>{' '}
              <span className="font-semibold text-slate-900">{currentTabTitle}</span>
            </div>
          </div>

          {activeTab !== 'pos' && (
            <button
              type="button"
              onClick={() => setActiveTab('pos')}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5" />
              Escanear tarjeta QR
            </button>
          )}
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'resumen' && (
            <DashboardOverview
              vault={vault}
              clients={clients}
              loans={loans}
              transactions={transactions}
              onNavigate={(tab) => setActiveTab(tab as ActiveTab)}
            />
          )}

          {activeTab === 'pos' && (
            <QrPosTerminal
              clients={clients}
              bankName={vault?.bankName || 'AulaBank Escolar'}
              operator={operatorInfo}
            />
          )}

          {activeTab === 'clientes' && (
            <ClientsManager
              clients={clients}
              bankName={vault?.bankName || 'AulaBank Escolar'}
              operator={operatorInfo}
            />
          )}

          {activeTab === 'prestamos' && (
            <LoansManager
              clients={clients}
              loans={loans}
              defaultInterestRate={vault?.defaultInterestRate ?? 10}
              vaultBalance={vault?.vaultBalance ?? 0}
              operator={operatorInfo}
            />
          )}

          {activeTab === 'boveda' && (
            <VaultAndStaffManager
              mode="vault"
              vault={vault}
              staffMembers={staffMembers}
              staffInvites={staffInvites}
              operator={operatorInfo}
            />
          )}

          {activeTab === 'personal' && (
            <VaultAndStaffManager
              mode="staff"
              vault={vault}
              staffMembers={staffMembers}
              staffInvites={staffInvites}
              operator={operatorInfo}
            />
          )}

          {activeTab === 'aprende' && <LearnMonetarySystem />}
        </main>
      </div>
    </div>
  );
}
