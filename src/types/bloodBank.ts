export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';

export type UserRole = 'user' | 'donor' | 'admin';

export type RequestUrgency = 'normal' | 'urgent' | 'critical';

export type RequestStatus = 'pending' | 'approved' | 'fulfilled' | 'cancelled';

export type StockStatus = 'sufficient' | 'low' | 'critical';

export type AppPage = 'home' | 'inventory' | 'request' | 'donate' | 'dashboard' | 'admin';

export const BLOOD_GROUPS: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export const BLOOD_GROUP_DOC_ID: Record<BloodGroup, string> = {
  'A+': 'A_pos',
  'A-': 'A_neg',
  'B+': 'B_pos',
  'B-': 'B_neg',
  'AB+': 'AB_pos',
  'AB-': 'AB_neg',
  'O+': 'O_pos',
  'O-': 'O_neg',
};

export const BANGLADESH_DISTRICTS: string[] = [
  'ঢাকা',
  'চট্টগ্রাম',
  'রাজশাহী',
  'খুলনা',
  'সিলেট',
  'বরিশাল',
  'রংপুর',
  'ময়মনসিংহ',
  'কুমিল্লা',
  'গাজীপুর',
  'নারায়ণগঞ্জ',
  'বগুড়া',
  'যশোর',
  'কক্সবাজার',
  'ফরিদপুর',
  'টাঙ্গাইল',
  'দিনাজপুর',
  'নোয়াখালী',
];

export interface TimestampLike {
  toDate?: () => Date;
  seconds?: number;
}

export interface InventoryItem {
  id: string;
  bloodGroup: BloodGroup;
  bagsAvailable: number;
  thresholdLow: number;
  thresholdCritical: number;
  updatedAt?: TimestampLike | null;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  bloodGroup: BloodGroup | '';
  district: string;
  role: UserRole;
  isDonor: boolean;
  lastDonationDate: string;
  smsOptIn: boolean;
  createdAt?: TimestampLike | null;
  updatedAt?: TimestampLike | null;
}

export interface DonorProfile {
  uid: string;
  name: string;
  age?: number;
  bloodGroup: BloodGroup;
  district: string;
  area: string;
  lastDonationDate: string;
  available: boolean;
  totalDonations: number;
  smsAlertsEnabled: boolean;
  createdAt?: TimestampLike | null;
  updatedAt?: TimestampLike | null;
}

export interface RequestResponse {
  id: string;
  requestId: string;
  donorId: string;
  donorName: string;
  donorBloodGroup: BloodGroup;
  donorAge: number;
  donorDistrict: string;
  donorPhone: string;
  bagsOffered: number;
  message: string;
  createdAt?: TimestampLike | null;
}

export interface BloodRequest {
  id: string;
  requesterId: string;
  requesterName: string;
  patientName: string;
  bloodGroup: BloodGroup;
  bagsNeeded: number;
  bagsFulfilled: number;
  hospital: string;
  location: string;
  district: string;
  reason: string;
  urgency: RequestUrgency;
  status: RequestStatus;
  smsSentCount: number;
  createdAt?: TimestampLike | null;
  updatedAt?: TimestampLike | null;
}

export interface DonationRecord {
  id: string;
  donorId: string;
  donorName: string;
  bloodGroup: BloodGroup;
  bags: number;
  hospital: string;
  location: string;
  donationDate: string;
  recordedBy: string;
  notes: string;
  createdAt?: TimestampLike | null;
}

export interface SmsAlertLog {
  id: string;
  requestId: string;
  bloodGroup: BloodGroup;
  hospital: string;
  location: string;
  urgency: 'urgent' | 'critical';
  bagsNeeded: number;
  recipientCount: number;
  message: string;
  deliveryStatus: 'queued' | 'dispatched';
  triggeredBy: string;
  createdAt?: TimestampLike | null;
}

export interface UrgentBroadcast {
  id: string;
  requestId: string;
  bloodGroup: BloodGroup;
  hospital: string;
  district: string;
  bagsNeeded: number;
  urgency: 'urgent' | 'critical';
  message: string;
  triggeredBy: string;
  createdAt?: TimestampLike | null;
}

export interface AdminRecord {
  uid: string;
  email: string;
  grantedBy: string;
  createdAt?: TimestampLike | null;
}
