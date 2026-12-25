import type { BloodGroup, RequestStatus, RequestUrgency, StockStatus } from '../types/bloodBank';

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

/** Exact regex patterns mirrored from firebase-blueprint.json */
export const BD_PHONE_REGEX = /^01[3-9][0-9]{8}$/;
export const VALID_ID_REGEX = /^[a-zA-Z0-9_\-]+$/;

/** Whole-blood ABO/Rh compatibility matrix */
export const COMPATIBILITY_MAP: Record<BloodGroup, { canDonateTo: BloodGroup[]; canReceiveFrom: BloodGroup[] }> = {
  'O-': {
    canDonateTo: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'],
    canReceiveFrom: ['O-'],
  },
  'O+': {
    canDonateTo: ['O+', 'A+', 'B+', 'AB+'],
    canReceiveFrom: ['O+', 'O-'],
  },
  'A-': {
    canDonateTo: ['A+', 'A-', 'AB+', 'AB-'],
    canReceiveFrom: ['A-', 'O-'],
  },
  'A+': {
    canDonateTo: ['A+', 'AB+'],
    canReceiveFrom: ['A+', 'A-', 'O+', 'O-'],
  },
  'B-': {
    canDonateTo: ['B+', 'B-', 'AB+', 'AB-'],
    canReceiveFrom: ['B-', 'O-'],
  },
  'B+': {
    canDonateTo: ['B+', 'AB+'],
    canReceiveFrom: ['B+', 'B-', 'O+', 'O-'],
  },
  'AB-': {
    canDonateTo: ['AB+', 'AB-'],
    canReceiveFrom: ['AB-', 'A-', 'B-', 'O-'],
  },
  'AB+': {
    canDonateTo: ['AB+'],
    canReceiveFrom: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'],
  },
};

export function toBanglaDigits(value: number | string): string {
  return String(value).replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

export function normalizeBangladeshPhone(raw: string): string {
  const digitsOnly = raw.replace(/\s|-/g, '').replace(/^\+88/, '').replace(/^88/, '');
  return digitsOnly.replace(/[০-৯]/g, (ch) => {
    const idx = BN_DIGITS.indexOf(ch);
    return idx >= 0 ? String(idx) : ch;
  });
}

export function isValidBangladeshPhone(raw: string): boolean {
  return BD_PHONE_REGEX.test(normalizeBangladeshPhone(raw));
}

export function getStockStatus(
  bagsAvailable: number,
  thresholdLow = 10,
  thresholdCritical = 4,
): StockStatus {
  if (bagsAvailable <= thresholdCritical) return 'critical';
  if (bagsAvailable <= thresholdLow) return 'low';
  return 'sufficient';
}

export function getStockStatusLabelBn(status: StockStatus): string {
  if (status === 'critical') return 'সংকটাপন্ন';
  if (status === 'low') return 'কম মজুদ';
  return 'পর্যাপ্ত';
}

export function getUrgencyLabelBn(urgency: RequestUrgency): string {
  if (urgency === 'critical') return 'অতি জরুরি';
  if (urgency === 'urgent') return 'জরুরি';
  return 'সাধারণ';
}

export function getRequestStatusLabelBn(status: RequestStatus): string {
  if (status === 'pending') return 'অপেক্ষমাণ';
  if (status === 'approved') return 'অনুমোদিত';
  if (status === 'fulfilled') return 'সম্পন্ন';
  return 'বাতিল';
}

export function getBloodCompatibility(group: BloodGroup) {
  return COMPATIBILITY_MAP[group];
}

export interface EligibilityResult {
  eligible: boolean;
  daysSinceLastDonation: number | null;
  daysRemaining: number;
  nextEligibleDate: string | null;
  messageBn: string;
}

const MIN_DONATION_INTERVAL_DAYS = 90;

export function calculateDonationEligibility(
  lastDonationDate: string,
  referenceDate: Date = new Date(),
): EligibilityResult {
  const trimmed = lastDonationDate.trim();
  if (!trimmed) {
    return {
      eligible: true,
      daysSinceLastDonation: null,
      daysRemaining: 0,
      nextEligibleDate: null,
      messageBn: 'আপনি এখন রক্তদানের জন্য সম্পূর্ণ উপযুক্ত।',
    };
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return {
      eligible: true,
      daysSinceLastDonation: null,
      daysRemaining: 0,
      nextEligibleDate: null,
      messageBn: 'সঠিক তারিখ প্রদান করলে পরবর্তী রক্তদানের সময় জানা যাবে।',
    };
  }

  const refUtc = Date.UTC(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const lastUtc = Date.UTC(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
  const diffDays = Math.floor((refUtc - lastUtc) / (1000 * 60 * 60 * 24));

  if (diffDays >= MIN_DONATION_INTERVAL_DAYS) {
    return {
      eligible: true,
      daysSinceLastDonation: diffDays,
      daysRemaining: 0,
      nextEligibleDate: null,
      messageBn: `সর্বশেষ রক্তদানের পর ${toBanglaDigits(diffDays)} দিন হয়েছে। আপনি এখন রক্তদানের জন্য উপযুক্ত।`,
    };
  }

  const safeDaysSince = Math.max(0, diffDays);
  const daysRemaining = MIN_DONATION_INTERVAL_DAYS - safeDaysSince;
  const nextDate = new Date(lastUtc + MIN_DONATION_INTERVAL_DAYS * 24 * 60 * 60 * 1000);
  const nextDateStr = nextDate.toISOString().slice(0, 10);

  return {
    eligible: false,
    daysSinceLastDonation: safeDaysSince,
    daysRemaining,
    nextEligibleDate: nextDateStr,
    messageBn: `নিরাপদ বিরতির জন্য আরও ${toBanglaDigits(daysRemaining)} দিন অপেক্ষা করুন (${formatDateBn(nextDateStr)} তারিখ থেকে উপযুক্ত)।`,
  };
}

export function formatDateBn(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  const months = [
    'জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
    'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর',
  ];
  return `${toBanglaDigits(parsed.getDate())} ${months[parsed.getMonth()]} ${toBanglaDigits(parsed.getFullYear())}`;
}

export function formatTimestampBn(ts?: { toDate?: () => Date; seconds?: number } | null): string {
  if (!ts) return 'এইমাত্র';
  const date = ts.toDate ? ts.toDate() : ts.seconds ? new Date(ts.seconds * 1000) : null;
  if (!date || Number.isNaN(date.getTime())) return 'এইমাত্র';
  const diffMin = Math.floor((Date.now() - date.getTime()) / 60000);
  if (diffMin < 1) return 'এইমাত্র';
  if (diffMin < 60) return `${toBanglaDigits(diffMin)} মিনিট আগে`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${toBanglaDigits(diffHours)} ঘণ্টা আগে`;
  return formatDateBn(date.toISOString());
}

export function formatUrgentSmsMessage(params: {
  bloodGroup: BloodGroup;
  bagsNeeded: number;
  hospital: string;
  location: string;
  district: string;
  urgency: RequestUrgency;
  reason?: string;
}): string {
  const tag = params.urgency === 'critical' ? 'অতি জরুরি রক্তের প্রয়োজন' : params.urgency === 'urgent' ? 'জরুরি রক্তের প্রয়োজন' : 'রক্তের আবেদন';
  const reasonSnippet = params.reason?.trim() ? ` কারণ: ${params.reason.trim().slice(0, 80)}।` : '';
  return `[রক্তসেবা] ${tag}: ${params.bloodGroup} গ্রুপের ${toBanglaDigits(params.bagsNeeded)} ব্যাগ রক্ত প্রয়োজন। হাসপাতাল: ${params.hospital.trim()}, ${params.location.trim()} (${params.district})।${reasonSnippet} যোগাযোগ করতে রক্তসেবা পোর্টালে প্রবেশ করুন।`.slice(0, 500);
}

export interface RequestFormInput {
  patientName: string;
  bloodGroup: BloodGroup | '';
  bagsNeeded: number;
  hospital: string;
  location: string;
  district: string;
  phone: string;
  reason: string;
  urgency: RequestUrgency;
}

export function validateRequestForm(input: RequestFormInput): Partial<Record<keyof RequestFormInput, string>> {
  const errors: Partial<Record<keyof RequestFormInput, string>> = {};
  if (input.patientName.trim().length < 2) {
    errors.patientName = 'রোগীর নাম কমপক্ষে ২ অক্ষরের হতে হবে।';
  } else if (input.patientName.trim().length > 100) {
    errors.patientName = 'রোগীর নাম সর্বোচ্চ ১০০ অক্ষরের মধ্যে রাখুন।';
  }
  if (!input.bloodGroup) {
    errors.bloodGroup = 'রক্তের গ্রুপ নির্বাচন করুন।';
  }
  if (!Number.isInteger(input.bagsNeeded) || input.bagsNeeded < 1 || input.bagsNeeded > 20) {
    errors.bagsNeeded = 'ব্যাগের সংখ্যা ১ থেকে ২০ এর মধ্যে হতে হবে।';
  }
  if (input.hospital.trim().length < 2) {
    errors.hospital = 'হাসপাতালের নাম লিখুন।';
  }
  if (input.location.trim().length < 2) {
    errors.location = 'এলাকা বা ঠিকানা উল্লেখ করুন।';
  }
  if (!input.district.trim()) {
    errors.district = 'জেলা নির্বাচন করুন।';
  }
  if (!isValidBangladeshPhone(input.phone)) {
    errors.phone = 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (যেমন: 01712345678)।';
  }
  if (input.reason.trim().length < 3) {
    errors.reason = 'রক্তের প্রয়োজনের কারণ লিখুন।';
  } else if (input.reason.trim().length > 500) {
    errors.reason = 'কারণ সর্বোচ্চ ৫০০ অক্ষরের মধ্যে লিখুন।';
  }
  return errors;
}

export interface DonorFormInput {
  name: string;
  age: number | string;
  bloodGroup: BloodGroup | '';
  district: string;
  area: string;
  phone: string;
  lastDonationDate: string;
}

export function validateDonorForm(input: DonorFormInput): Partial<Record<keyof DonorFormInput, string>> {
  const errors: Partial<Record<keyof DonorFormInput, string>> = {};
  if (input.name.trim().length < 2) {
    errors.name = 'আপনার পূর্ণ নাম লিখুন।';
  } else if (input.name.trim().length > 100) {
    errors.name = 'নাম সর্বোচ্চ ১০০ অক্ষরের মধ্যে রাখুন।';
  }

  const rawAge = String(input.age ?? '').trim();
  const parsedAge = Number(rawAge);
  if (!rawAge || Number.isNaN(parsedAge) || !Number.isInteger(parsedAge)) {
    errors.age = 'সঠিক বয়স লিখুন (১৮–৬০ বছর)।';
  } else if (parsedAge < 18) {
    errors.age = 'রক্তদানের জন্য বয়স কমপক্ষে ১৮ বছর হতে হবে।';
  } else if (parsedAge > 60) {
    errors.age = 'রক্তদানের জন্য বয়স সর্বোচ্চ ৬০ বছরের মধ্যে হতে হবে।';
  }

  if (!input.bloodGroup) {
    errors.bloodGroup = 'রক্তের গ্রুপ নির্বাচন করুন।';
  }
  if (!input.district.trim()) {
    errors.district = 'জেলা নির্বাচন করুন।';
  }
  if (input.area.trim().length < 2) {
    errors.area = 'এলাকা বা থানার নাম লিখুন।';
  }
  if (!isValidBangladeshPhone(input.phone)) {
    errors.phone = 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (যেমন: 01712345678)।';
  }
  if (input.lastDonationDate.trim()) {
    const parsed = new Date(input.lastDonationDate);
    if (Number.isNaN(parsed.getTime())) {
      errors.lastDonationDate = 'সঠিক তারিখ নির্বাচন করুন।';
    }
  }
  return errors;
}

export interface DonorResponseInput {
  bagsOffered: number;
  message: string;
  phone: string;
  sharePhone: boolean;
}

export function validateDonorResponseForm(
  input: DonorResponseInput,
): Partial<Record<keyof DonorResponseInput, string>> {
  const errors: Partial<Record<keyof DonorResponseInput, string>> = {};
  if (!Number.isInteger(input.bagsOffered) || input.bagsOffered < 1 || input.bagsOffered > 5) {
    errors.bagsOffered = 'ব্যাগের সংখ্যা ১ থেকে ৫ এর মধ্যে হতে হবে।';
  }
  if (input.message.trim().length < 3) {
    errors.message = 'কমপক্ষে ৩ অক্ষরের একটি বার্তা লিখুন।';
  } else if (input.message.trim().length > 400) {
    errors.message = 'বার্তা সর্বোচ্চ ৪০০ অক্ষরের মধ্যে রাখুন।';
  }
  if (input.sharePhone && !isValidBangladeshPhone(input.phone)) {
    errors.phone = 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন।';
  }
  return errors;
}

export function makeSafeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  const cleanedPrefix = prefix.replace(/[^a-zA-Z0-9_\-]/g, '');
  return `${cleanedPrefix}_${ts}_${rand}`.slice(0, 64);
}

export interface SearchableUser {
  uid: string;
  displayName: string;
  email: string;
  bloodGroup?: string;
  district?: string;
}

export function filterUsersForAdmin<T extends SearchableUser>(users: T[], rawQuery: string): T[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return users;
  return users.filter(
    (u) =>
      u.displayName.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.uid.toLowerCase().includes(q) ||
      (u.bloodGroup ?? '').toLowerCase().includes(q) ||
      (u.district ?? '').toLowerCase().includes(q),
  );
}

