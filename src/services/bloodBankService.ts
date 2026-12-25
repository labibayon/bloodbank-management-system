import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  BLOOD_GROUP_DOC_ID,
  BLOOD_GROUPS,
  type AdminRecord,
  type BloodGroup,
  type BloodRequest,
  type DonationRecord,
  type DonorProfile,
  type InventoryItem,
  type RequestResponse,
  type RequestStatus,
  type RequestUrgency,
  type SmsAlertLog,
  type UrgentBroadcast,
  type UserProfile,
} from '../types/bloodBank';
import {
  formatUrgentSmsMessage,
  makeSafeDocId,
  normalizeBangladeshPhone,
} from '../utils/bloodBank';

export async function ensureUserProfile(params: {
  uid: string;
  displayName: string;
  email: string;
  isBootstrapAdmin: boolean;
}): Promise<UserProfile> {
  const path = `users/${params.uid}`;
  try {
    const ref = doc(db, 'users', params.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    const payload = {
      uid: params.uid,
      displayName: (params.displayName || 'সদস্য').slice(0, 100),
      email: params.email.slice(0, 150),
      phone: '',
      bloodGroup: '' as const,
      district: '',
      role: params.isBootstrapAdmin ? ('admin' as const) : ('user' as const),
      isDonor: false,
      lastDonationDate: '',
      smsOptIn: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    const created = await getDoc(ref);
    return created.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function checkIsAdminRecord(uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function fetchInventoryOnce(): Promise<InventoryItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'inventory'), limit(16)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<InventoryItem, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'inventory');
  }
}

export async function updateInventoryBagCount(params: {
  bloodGroup: BloodGroup;
  bagsAvailable: number;
  thresholdLow?: number;
  thresholdCritical?: number;
}): Promise<void> {
  const docId = BLOOD_GROUP_DOC_ID[params.bloodGroup];
  const path = `inventory/${docId}`;
  try {
    const ref = doc(db, 'inventory', docId);
    const snap = await getDoc(ref);
    const clampedBags = Math.max(0, Math.min(10000, Math.floor(params.bagsAvailable)));
    if (snap.exists()) {
      const curr = snap.data() as InventoryItem;
      await updateDoc(ref, {
        bagsAvailable: clampedBags,
        thresholdLow: Math.max(0, Math.min(1000, params.thresholdLow ?? curr.thresholdLow)),
        thresholdCritical: Math.max(0, Math.min(500, params.thresholdCritical ?? curr.thresholdCritical)),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        bloodGroup: params.bloodGroup,
        bagsAvailable: clampedBags,
        thresholdLow: Math.max(0, Math.min(1000, params.thresholdLow ?? 10)),
        thresholdCritical: Math.max(0, Math.min(500, params.thresholdCritical ?? 4)),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function registerOrUpdateDonor(params: {
  uid: string;
  name: string;
  age: number;
  bloodGroup: BloodGroup;
  district: string;
  area: string;
  phone: string;
  lastDonationDate: string;
  available: boolean;
  smsAlertsEnabled: boolean;
}): Promise<void> {
  const normalizedPhone = normalizeBangladeshPhone(params.phone);
  const clampedAge = Math.max(18, Math.min(60, Math.floor(params.age)));
  const path = `donors/${params.uid}`;
  try {
    const donorRef = doc(db, 'donors', params.uid);
    const contactRef = doc(db, 'donorContacts', params.uid);
    const userRef = doc(db, 'users', params.uid);

    const [donorSnap, contactSnap, userSnap] = await Promise.all([
      getDoc(donorRef),
      getDoc(contactRef),
      getDoc(userRef),
    ]);

    const batch = writeBatch(db);

    if (donorSnap.exists()) {
      batch.update(donorRef, {
        name: params.name.trim().slice(0, 100),
        age: clampedAge,
        bloodGroup: params.bloodGroup,
        district: params.district.trim().slice(0, 60),
        area: params.area.trim().slice(0, 120),
        lastDonationDate: params.lastDonationDate.trim().slice(0, 20),
        available: params.available,
        smsAlertsEnabled: params.smsAlertsEnabled,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(donorRef, {
        uid: params.uid,
        name: params.name.trim().slice(0, 100),
        age: clampedAge,
        bloodGroup: params.bloodGroup,
        district: params.district.trim().slice(0, 60),
        area: params.area.trim().slice(0, 120),
        lastDonationDate: params.lastDonationDate.trim().slice(0, 20),
        available: params.available,
        totalDonations: 0,
        smsAlertsEnabled: params.smsAlertsEnabled,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (contactSnap.exists()) {
      batch.update(contactRef, {
        phone: normalizedPhone,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(contactRef, {
        ownerId: params.uid,
        phone: normalizedPhone,
        updatedAt: serverTimestamp(),
      });
    }

    if (userSnap.exists()) {
      batch.update(userRef, {
        displayName: params.name.trim().slice(0, 100),
        phone: normalizedPhone,
        bloodGroup: params.bloodGroup,
        district: params.district.trim().slice(0, 60),
        isDonor: true,
        lastDonationDate: params.lastDonationDate.trim().slice(0, 20),
        smsOptIn: params.smsAlertsEnabled,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserPreferences(params: {
  uid: string;
  displayName: string;
  phone: string;
  bloodGroup: BloodGroup | '';
  district: string;
  lastDonationDate: string;
  smsOptIn: boolean;
}): Promise<void> {
  const path = `users/${params.uid}`;
  try {
    const normalizedPhone = params.phone ? normalizeBangladeshPhone(params.phone) : '';
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', params.uid), {
      displayName: params.displayName.trim().slice(0, 100),
      phone: normalizedPhone,
      bloodGroup: params.bloodGroup,
      district: params.district.trim().slice(0, 60),
      lastDonationDate: params.lastDonationDate.trim().slice(0, 20),
      smsOptIn: params.smsOptIn,
      updatedAt: serverTimestamp(),
    });

    const donorRef = doc(db, 'donors', params.uid);
    const donorSnap = await getDoc(donorRef);
    if (donorSnap.exists()) {
      batch.update(donorRef, {
        district: (params.district.trim() || (donorSnap.data().district as string)).slice(0, 60),
        smsAlertsEnabled: params.smsOptIn,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createRequestResponse(params: {
  requestId: string;
  donorId: string;
  donorName: string;
  donorBloodGroup: BloodGroup;
  donorAge: number;
  donorDistrict: string;
  donorPhone: string;
  bagsOffered: number;
  message: string;
}): Promise<string> {
  const responseId = makeSafeDocId('resp');
  const path = `requests/${params.requestId}/responses/${responseId}`;
  try {
    const cleanPhone = params.donorPhone ? normalizeBangladeshPhone(params.donorPhone) : '';
    await setDoc(doc(db, 'requests', params.requestId, 'responses', responseId), {
      requestId: params.requestId,
      donorId: params.donorId,
      donorName: params.donorName.trim().slice(0, 100),
      donorBloodGroup: params.donorBloodGroup,
      donorAge: Math.max(18, Math.min(60, Math.floor(params.donorAge))),
      donorDistrict: params.donorDistrict.trim().slice(0, 60),
      donorPhone: cleanPhone,
      bagsOffered: Math.max(1, Math.min(5, Math.floor(params.bagsOffered))),
      message: params.message.trim().slice(0, 400),
      createdAt: serverTimestamp(),
    });
    return responseId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchRequestResponses(requestId: string): Promise<RequestResponse[]> {
  const path = `requests/${requestId}/responses`;
  try {
    const q = query(collection(db, 'requests', requestId, 'responses'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<RequestResponse, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteRequestResponse(requestId: string, responseId: string): Promise<void> {
  const path = `requests/${requestId}/responses/${responseId}`;
  try {
    await deleteDoc(doc(db, 'requests', requestId, 'responses', responseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminToggleDonorAvailability(donorId: string, available: boolean): Promise<void> {
  const path = `donors/${donorId}`;
  try {
    await updateDoc(doc(db, 'donors', donorId), {
      available,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createBloodRequestWithAlert(params: {
  requesterId: string;
  requesterName: string;
  patientName: string;
  bloodGroup: BloodGroup;
  bagsNeeded: number;
  hospital: string;
  location: string;
  district: string;
  phone: string;
  reason: string;
  urgency: RequestUrgency;
  matchingDonorCount: number;
}): Promise<{ requestId: string; alertCreated: boolean }> {
  const requestId = makeSafeDocId('req');
  const normalizedPhone = normalizeBangladeshPhone(params.phone);
  const path = `requests/${requestId}`;

  try {
    const batch = writeBatch(db);
    const reqRef = doc(db, 'requests', requestId);
    const contactRef = doc(db, 'requestContacts', requestId);

    batch.set(reqRef, {
      requesterId: params.requesterId,
      requesterName: params.requesterName.trim().slice(0, 100),
      patientName: params.patientName.trim().slice(0, 100),
      bloodGroup: params.bloodGroup,
      bagsNeeded: Math.max(1, Math.min(20, Math.floor(params.bagsNeeded))),
      bagsFulfilled: 0,
      hospital: params.hospital.trim().slice(0, 160),
      location: params.location.trim().slice(0, 200),
      district: params.district.trim().slice(0, 60),
      reason: params.reason.trim().slice(0, 500),
      urgency: params.urgency,
      status: 'pending',
      smsSentCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(contactRef, {
      ownerId: params.requesterId,
      phone: normalizedPhone,
      createdAt: serverTimestamp(),
    });

    let alertCreated = false;
    if (params.urgency === 'urgent' || params.urgency === 'critical') {
      const alertId = makeSafeDocId('sms');
      const message = formatUrgentSmsMessage({
        bloodGroup: params.bloodGroup,
        bagsNeeded: params.bagsNeeded,
        hospital: params.hospital,
        location: params.location,
        district: params.district,
        urgency: params.urgency,
        reason: params.reason,
      });

      batch.set(doc(db, 'smsAlerts', alertId), {
        requestId,
        bloodGroup: params.bloodGroup,
        hospital: params.hospital.trim().slice(0, 160),
        location: params.location.trim().slice(0, 200),
        urgency: params.urgency,
        bagsNeeded: Math.max(1, Math.min(20, Math.floor(params.bagsNeeded))),
        recipientCount: Math.max(0, Math.min(50000, params.matchingDonorCount)),
        message,
        deliveryStatus: 'queued',
        triggeredBy: params.requesterId,
        createdAt: serverTimestamp(),
      });

      batch.set(doc(db, 'broadcasts', alertId), {
        requestId,
        bloodGroup: params.bloodGroup,
        hospital: params.hospital.trim().slice(0, 160),
        district: params.district.trim().slice(0, 60),
        bagsNeeded: Math.max(1, Math.min(20, Math.floor(params.bagsNeeded))),
        urgency: params.urgency,
        message: message.slice(0, 500),
        triggeredBy: params.requesterId,
        createdAt: serverTimestamp(),
      });
      alertCreated = true;
    }

    await batch.commit();
    return { requestId, alertCreated };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function cancelOwnBloodRequest(requestId: string): Promise<void> {
  const path = `requests/${requestId}`;
  try {
    await updateDoc(doc(db, 'requests', requestId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminUpdateRequestStatus(params: {
  requestId: string;
  status: RequestStatus;
  bagsFulfilled?: number;
  bloodGroup?: BloodGroup;
  deductFromInventory?: number;
}): Promise<void> {
  const path = `requests/${params.requestId}`;
  try {
    const batch = writeBatch(db);
    const reqRef = doc(db, 'requests', params.requestId);
    const updates: Record<string, unknown> = {
      status: params.status,
      updatedAt: serverTimestamp(),
    };
    if (typeof params.bagsFulfilled === 'number') {
      updates.bagsFulfilled = Math.max(0, Math.floor(params.bagsFulfilled));
    }
    batch.update(reqRef, updates);

    if (params.bloodGroup && params.deductFromInventory && params.deductFromInventory > 0) {
      const invRef = doc(db, 'inventory', BLOOD_GROUP_DOC_ID[params.bloodGroup]);
      const invSnap = await getDoc(invRef);
      if (invSnap.exists()) {
        const curr = invSnap.data() as InventoryItem;
        const nextBags = Math.max(0, curr.bagsAvailable - params.deductFromInventory);
        batch.update(invRef, {
          bagsAvailable: nextBags,
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminRecordDonation(params: {
  donorId: string;
  donorName: string;
  bloodGroup: BloodGroup;
  bags: number;
  hospital: string;
  location: string;
  donationDate: string;
  notes: string;
  recordedBy: string;
}): Promise<string> {
  const donationId = makeSafeDocId('don');
  const path = `donations/${donationId}`;
  try {
    const bags = Math.max(1, Math.min(5, Math.floor(params.bags)));
    const batch = writeBatch(db);

    batch.set(doc(db, 'donations', donationId), {
      donorId: params.donorId.trim().slice(0, 128),
      donorName: params.donorName.trim().slice(0, 100),
      bloodGroup: params.bloodGroup,
      bags,
      hospital: params.hospital.trim().slice(0, 160),
      location: params.location.trim().slice(0, 200),
      donationDate: params.donationDate.trim().slice(0, 20),
      recordedBy: params.recordedBy,
      notes: params.notes.trim().slice(0, 300),
      createdAt: serverTimestamp(),
    });

    const invId = BLOOD_GROUP_DOC_ID[params.bloodGroup];
    const invRef = doc(db, 'inventory', invId);
    const invSnap = await getDoc(invRef);
    if (invSnap.exists()) {
      batch.update(invRef, {
        bagsAvailable: increment(bags),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(invRef, {
        bloodGroup: params.bloodGroup,
        bagsAvailable: bags,
        thresholdLow: 10,
        thresholdCritical: 4,
        updatedAt: serverTimestamp(),
      });
    }

    const donorRef = doc(db, 'donors', params.donorId);
    const donorSnap = await getDoc(donorRef);
    if (donorSnap.exists()) {
      batch.update(donorRef, {
        totalDonations: increment(bags),
        lastDonationDate: params.donationDate.trim().slice(0, 20),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return donationId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminDispatchSmsAlert(params: {
  requestId: string;
  bloodGroup: BloodGroup;
  hospital: string;
  location: string;
  district: string;
  urgency: 'urgent' | 'critical';
  bagsNeeded: number;
  recipientCount: number;
  message: string;
  triggeredBy: string;
}): Promise<string> {
  const alertId = makeSafeDocId('sms');
  const path = `smsAlerts/${alertId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'smsAlerts', alertId), {
      requestId: params.requestId,
      bloodGroup: params.bloodGroup,
      hospital: params.hospital.trim().slice(0, 160),
      location: params.location.trim().slice(0, 200),
      urgency: params.urgency,
      bagsNeeded: Math.max(1, Math.min(20, Math.floor(params.bagsNeeded))),
      recipientCount: Math.max(0, Math.min(50000, Math.floor(params.recipientCount))),
      message: params.message.trim().slice(0, 600),
      deliveryStatus: 'dispatched',
      triggeredBy: params.triggeredBy,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'broadcasts', alertId), {
      requestId: params.requestId,
      bloodGroup: params.bloodGroup,
      hospital: params.hospital.trim().slice(0, 160),
      district: params.district.trim().slice(0, 60),
      bagsNeeded: Math.max(1, Math.min(20, Math.floor(params.bagsNeeded))),
      urgency: params.urgency,
      message: params.message.trim().slice(0, 500),
      triggeredBy: params.triggeredBy,
      createdAt: serverTimestamp(),
    });

    const reqRef = doc(db, 'requests', params.requestId);
    const reqSnap = await getDoc(reqRef);
    if (reqSnap.exists()) {
      batch.update(reqRef, {
        smsSentCount: increment(Math.max(1, params.recipientCount)),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return alertId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminMarkAlertDispatched(alertId: string, recipientCount: number): Promise<void> {
  const path = `smsAlerts/${alertId}`;
  try {
    await updateDoc(doc(db, 'smsAlerts', alertId), {
      deliveryStatus: 'dispatched',
      recipientCount: Math.max(0, Math.floor(recipientCount)),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchRequestContactPhone(requestId: string): Promise<string | null> {
  const path = `requestContacts/${requestId}`;
  try {
    const snap = await getDoc(doc(db, 'requestContacts', requestId));
    return snap.exists() ? (snap.data().phone as string) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchDonorContactPhone(donorId: string): Promise<string | null> {
  const path = `donorContacts/${donorId}`;
  try {
    const snap = await getDoc(doc(db, 'donorContacts', donorId));
    return snap.exists() ? (snap.data().phone as string) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchUserDonations(uid: string): Promise<DonationRecord[]> {
  try {
    const q = query(collection(db, 'donations'), where('donorId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DonationRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'donations');
  }
}

export async function fetchAllDonationsAdmin(): Promise<DonationRecord[]> {
  try {
    const q = query(collection(db, 'donations'), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DonationRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'donations');
  }
}

export async function fetchUserSmsAlerts(uid: string): Promise<SmsAlertLog[]> {
  try {
    const q = query(collection(db, 'smsAlerts'), where('triggeredBy', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SmsAlertLog, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'smsAlerts');
  }
}

export async function fetchAllSmsAlertsAdmin(): Promise<SmsAlertLog[]> {
  try {
    const q = query(collection(db, 'smsAlerts'), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SmsAlertLog, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'smsAlerts');
  }
}

export async function fetchAllUsersAdmin(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(200)));
    return snap.docs.map((d) => ({
      ...(d.data() as UserProfile),
      uid: (d.data() as UserProfile).uid || d.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function fetchAdminsList(): Promise<AdminRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'admins'), limit(50)));
    return snap.docs.map((d) => d.data() as AdminRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admins');
  }
}

export async function grantAdminRole(params: {
  uid: string;
  email: string;
  grantedBy: string;
}): Promise<void> {
  const path = `admins/${params.uid}`;
  try {
    await setDoc(doc(db, 'admins', params.uid), {
      uid: params.uid.trim(),
      email: params.email.trim().slice(0, 150),
      grantedBy: params.grantedBy.trim().slice(0, 150),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function revokeAdminRole(uid: string): Promise<void> {
  const path = `admins/${uid}`;
  try {
    await deleteDoc(doc(db, 'admins', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedInitialDatabase(adminUid: string, adminName: string): Promise<void> {
  const path = 'inventory';
  try {
    const batch = writeBatch(db);
    const seedCounts: Record<BloodGroup, number> = {
      'A+': 28,
      'A-': 5,
      'B+': 34,
      'B-': 3,
      'AB+': 16,
      'AB-': 2,
      'O+': 42,
      'O-': 4,
    };

    for (const group of BLOOD_GROUPS) {
      const id = BLOOD_GROUP_DOC_ID[group];
      batch.set(doc(db, 'inventory', id), {
        bloodGroup: group,
        bagsAvailable: seedCounts[group],
        thresholdLow: 10,
        thresholdCritical: 4,
        updatedAt: serverTimestamp(),
      });
    }

    const req1Id = 'seed_req_o_neg';
    batch.set(doc(db, 'requests', req1Id), {
      requesterId: adminUid,
      requesterName: adminName || 'রক্তসেবা সমন্বয়ক',
      patientName: 'তানভীর আহমেদ',
      bloodGroup: 'O-',
      bagsNeeded: 2,
      bagsFulfilled: 0,
      hospital: 'ঢাকা মেডিকেল কলেজ হাসপাতাল',
      location: 'বকশিবাজার, ওয়ার্ড ১৪',
      district: 'ঢাকা',
      reason: 'জরুরি অস্ত্রোপচারের জন্য ও-নেগেটিভ রক্ত প্রয়োজন।',
      urgency: 'critical',
      status: 'pending',
      smsSentCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const br1Id = 'seed_br_o_neg';
    batch.set(doc(db, 'broadcasts', br1Id), {
      requestId: req1Id,
      bloodGroup: 'O-',
      hospital: 'ঢাকা মেডিকেল কলেজ হাসপাতাল',
      district: 'ঢাকা',
      bagsNeeded: 2,
      urgency: 'critical',
      message: '[রক্তসেবা] অতি জরুরি রক্তের প্রয়োজন: O- গ্রুপের ২ ব্যাগ রক্ত প্রয়োজন। হাসপাতাল: ঢাকা মেডিকেল কলেজ হাসপাতাল, বকশিবাজার (ঢাকা)।',
      triggeredBy: adminUid,
      createdAt: serverTimestamp(),
    });

    const req2Id = 'seed_req_ab_neg';
    batch.set(doc(db, 'requests', req2Id), {
      requesterId: adminUid,
      requesterName: adminName || 'রক্তসেবা সমন্বয়ক',
      patientName: 'সুমাইয়া খাতুন',
      bloodGroup: 'AB-',
      bagsNeeded: 1,
      bagsFulfilled: 0,
      hospital: 'চট্টগ্রাম মেডিকেল কলেজ হাসপাতাল',
      location: 'প্রবর্তক মোড়, কেবিন ব্লক',
      district: 'চট্টগ্রাম',
      reason: 'থ্যালাসেমিয়া নিয়মিত রক্ত সঞ্চালনের জন্য প্রয়োজন।',
      urgency: 'urgent',
      status: 'pending',
      smsSentCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export type { DonorProfile, UrgentBroadcast };
