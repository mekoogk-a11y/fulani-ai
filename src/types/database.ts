import { Locale } from './dictionary';

export type UserRole = 'contributor' | 'reviewer' | 'admin';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  preferredLocale: Locale;
  contributionsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ContactMessage {
  id: string;
  senderName: string;
  senderEmail: string;
  subject: string;
  message: string;
  senderUid: string;
  createdAt: string;
}

export interface PlatformSupportSettings {
  bankName: string;
  accountNumber: string;
  whatsappNumber: string;
  updatedAt: string;
}

export interface TransparencySummary {
  hasPublishedTotal: boolean;
  totalAmount: number;
  currency: string;
  notes?: string;
  updatedAt: string;
}

export type TransparencyRecordType = 'allocation' | 'milestone' | 'report';

export interface TransparencyRecord {
  id: string;
  recordType: TransparencyRecordType;
  title: string;
  categoryOrPhase: string;
  amountLabel?: string;
  statusLabel: string;
  summary: string;
  published: boolean;
  createdAt: string;
  updatedAt: string;
}
