import {
  collection,
  doc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BankClient,
  BankLoan,
  BankTransaction,
  BLUEPRINT_LIMITS,
  BOOTSTRAPPED_ADMIN_EMAIL,
  CardType,
  generateCardNumber,
  generateSafeId,
  PaymentMethod,
  roundMoney,
  StaffInvite,
  StaffMember,
  StaffRole,
  TransactionType,
  VaultConfig,
} from '../types/bank';

export class BankBusinessError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BankBusinessError';
  }
}

function assertCleanString(value: string, fieldLabel: string, min: number, max: number): string {
  const cleaned = value.trim();
  if (cleaned.length < min || cleaned.length > max) {
    throw new BankBusinessError(
      `${fieldLabel} debe tener entre ${min} y ${max} caracteres.`
    );
  }
  return cleaned;
}

export interface SessionResolution {
  role: 'gerente' | 'cajero' | 'cliente' | 'sin_asignar';
  staffProfile: StaffMember | null;
  clientProfile: BankClient | null;
}

export async function bootstrapSessionUser(user: User): Promise<SessionResolution> {
  const email = (user.email || '').trim().toLowerCase();
  const displayName = assertCleanString(
    user.displayName || email.split('@')[0] || 'Usuario Escolar',
    'Nombre',
    BLUEPRINT_LIMITS.NAME_MIN,
    BLUEPRINT_LIMITS.NAME_MAX
  );

  // 1. Check existing staff document
  const staffRef = doc(db, 'staff', user.uid);
  let staffSnap;
  try {
    staffSnap = await runTransaction(db, async (tx) => tx.get(staffRef));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `staff/${user.uid}`);
  }

  if (staffSnap && staffSnap.exists()) {
    const staffData = staffSnap.data() as StaffMember;
    if (staffData.active) {
      if (staffData.role === 'gerente') {
        await ensureVaultInitialized(user.uid);
      }
      return {
        role: staffData.role,
        staffProfile: staffData,
        clientProfile: null,
      };
    }
  }

  // 2. If bootstrapped admin email, create gerente profile & vault automatically
  if (email === BOOTSTRAPPED_ADMIN_EMAIL) {
    const newStaff: Omit<StaffMember, 'createdAt' | 'updatedAt'> & {
      createdAt: ReturnType<typeof serverTimestamp>;
      updatedAt: ReturnType<typeof serverTimestamp>;
    } = {
      uid: user.uid,
      email,
      fullName: displayName,
      role: 'gerente',
      station: 'Dirección General',
      active: true,
      inviteId: 'bootstrap',
      drawerBalance: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(staffRef, newStaff);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `staff/${user.uid}`);
    }
    await ensureVaultInitialized(user.uid);
    return {
      role: 'gerente',
      staffProfile: {
        uid: user.uid,
        email,
        fullName: displayName,
        role: 'gerente',
        station: 'Dirección General',
        active: true,
        inviteId: 'bootstrap',
        drawerBalance: 0,
      },
      clientProfile: null,
    };
  }

  // 3. Check pending staffInvites for this user's email
  if (email) {
    try {
      const inviteQuery = query(
        collection(db, 'staffInvites'),
        where('email', '==', email)
      );
      const inviteSnaps = await getDocs(inviteQuery);
      const pendingInviteDoc = inviteSnaps.docs.find(
        (d) => (d.data() as StaffInvite).status === 'pendiente'
      );
      if (pendingInviteDoc) {
        const invite = pendingInviteDoc.data() as StaffInvite;
        const batch = writeBatch(db);
        batch.set(staffRef, {
          uid: user.uid,
          email,
          fullName: invite.fullName || displayName,
          role: invite.role,
          station: invite.station,
          active: true,
          inviteId: invite.id,
          drawerBalance: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'staffInvites', invite.id), {
          status: 'activo',
          updatedAt: serverTimestamp(),
        });
        await batch.commit();

        if (invite.role === 'gerente') {
          await ensureVaultInitialized(user.uid);
        }
        return {
          role: invite.role,
          staffProfile: {
            uid: user.uid,
            email,
            fullName: invite.fullName || displayName,
            role: invite.role,
            station: invite.station,
            active: true,
            inviteId: invite.id,
            drawerBalance: 0,
          },
          clientProfile: null,
        };
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'staffInvites');
    }

    // 4. Check if signed-in user matches a student client email
    try {
      const clientQuery = query(
        collection(db, 'clients'),
        where('studentEmail', '==', email)
      );
      const clientSnaps = await getDocs(clientQuery);
      if (!clientSnaps.empty) {
        const clientData = clientSnaps.docs[0].data() as BankClient;
        return {
          role: 'cliente',
          staffProfile: null,
          clientProfile: clientData,
        };
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'clients');
    }
  }

  return {
    role: 'sin_asignar',
    staffProfile: null,
    clientProfile: null,
  };
}

export async function ensureVaultInitialized(operatorUid: string): Promise<void> {
  const vaultRef = doc(db, 'vault', 'main');
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(vaultRef);
      if (!snap.exists()) {
        tx.set(vaultRef, {
          bankName: 'AulaBank Escolar',
          currencyName: 'EscoPesos',
          vaultBalance: 10000,
          totalDeposits: 0,
          totalLoansIssued: 0,
          totalInterestEarned: 0,
          defaultInterestRate: 10,
          updatedAt: serverTimestamp(),
          updatedBy: operatorUid,
        });
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'vault/main');
  }
}

export async function fundVault(
  amount: number,
  description: string,
  operator: { uid: string; name: string; role: StaffRole }
): Promise<BankTransaction> {
  const cleanAmount = roundMoney(amount);
  if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
    throw new BankBusinessError('Ingresa un monto mayor a cero para fondear la bóveda.');
  }
  const cleanDesc = assertCleanString(
    description || 'Fondeo de reserva a Cuenta Principal',
    'Descripción',
    BLUEPRINT_LIMITS.DESC_MIN,
    BLUEPRINT_LIMITS.DESC_MAX
  );

  const vaultRef = doc(db, 'vault', 'main');
  const txId = generateSafeId('tx');
  const txRef = doc(db, 'transactions', txId);

  let createdTx!: BankTransaction;
  try {
    await runTransaction(db, async (tx) => {
      const vaultSnap = await tx.get(vaultRef);
      if (!vaultSnap.exists()) {
        throw new BankBusinessError('La Cuenta Principal aún no está inicializada.');
      }
      const vault = vaultSnap.data() as VaultConfig;
      const newVaultBalance = roundMoney(vault.vaultBalance + cleanAmount);

      tx.update(vaultRef, {
        vaultBalance: newVaultBalance,
        updatedAt: serverTimestamp(),
        updatedBy: operator.uid,
      });

      const txPayload: Omit<BankTransaction, 'createdAt'> = {
        id: txId,
        type: 'fondeo_boveda',
        clientId: 'VAULT',
        clientName: 'Cuenta Principal (Bóveda)',
        accountNumber: 'BOVEDA',
        studentEmail: '',
        amount: cleanAmount,
        balanceAfter: newVaultBalance,
        description: cleanDesc,
        paymentMethod: 'sistema',
        operatorId: operator.uid,
        operatorName: operator.name,
        operatorRole: operator.role,
      };
      tx.set(txRef, { ...txPayload, createdAt: serverTimestamp() });
      createdTx = txPayload;
    });
    return createdTx;
  } catch (err) {
    if (err instanceof BankBusinessError) throw err;
    handleFirestoreError(err, OperationType.WRITE, 'vault/main');
  }
}

export async function updateVaultSettings(
  input: { bankName: string; currencyName: string; defaultInterestRate: number },
  operatorUid: string
): Promise<void> {
  const bankName = assertCleanString(
    input.bankName,
    'Nombre del banco',
    BLUEPRINT_LIMITS.BANK_NAME_MIN,
    BLUEPRINT_LIMITS.BANK_NAME_MAX
  );
  const currencyName = assertCleanString(
    input.currencyName,
    'Nombre de la moneda',
    BLUEPRINT_LIMITS.CURRENCY_MIN,
    BLUEPRINT_LIMITS.CURRENCY_MAX
  );
  const rate = roundMoney(input.defaultInterestRate);
  if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
    throw new BankBusinessError('La tasa de interés base debe estar entre 0% y 100%.');
  }

  try {
    await updateDoc(doc(db, 'vault', 'main'), {
      bankName,
      currencyName,
      defaultInterestRate: rate,
      updatedAt: serverTimestamp(),
      updatedBy: operatorUid,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'vault/main');
  }
}

export async function createStaffInvite(
  input: { email: string; fullName: string; role: StaffRole; station: string },
  operatorUid: string
): Promise<void> {
  const email = assertCleanString(input.email.toLowerCase(), 'Correo electrónico', 5, BLUEPRINT_LIMITS.EMAIL_MAX);
  if (!email.includes('@')) {
    throw new BankBusinessError('Ingresa un correo de Google válido.');
  }
  const fullName = assertCleanString(
    input.fullName,
    'Nombre completo',
    BLUEPRINT_LIMITS.NAME_MIN,
    BLUEPRINT_LIMITS.NAME_MAX
  );
  const station = assertCleanString(input.station, 'Estación o Caja', 1, BLUEPRINT_LIMITS.STATION_MAX);
  const id = generateSafeId('inv');

  try {
    await setDoc(doc(db, 'staffInvites', id), {
      id,
      email,
      fullName,
      role: input.role,
      station,
      status: 'pendiente',
      createdBy: operatorUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `staffInvites/${id}`);
  }
}

export async function updateStaffMember(
  staffUid: string,
  updates: { fullName: string; role: StaffRole; station: string; active: boolean }
): Promise<void> {
  const fullName = assertCleanString(
    updates.fullName,
    'Nombre completo',
    BLUEPRINT_LIMITS.NAME_MIN,
    BLUEPRINT_LIMITS.NAME_MAX
  );
  const station = assertCleanString(updates.station, 'Estación o Caja', 1, BLUEPRINT_LIMITS.STATION_MAX);
  try {
    await updateDoc(doc(db, 'staff', staffUid), {
      fullName,
      role: updates.role,
      station,
      active: updates.active,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `staff/${staffUid}`);
  }
}

export async function assignCashToCashier(
  staffMember: StaffMember,
  amount: number,
  operator: { uid: string; name: string; role: StaffRole }
): Promise<void> {
  const cleanAmount = roundMoney(amount);
  if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
    throw new BankBusinessError('El monto a asignar debe ser mayor a cero.');
  }
  const vaultRef = doc(db, 'vault', 'main');
  const staffRef = doc(db, 'staff', staffMember.uid);
  const txId = generateSafeId('tx');
  const txRef = doc(db, 'transactions', txId);

  try {
    await runTransaction(db, async (tx) => {
      const vaultSnap = await tx.get(vaultRef);
      const targetSnap = await tx.get(staffRef);
      if (!vaultSnap.exists() || !targetSnap.exists()) {
        throw new BankBusinessError('No se encontró la bóveda o el cajero.');
      }
      const vault = vaultSnap.data() as VaultConfig;
      const target = targetSnap.data() as StaffMember;
      if (vault.vaultBalance < cleanAmount) {
        throw new BankBusinessError('Fondos insuficientes en la Bóveda Principal.');
      }
      const newDrawer = roundMoney(target.drawerBalance + cleanAmount);
      tx.update(vaultRef, {
        vaultBalance: roundMoney(vault.vaultBalance - cleanAmount),
        updatedAt: serverTimestamp(),
        updatedBy: operator.uid,
      });
      tx.update(staffRef, {
        drawerBalance: newDrawer,
        updatedAt: serverTimestamp(),
      });
      tx.set(txRef, {
        id: txId,
        type: 'asignacion_caja',
        clientId: staffMember.uid,
        clientName: staffMember.fullName,
        accountNumber: 'CAJA',
        studentEmail: '',
        amount: cleanAmount,
        balanceAfter: newDrawer,
        description: `Dotación de efectivo a ${staffMember.station}`,
        paymentMethod: 'sistema',
        operatorId: operator.uid,
        operatorName: operator.name,
        operatorRole: operator.role,
        createdAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (err instanceof BankBusinessError) throw err;
    handleFirestoreError(err, OperationType.WRITE, `staff/${staffMember.uid}`);
  }
}

export async function revokeStaffInvite(inviteId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'staffInvites', inviteId), {
      status: 'revocado',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `staffInvites/${inviteId}`);
  }
}

export async function createClient(
  input: {
    fullName: string;
    gradeGroup: string;
    studentEmail: string;
    accountNumber: string;
    cardType: CardType;
    initialDeposit: number;
    creditLimit: number;
  },
  operator: { uid: string; name: string; role: StaffRole }
): Promise<BankClient> {
  const fullName = assertCleanString(
    input.fullName,
    'Nombre del alumno',
    BLUEPRINT_LIMITS.NAME_MIN,
    BLUEPRINT_LIMITS.NAME_MAX
  );
  const gradeGroup = assertCleanString(
    input.gradeGroup,
    'Grado y grupo',
    1,
    BLUEPRINT_LIMITS.GRADE_MAX
  );
  const accountNumber = input.accountNumber.trim().toUpperCase();
  if (!BLUEPRINT_LIMITS.ACCOUNT_PATTERN.test(accountNumber)) {
    throw new BankBusinessError('El número de cuenta debe tener el formato ESC-1001.');
  }
  const studentEmail = input.studentEmail.trim().toLowerCase();
  if (studentEmail.length > BLUEPRINT_LIMITS.EMAIL_MAX) {
    throw new BankBusinessError('El correo del alumno es demasiado largo.');
  }
  const initialDeposit = roundMoney(Math.max(0, input.initialDeposit || 0));
  const creditLimit =
    input.cardType === 'credito' ? roundMoney(Math.max(0, input.creditLimit || 0)) : 0;

  const clientId = generateSafeId('cli');
  const cardToken = generateSafeId('tok');
  const cardNumber = generateCardNumber(accountNumber, input.cardType);

  const clientRef = doc(db, 'clients', clientId);
  const vaultRef = doc(db, 'vault', 'main');
  const txId = generateSafeId('tx');
  const txRef = doc(db, 'transactions', txId);

  let createdClient!: BankClient;
  try {
    await runTransaction(db, async (tx) => {
      const vaultSnap = await tx.get(vaultRef);

      const clientPayload: Omit<BankClient, 'createdAt' | 'updatedAt'> = {
        id: clientId,
        accountNumber,
        cardNumber,
        cardType: input.cardType,
        cardToken,
        fullName,
        gradeGroup,
        studentEmail,
        balance: initialDeposit,
        creditLimit,
        creditUsed: 0,
        active: true,
        createdBy: operator.uid,
      };

      tx.set(clientRef, {
        ...clientPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (initialDeposit > 0 && vaultSnap.exists()) {
        const vault = vaultSnap.data() as VaultConfig;
        tx.update(vaultRef, {
          vaultBalance: roundMoney(vault.vaultBalance + initialDeposit),
          totalDeposits: roundMoney(vault.totalDeposits + initialDeposit),
          updatedAt: serverTimestamp(),
          updatedBy: operator.uid,
        });
        tx.set(txRef, {
          id: txId,
          type: 'deposito',
          clientId,
          clientName: fullName,
          accountNumber,
          studentEmail,
          amount: initialDeposit,
          balanceAfter: initialDeposit,
          description: 'Depósito inicial de apertura de cuenta',
          paymentMethod: 'efectivo',
          operatorId: operator.uid,
          operatorName: operator.name,
          operatorRole: operator.role,
          createdAt: serverTimestamp(),
        });
      }

      createdClient = clientPayload;
    });
    return createdClient;
  } catch (err) {
    if (err instanceof BankBusinessError) throw err;
    handleFirestoreError(err, OperationType.WRITE, `clients/${clientId}`);
  }
}

export async function updateClientProfile(
  clientId: string,
  updates: {
    fullName: string;
    gradeGroup: string;
    studentEmail: string;
    cardType: CardType;
    creditLimit: number;
    active: boolean;
    regenerateToken?: boolean;
    accountNumber: string;
    cardNumber: string;
    cardToken: string;
  }
): Promise<void> {
  const fullName = assertCleanString(
    updates.fullName,
    'Nombre del alumno',
    BLUEPRINT_LIMITS.NAME_MIN,
    BLUEPRINT_LIMITS.NAME_MAX
  );
  const gradeGroup = assertCleanString(
    updates.gradeGroup,
    'Grado y grupo',
    1,
    BLUEPRINT_LIMITS.GRADE_MAX
  );
  const studentEmail = updates.studentEmail.trim().toLowerCase();
  const creditLimit =
    updates.cardType === 'credito' ? roundMoney(Math.max(0, updates.creditLimit || 0)) : 0;

  const newCardToken = updates.regenerateToken ? generateSafeId('tok') : updates.cardToken;
  const newCardNumber = updates.regenerateToken
    ? generateCardNumber(updates.accountNumber, updates.cardType)
    : updates.cardNumber;

  try {
    await updateDoc(doc(db, 'clients', clientId), {
      fullName,
      gradeGroup,
      studentEmail,
      cardType: updates.cardType,
      creditLimit,
      active: updates.active,
      cardToken: newCardToken,
      cardNumber: newCardNumber,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `clients/${clientId}`);
  }
}

export async function processClientTransaction(
  params: {
    clientId: string;
    type: Extract<TransactionType, 'deposito' | 'retiro' | 'pago_tarjeta' | 'pago_credito'>;
    amount: number;
    description: string;
    paymentMethod: PaymentMethod;
  },
  operator: { uid: string; name: string; role: StaffRole }
): Promise<{ transaction: BankTransaction; updatedClient: BankClient }> {
  const cleanAmount = roundMoney(params.amount);
  if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
    throw new BankBusinessError('El monto de la operación debe ser mayor a cero.');
  }
  const cleanDesc = assertCleanString(
    params.description,
    'Concepto',
    BLUEPRINT_LIMITS.DESC_MIN,
    BLUEPRINT_LIMITS.DESC_MAX
  );

  const clientRef = doc(db, 'clients', params.clientId);
  const vaultRef = doc(db, 'vault', 'main');
  const staffRef = doc(db, 'staff', operator.uid);
  const txId = generateSafeId('tx');
  const txRef = doc(db, 'transactions', txId);

  let resultTx!: BankTransaction;
  let resultClient!: BankClient;

  try {
    await runTransaction(db, async (tx) => {
      const clientSnap = await tx.get(clientRef);
      const vaultSnap = await tx.get(vaultRef);
      const staffSnap = await tx.get(staffRef);

      if (!clientSnap.exists()) {
        throw new BankBusinessError('No se encontró la cuenta del cliente.');
      }
      if (!vaultSnap.exists()) {
        throw new BankBusinessError('La Cuenta Principal del banco no está configurada.');
      }

      const client = clientSnap.data() as BankClient;
      if (!client.active) {
        throw new BankBusinessError('Esta cuenta / tarjeta se encuentra bloqueada.');
      }
      const vault = vaultSnap.data() as VaultConfig;

      let newBalance = client.balance;
      let newCreditUsed = client.creditUsed;
      let newVaultBalance = vault.vaultBalance;
      let newTotalDeposits = vault.totalDeposits;
      let balanceAfter = client.balance;

      if (params.type === 'deposito') {
        newBalance = roundMoney(client.balance + cleanAmount);
        newVaultBalance = roundMoney(vault.vaultBalance + cleanAmount);
        newTotalDeposits = roundMoney(vault.totalDeposits + cleanAmount);
        balanceAfter = newBalance;

        if (staffSnap.exists() && params.paymentMethod === 'efectivo') {
          const staffData = staffSnap.data() as StaffMember;
          tx.update(staffRef, {
            drawerBalance: roundMoney(staffData.drawerBalance + cleanAmount),
            updatedAt: serverTimestamp(),
          });
        }
      } else if (params.type === 'retiro') {
        if (client.balance < cleanAmount) {
          throw new BankBusinessError(
            `Saldo insuficiente. Disponible en cuenta: $${client.balance.toFixed(2)}.`
          );
        }
        if (vault.vaultBalance < cleanAmount) {
          throw new BankBusinessError(
            'Fondos insuficientes en la Cuenta Principal para entregar este retiro.'
          );
        }
        newBalance = roundMoney(client.balance - cleanAmount);
        newVaultBalance = roundMoney(vault.vaultBalance - cleanAmount);
        newTotalDeposits = Math.max(0, roundMoney(vault.totalDeposits - cleanAmount));
        balanceAfter = newBalance;

        if (staffSnap.exists() && params.paymentMethod === 'efectivo') {
          const staffData = staffSnap.data() as StaffMember;
          const updatedDrawer = Math.max(0, roundMoney(staffData.drawerBalance - cleanAmount));
          tx.update(staffRef, {
            drawerBalance: updatedDrawer,
            updatedAt: serverTimestamp(),
          });
        }
      } else if (params.type === 'pago_tarjeta') {
        if (client.cardType === 'debito') {
          if (client.balance < cleanAmount) {
            throw new BankBusinessError(
              `Saldo insuficiente en tarjeta de débito. Disponible: $${client.balance.toFixed(2)}.`
            );
          }
          newBalance = roundMoney(client.balance - cleanAmount);
          newTotalDeposits = Math.max(0, roundMoney(vault.totalDeposits - cleanAmount));
          balanceAfter = newBalance;
        } else {
          const availableCredit = roundMoney(client.creditLimit - client.creditUsed);
          if (cleanAmount > availableCredit) {
            throw new BankBusinessError(
              `Crédito insuficiente. Crédito disponible: $${availableCredit.toFixed(2)}.`
            );
          }
          newCreditUsed = roundMoney(client.creditUsed + cleanAmount);
          balanceAfter = Math.max(0, roundMoney(client.creditLimit - newCreditUsed));
        }
      } else if (params.type === 'pago_credito') {
        if (client.creditUsed <= 0) {
          throw new BankBusinessError('Esta tarjeta de crédito no tiene deuda pendiente.');
        }
        if (cleanAmount > client.creditUsed) {
          throw new BankBusinessError(
            `El pago excede la deuda de la tarjeta ($${client.creditUsed.toFixed(2)}).`
          );
        }
        if (params.paymentMethod === 'sistema' || params.paymentMethod === 'qr_tarjeta') {
          if (client.balance < cleanAmount) {
            throw new BankBusinessError('Saldo insuficiente en cuenta para cubrir la tarjeta.');
          }
          newBalance = roundMoney(client.balance - cleanAmount);
          newTotalDeposits = Math.max(0, roundMoney(vault.totalDeposits - cleanAmount));
        } else {
          newVaultBalance = roundMoney(vault.vaultBalance + cleanAmount);
        }
        newCreditUsed = roundMoney(client.creditUsed - cleanAmount);
        balanceAfter = Math.max(0, roundMoney(client.creditLimit - newCreditUsed));
      }

      tx.update(clientRef, {
        balance: newBalance,
        creditUsed: newCreditUsed,
        updatedAt: serverTimestamp(),
      });

      tx.update(vaultRef, {
        vaultBalance: newVaultBalance,
        totalDeposits: newTotalDeposits,
        updatedAt: serverTimestamp(),
        updatedBy: operator.uid,
      });

      const txPayload: Omit<BankTransaction, 'createdAt'> = {
        id: txId,
        type: params.type,
        clientId: client.id,
        clientName: client.fullName,
        accountNumber: client.accountNumber,
        studentEmail: client.studentEmail,
        amount: cleanAmount,
        balanceAfter,
        description: cleanDesc,
        paymentMethod: params.paymentMethod,
        operatorId: operator.uid,
        operatorName: operator.name,
        operatorRole: operator.role,
      };
      tx.set(txRef, { ...txPayload, createdAt: serverTimestamp() });

      resultTx = txPayload;
      resultClient = {
        ...client,
        balance: newBalance,
        creditUsed: newCreditUsed,
      };
    });

    return { transaction: resultTx, updatedClient: resultClient };
  } catch (err) {
    if (err instanceof BankBusinessError) throw err;
    handleFirestoreError(err, OperationType.WRITE, `clients/${params.clientId}`);
  }
}

export async function issueLoan(
  params: {
    clientId: string;
    principal: number;
    interestRate: number;
    termWeeks: number;
    purpose: string;
    disbursementMethod: 'cuenta' | 'efectivo';
  },
  operator: { uid: string; name: string; role: StaffRole }
): Promise<BankLoan> {
  const principal = roundMoney(params.principal);
  if (!Number.isFinite(principal) || principal <= 0) {
    throw new BankBusinessError('El monto del préstamo debe ser mayor a cero.');
  }
  const interestRate = roundMoney(params.interestRate);
  if (!Number.isFinite(interestRate) || interestRate < 0 || interestRate > 100) {
    throw new BankBusinessError('La tasa de interés debe estar entre 0% y 100%.');
  }
  const termWeeks = Math.round(params.termWeeks);
  if (!Number.isFinite(termWeeks) || termWeeks < 1 || termWeeks > 52) {
    throw new BankBusinessError('El plazo debe ser de 1 a 52 semanas.');
  }
  const purpose = assertCleanString(
    params.purpose,
    'Motivo del préstamo',
    BLUEPRINT_LIMITS.PURPOSE_MIN,
    BLUEPRINT_LIMITS.PURPOSE_MAX
  );

  const interestAmount = roundMoney(principal * (interestRate / 100));
  const totalAmount = roundMoney(principal + interestAmount);

  const clientRef = doc(db, 'clients', params.clientId);
  const vaultRef = doc(db, 'vault', 'main');
  const loanId = generateSafeId('loan');
  const loanRef = doc(db, 'loans', loanId);
  const txId = generateSafeId('tx');
  const txRef = doc(db, 'transactions', txId);

  let createdLoan!: BankLoan;
  try {
    await runTransaction(db, async (tx) => {
      const clientSnap = await tx.get(clientRef);
      const vaultSnap = await tx.get(vaultRef);

      if (!clientSnap.exists()) {
        throw new BankBusinessError('El cliente seleccionado no existe.');
      }
      if (!vaultSnap.exists()) {
        throw new BankBusinessError('La Cuenta Principal no está inicializada.');
      }
      const client = clientSnap.data() as BankClient;
      if (!client.active) {
        throw new BankBusinessError('La cuenta del cliente está bloqueada.');
      }
      const vault = vaultSnap.data() as VaultConfig;

      if (vault.vaultBalance < principal) {
        throw new BankBusinessError(
          `Fondos insuficientes en Bóveda Principal (Disponible: $${vault.vaultBalance.toFixed(2)}).`
        );
      }

      const newVaultBalance = roundMoney(vault.vaultBalance - principal);
      const newLoansIssued = roundMoney(vault.totalLoansIssued + principal);
      const newClientBalance =
        params.disbursementMethod === 'cuenta'
          ? roundMoney(client.balance + principal)
          : client.balance;
      const newTotalDeposits =
        params.disbursementMethod === 'cuenta'
          ? roundMoney(vault.totalDeposits + principal)
          : vault.totalDeposits;

      if (params.disbursementMethod === 'cuenta') {
        tx.update(clientRef, {
          balance: newClientBalance,
          updatedAt: serverTimestamp(),
        });
      }

      tx.update(vaultRef, {
        vaultBalance: newVaultBalance,
        totalDeposits: newTotalDeposits,
        totalLoansIssued: newLoansIssued,
        updatedAt: serverTimestamp(),
        updatedBy: operator.uid,
      });

      const loanPayload: Omit<BankLoan, 'createdAt' | 'updatedAt'> = {
        id: loanId,
        clientId: client.id,
        clientName: client.fullName,
        accountNumber: client.accountNumber,
        studentEmail: client.studentEmail,
        principal,
        interestRate,
        interestAmount,
        totalAmount,
        paidAmount: 0,
        remainingBalance: totalAmount,
        termWeeks,
        status: 'activo',
        purpose,
        issuedBy: operator.uid,
        issuedByName: operator.name,
      };

      tx.set(loanRef, {
        ...loanPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(txRef, {
        id: txId,
        type: 'prestamo_otorgado',
        clientId: client.id,
        clientName: client.fullName,
        accountNumber: client.accountNumber,
        studentEmail: client.studentEmail,
        amount: principal,
        balanceAfter: newClientBalance,
        description: `Préstamo (${interestRate}% interés): ${purpose}`,
        paymentMethod: params.disbursementMethod === 'cuenta' ? 'sistema' : 'efectivo',
        operatorId: operator.uid,
        operatorName: operator.name,
        operatorRole: operator.role,
        createdAt: serverTimestamp(),
      });

      createdLoan = loanPayload;
    });
    return createdLoan;
  } catch (err) {
    if (err instanceof BankBusinessError) throw err;
    handleFirestoreError(err, OperationType.WRITE, `loans/${loanId}`);
  }
}

export async function payLoanInstallment(
  params: {
    loanId: string;
    amount: number;
    paymentSource: 'efectivo' | 'cuenta';
  },
  operator: { uid: string; name: string; role: StaffRole }
): Promise<void> {
  const cleanAmount = roundMoney(params.amount);
  if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
    throw new BankBusinessError('El abono debe ser mayor a cero.');
  }

  const loanRef = doc(db, 'loans', params.loanId);
  const vaultRef = doc(db, 'vault', 'main');
  const txId = generateSafeId('tx');
  const txRef = doc(db, 'transactions', txId);

  try {
    await runTransaction(db, async (tx) => {
      const loanSnap = await tx.get(loanRef);
      const vaultSnap = await tx.get(vaultRef);
      if (!loanSnap.exists() || !vaultSnap.exists()) {
        throw new BankBusinessError('No se encontró el préstamo o la bóveda.');
      }
      const loan = loanSnap.data() as BankLoan;
      if (loan.status === 'pagado') {
        throw new BankBusinessError('Este préstamo ya se encuentra pagado en su totalidad.');
      }
      if (cleanAmount > loan.remainingBalance + 0.01) {
        throw new BankBusinessError(
          `El abono excede el saldo pendiente del préstamo ($${loan.remainingBalance.toFixed(2)}).`
        );
      }

      const clientRef = doc(db, 'clients', loan.clientId);
      const clientSnap = await tx.get(clientRef);
      if (!clientSnap.exists()) {
        throw new BankBusinessError('No se encontró la cuenta del cliente.');
      }
      const client = clientSnap.data() as BankClient;
      const vault = vaultSnap.data() as VaultConfig;

      const appliedAmount = Math.min(cleanAmount, loan.remainingBalance);
      let newClientBalance = client.balance;
      let newVaultBalance = vault.vaultBalance;
      let newTotalDeposits = vault.totalDeposits;

      if (params.paymentSource === 'cuenta') {
        if (client.balance < appliedAmount) {
          throw new BankBusinessError(
            `Saldo insuficiente en cuenta del alumno ($${client.balance.toFixed(2)}).`
          );
        }
        newClientBalance = roundMoney(client.balance - appliedAmount);
        newTotalDeposits = Math.max(0, roundMoney(vault.totalDeposits - appliedAmount));
      } else {
        newVaultBalance = roundMoney(vault.vaultBalance + appliedAmount);
      }

      const interestRatio = loan.totalAmount > 0 ? loan.interestAmount / loan.totalAmount : 0;
      const interestPortion = roundMoney(appliedAmount * interestRatio);
      const principalPortion = roundMoney(appliedAmount - interestPortion);

      const newPaidAmount = roundMoney(loan.paidAmount + appliedAmount);
      const newRemaining = Math.max(0, roundMoney(loan.remainingBalance - appliedAmount));
      const newStatus = newRemaining <= 0.01 ? 'pagado' : 'activo';

      if (params.paymentSource === 'cuenta') {
        tx.update(clientRef, {
          balance: newClientBalance,
          updatedAt: serverTimestamp(),
        });
      }

      tx.update(loanRef, {
        paidAmount: newPaidAmount,
        remainingBalance: newStatus === 'pagado' ? 0 : newRemaining,
        status: newStatus,
        updatedAt: serverTimestamp(),
      });

      tx.update(vaultRef, {
        vaultBalance: newVaultBalance,
        totalDeposits: newTotalDeposits,
        totalLoansIssued: Math.max(0, roundMoney(vault.totalLoansIssued - principalPortion)),
        totalInterestEarned: roundMoney(vault.totalInterestEarned + interestPortion),
        updatedAt: serverTimestamp(),
        updatedBy: operator.uid,
      });

      tx.set(txRef, {
        id: txId,
        type: 'abono_prestamo',
        clientId: client.id,
        clientName: client.fullName,
        accountNumber: client.accountNumber,
        studentEmail: client.studentEmail,
        amount: appliedAmount,
        balanceAfter: newStatus === 'pagado' ? 0 : newRemaining,
        description:
          newStatus === 'pagado'
            ? `Liquidación total de préstamo: ${loan.purpose}`
            : `Abono a préstamo: ${loan.purpose}`,
        paymentMethod: params.paymentSource === 'cuenta' ? 'sistema' : 'efectivo',
        operatorId: operator.uid,
        operatorName: operator.name,
        operatorRole: operator.role,
        createdAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (err instanceof BankBusinessError) throw err;
    handleFirestoreError(err, OperationType.WRITE, `loans/${params.loanId}`);
  }
}
