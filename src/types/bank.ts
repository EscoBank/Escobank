import { Timestamp } from 'firebase/firestore';

export type StaffRole = 'gerente' | 'cajero';
export type CardType = 'debito' | 'credito';
export type LoanStatus = 'activo' | 'pagado' | 'vencido';
export type TransactionType =
  | 'deposito'
  | 'retiro'
  | 'pago_tarjeta'
  | 'prestamo_otorgado'
  | 'abono_prestamo'
  | 'fondeo_boveda'
  | 'pago_credito'
  | 'asignacion_caja';

export type PaymentMethod = 'efectivo' | 'qr_tarjeta' | 'sistema';

export interface VaultConfig {
  bankName: string;
  currencyName: string;
  vaultBalance: number;
  totalDeposits: number;
  totalLoansIssued: number;
  totalInterestEarned: number;
  defaultInterestRate: number;
  updatedAt?: Timestamp;
  updatedBy: string;
}

export interface StaffInvite {
  id: string;
  email: string;
  fullName: string;
  role: StaffRole;
  station: string;
  status: 'pendiente' | 'activo' | 'revocado';
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StaffMember {
  uid: string;
  email: string;
  fullName: string;
  role: StaffRole;
  station: string;
  active: boolean;
  inviteId: string;
  drawerBalance: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface BankClient {
  id: string;
  accountNumber: string;
  cardNumber: string;
  cardType: CardType;
  cardToken: string;
  fullName: string;
  gradeGroup: string;
  studentEmail: string;
  balance: number;
  creditLimit: number;
  creditUsed: number;
  active: boolean;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface BankLoan {
  id: string;
  clientId: string;
  clientName: string;
  accountNumber: string;
  studentEmail: string;
  principal: number;
  interestRate: number;
  interestAmount: number;
  totalAmount: number;
  paidAmount: number;
  remainingBalance: number;
  termWeeks: number;
  status: LoanStatus;
  purpose: string;
  issuedBy: string;
  issuedByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface BankTransaction {
  id: string;
  type: TransactionType;
  clientId: string;
  clientName: string;
  accountNumber: string;
  studentEmail: string;
  amount: number;
  balanceAfter: number;
  description: string;
  paymentMethod: PaymentMethod;
  operatorId: string;
  operatorName: string;
  operatorRole: StaffRole;
  createdAt?: Timestamp;
}

export const BOOTSTRAPPED_ADMIN_EMAIL = 'proyecto6toab@gmail.com';

// Verbatim blueprint constraints for client-side defensive validation
export const BLUEPRINT_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  ACCOUNT_PATTERN: /^ESC-[0-9]{4,8}$/,
  BANK_NAME_MIN: 2,
  BANK_NAME_MAX: 60,
  CURRENCY_MIN: 2,
  CURRENCY_MAX: 30,
  NAME_MIN: 2,
  NAME_MAX: 80,
  EMAIL_MAX: 120,
  GRADE_MAX: 30,
  STATION_MAX: 40,
  PURPOSE_MIN: 2,
  PURPOSE_MAX: 100,
  DESC_MIN: 2,
  DESC_MAX: 160,
} as const;

export function formatMoney(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function generateSafeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 16);
  return `${prefix}_${rand}`;
}

export function generateCardNumber(accountNumber: string, cardType: CardType): string {
  const bin = cardType === 'debito' ? '4532' : '5412';
  const digits = accountNumber.replace(/\D/g, '').padStart(4, '0').slice(-4);
  const mid1 = String(Math.floor(1000 + Math.random() * 9000));
  const mid2 = String(Math.floor(1000 + Math.random() * 9000));
  return `${bin} ${mid1} ${mid2} ${digits}`;
}

export function encodeCardQrPayload(client: Pick<BankClient, 'id' | 'accountNumber' | 'cardToken'>): string {
  return `AULABANK|v1|${client.id}|${client.accountNumber}|${client.cardToken}`;
}

export interface ParsedCardQr {
  clientId: string;
  accountNumber: string;
  cardToken: string;
}

export function decodeCardQrPayload(raw: string): ParsedCardQr | null {
  const trimmed = raw.trim();
  if (trimmed.startsWith('AULABANK|v1|')) {
    const parts = trimmed.split('|');
    if (parts.length === 5 && parts[2] && parts[3] && parts[4]) {
      return {
        clientId: parts[2],
        accountNumber: parts[3],
        cardToken: parts[4],
      };
    }
  }
  return null;
}

export function formatTimestamp(ts?: Timestamp): string {
  if (!ts) return 'Reciente';
  try {
    return new Intl.DateTimeFormat('es-MX', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(ts.toDate());
  } catch {
    return 'Reciente';
  }
}

export const TX_LABELS: Record<TransactionType, { label: string; sign: '+' | '-' | '·'; tone: 'emerald' | 'crimson' | 'amber' | 'slate' }> = {
  deposito: { label: 'Depósito en efectivo', sign: '+', tone: 'emerald' },
  retiro: { label: 'Retiro de efectivo', sign: '-', tone: 'crimson' },
  pago_tarjeta: { label: 'Pago con tarjeta QR', sign: '-', tone: 'crimson' },
  prestamo_otorgado: { label: 'Préstamo otorgado', sign: '+', tone: 'amber' },
  abono_prestamo: { label: 'Abono a préstamo', sign: '-', tone: 'emerald' },
  fondeo_boveda: { label: 'Fondeo de bóveda', sign: '+', tone: 'emerald' },
  pago_credito: { label: 'Pago de tarjeta crédito', sign: '-', tone: 'emerald' },
  asignacion_caja: { label: 'Asignación a caja', sign: '·', tone: 'slate' },
};
