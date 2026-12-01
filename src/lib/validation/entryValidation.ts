import { PartOfSpeech } from '../../types/dictionary';
import {
  PlatformSupportSettings,
  TransparencyRecordType,
  TransparencySummary,
} from '../../types/database';

export const BLUEPRINT_LIMITS = {
  SLUG_MAX: 80,
  SLUG_PATTERN: /^[a-z0-9-]+$/,
  ID_MAX: 128,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  HEADWORD_MAX: 120,
  AJAMI_MAX: 120,
  IPA_MAX: 120,
  MEANING_MAX: 300,
  DEFINITION_MAX: 800,
  EXAMPLE_MAX: 300,
  CONTRIBUTOR_NAME_MAX: 100,
  SUBJECT_MAX: 160,
  MESSAGE_MAX: 1500,
  BANK_NAME_MAX: 120,
  ACCOUNT_NUMBER_MAX: 64,
  WHATSAPP_MAX: 32,
  CURRENCY_MAX: 24,
  NOTES_MAX: 400,
  RECORD_TITLE_MAX: 160,
  CATEGORY_MAX: 80,
  AMOUNT_LABEL_MAX: 64,
  STATUS_LABEL_MAX: 40,
  SUMMARY_MAX: 800,
  VALID_POS: ['noun', 'verb', 'adjective', 'adverb', 'pronoun', 'proverb', 'phrase'] as PartOfSpeech[],
  VALID_RECORD_TYPES: ['allocation', 'milestone', 'report'] as TransparencyRecordType[],
};

export const DEFAULT_SUPPORT_SETTINGS: PlatformSupportSettings = {
  bankName: 'بنك الخرطوم',
  accountNumber: '2813955',
  whatsappNumber: '+249919980435',
  updatedAt: '',
};

export const DEFAULT_TRANSPARENCY_SUMMARY: TransparencySummary = {
  hasPublishedTotal: false,
  totalAmount: 0,
  currency: 'SDG',
  notes: '',
  updatedAt: '',
};

export function formatWhatsAppUrl(whatsappNumber: string): string {
  const digits = whatsappNumber.replace(/[^\d]/g, '');
  return digits ? `https://wa.me/${digits}` : 'https://wa.me/249919980435';
}

export interface SubmissionInput {
  headword: string;
  ajami?: string;
  ipa?: string;
  partOfSpeech: string;
  dialectId: string;
  meaningEn: string;
  meaningAr?: string;
  meaningFr?: string;
  exampleSentence?: string;
  contributorName: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export function validateSubmissionInput(input: SubmissionInput): ValidationResult {
  const errors: Record<string, string> = {};

  const headword = input.headword.trim();
  if (!headword) {
    errors.headword = 'Headword is required.';
  } else if (headword.length > BLUEPRINT_LIMITS.HEADWORD_MAX) {
    errors.headword = `Headword must be ${BLUEPRINT_LIMITS.HEADWORD_MAX} characters or fewer.`;
  }

  if (!BLUEPRINT_LIMITS.VALID_POS.includes(input.partOfSpeech as PartOfSpeech)) {
    errors.partOfSpeech = 'Select a valid part of speech.';
  }

  const dialectId = input.dialectId.trim();
  if (!dialectId || !BLUEPRINT_LIMITS.ID_PATTERN.test(dialectId)) {
    errors.dialectId = 'Select a valid regional dialect.';
  }

  const meaningEn = input.meaningEn.trim();
  if (!meaningEn) {
    errors.meaningEn = 'English translation or gloss is required.';
  } else if (meaningEn.length > BLUEPRINT_LIMITS.MEANING_MAX) {
    errors.meaningEn = `Meaning must be ${BLUEPRINT_LIMITS.MEANING_MAX} characters or fewer.`;
  }

  if (input.ajami && input.ajami.trim().length > BLUEPRINT_LIMITS.AJAMI_MAX) {
    errors.ajami = `Ajami script must be ${BLUEPRINT_LIMITS.AJAMI_MAX} characters or fewer.`;
  }

  if (input.ipa && input.ipa.trim().length > BLUEPRINT_LIMITS.IPA_MAX) {
    errors.ipa = `IPA transcription must be ${BLUEPRINT_LIMITS.IPA_MAX} characters or fewer.`;
  }

  if (input.exampleSentence && input.exampleSentence.trim().length > BLUEPRINT_LIMITS.EXAMPLE_MAX) {
    errors.exampleSentence = `Example sentence must be ${BLUEPRINT_LIMITS.EXAMPLE_MAX} characters or fewer.`;
  }

  const contributorName = input.contributorName.trim();
  if (!contributorName) {
    errors.contributorName = 'Contributor attribution name is required.';
  } else if (contributorName.length > BLUEPRINT_LIMITS.CONTRIBUTOR_NAME_MAX) {
    errors.contributorName = `Name must be ${BLUEPRINT_LIMITS.CONTRIBUTOR_NAME_MAX} characters or fewer.`;
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export interface ContactInput {
  senderName: string;
  senderEmail: string;
  subject: string;
  message: string;
}

export function validateContactInput(input: ContactInput): ValidationResult {
  const errors: Record<string, string> = {};
  if (!input.senderName.trim()) {
    errors.senderName = 'Name is required.';
  } else if (input.senderName.trim().length > BLUEPRINT_LIMITS.CONTRIBUTOR_NAME_MAX) {
    errors.senderName = 'Name exceeds maximum length.';
  }

  const email = input.senderEmail.trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.senderEmail = 'Enter a valid email address.';
  }

  if (input.subject.trim().length < 2 || input.subject.trim().length > BLUEPRINT_LIMITS.SUBJECT_MAX) {
    errors.subject = 'Subject must be between 2 and 160 characters.';
  }

  if (input.message.trim().length < 5 || input.message.trim().length > BLUEPRINT_LIMITS.MESSAGE_MAX) {
    errors.message = 'Message must be between 5 and 1500 characters.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export interface SupportSettingsInput {
  bankName: string;
  accountNumber: string;
  whatsappNumber: string;
}

export function validateSupportSettings(input: SupportSettingsInput): ValidationResult {
  const errors: Record<string, string> = {};
  const bankName = input.bankName.trim();
  const accountNumber = input.accountNumber.trim();
  const whatsappNumber = input.whatsappNumber.trim();

  if (bankName.length < 2 || bankName.length > BLUEPRINT_LIMITS.BANK_NAME_MAX) {
    errors.bankName = 'Bank name must be between 2 and 120 characters.';
  }

  if (accountNumber.length < 2 || accountNumber.length > BLUEPRINT_LIMITS.ACCOUNT_NUMBER_MAX) {
    errors.accountNumber = 'Account number must be between 2 and 64 characters.';
  }

  const digits = whatsappNumber.replace(/[^\d]/g, '');
  if (
    whatsappNumber.length < 5 ||
    whatsappNumber.length > BLUEPRINT_LIMITS.WHATSAPP_MAX ||
    digits.length < 7
  ) {
    errors.whatsappNumber = 'Enter a valid WhatsApp number with country code.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export interface TransparencySummaryInput {
  hasPublishedTotal: boolean;
  totalAmount: number;
  currency: string;
  notes?: string;
}

export function validateTransparencySummary(input: TransparencySummaryInput): ValidationResult {
  const errors: Record<string, string> = {};

  if (typeof input.totalAmount !== 'number' || Number.isNaN(input.totalAmount) || input.totalAmount < 0) {
    errors.totalAmount = 'Total amount must be zero or a positive number.';
  }

  const currency = input.currency.trim();
  if (currency.length < 1 || currency.length > BLUEPRINT_LIMITS.CURRENCY_MAX) {
    errors.currency = 'Currency code must be between 1 and 24 characters.';
  }

  if (input.notes && input.notes.trim().length > BLUEPRINT_LIMITS.NOTES_MAX) {
    errors.notes = `Notes must be ${BLUEPRINT_LIMITS.NOTES_MAX} characters or fewer.`;
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export interface TransparencyRecordInput {
  recordType: string;
  title: string;
  categoryOrPhase: string;
  amountLabel?: string;
  statusLabel: string;
  summary: string;
}

export function validateTransparencyRecord(input: TransparencyRecordInput): ValidationResult {
  const errors: Record<string, string> = {};

  if (!BLUEPRINT_LIMITS.VALID_RECORD_TYPES.includes(input.recordType as TransparencyRecordType)) {
    errors.recordType = 'Record type must be allocation, milestone, or report.';
  }

  const title = input.title.trim();
  if (title.length < 2 || title.length > BLUEPRINT_LIMITS.RECORD_TITLE_MAX) {
    errors.title = 'Title must be between 2 and 160 characters.';
  }

  const category = input.categoryOrPhase.trim();
  if (category.length < 1 || category.length > BLUEPRINT_LIMITS.CATEGORY_MAX) {
    errors.categoryOrPhase = 'Category or phase must be between 1 and 80 characters.';
  }

  if (input.amountLabel && input.amountLabel.trim().length > BLUEPRINT_LIMITS.AMOUNT_LABEL_MAX) {
    errors.amountLabel = `Amount label must be ${BLUEPRINT_LIMITS.AMOUNT_LABEL_MAX} characters or fewer.`;
  }

  const statusLabel = input.statusLabel.trim();
  if (statusLabel.length < 1 || statusLabel.length > BLUEPRINT_LIMITS.STATUS_LABEL_MAX) {
    errors.statusLabel = 'Status label must be between 1 and 40 characters.';
  }

  const summary = input.summary.trim();
  if (summary.length < 2 || summary.length > BLUEPRINT_LIMITS.SUMMARY_MAX) {
    errors.summary = 'Summary must be between 2 and 800 characters.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}
