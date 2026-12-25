import React, { useEffect, useMemo, useState } from 'react';
import { Bell, CheckCircle2, Lock, MessageSquare, Phone, Plus, Search, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BOOTSTRAP_ADMIN_EMAIL, parseQuotaErrorMessage } from '../lib/firebase';
import {
  adminDispatchSmsAlert,
  adminMarkAlertDispatched,
  adminRecordDonation,
  adminToggleDonorAvailability,
  adminUpdateRequestStatus,
  fetchAdminsList,
  fetchAllDonationsAdmin,
  fetchAllSmsAlertsAdmin,
  fetchAllUsersAdmin,
  fetchDonorContactPhone,
  fetchRequestContactPhone,
  fetchRequestResponses,
  grantAdminRole,
  revokeAdminRole,
  seedInitialDatabase,
  updateInventoryBagCount,
} from '../services/bloodBankService';
import {
  BLOOD_GROUPS,
  type AdminRecord,
  type BloodGroup,
  type BloodRequest,
  type DonationRecord,
  type DonorProfile,
  type InventoryItem,
  type RequestResponse,
  type SmsAlertLog,
  type UserProfile,
} from '../types/bloodBank';
import {
  filterUsersForAdmin,
  formatDateBn,
  formatTimestampBn,
  formatUrgentSmsMessage,
  getRequestStatusLabelBn,
  getStockStatus,
  getStockStatusLabelBn,
  getUrgencyLabelBn,
  toBanglaDigits,
  VALID_ID_REGEX,
} from '../utils/bloodBank';

interface AdminPageProps {
  inventory: InventoryItem[];
  requests: BloodRequest[];
  donors: DonorProfile[];
}

type AdminTab = 'inventory' | 'requests' | 'donors' | 'donations' | 'sms' | 'admins';

export function AdminPage({ inventory, requests, donors }: AdminPageProps) {
  const { user, isAdmin, isBootstrapAdmin, authReady, authLoading, signInWithGoogle } = useAuth();
  const [tab, setTab] = useState<AdminTab>('inventory');

  const [adminDonations, setAdminDonations] = useState<DonationRecord[]>([]);
  const [adminSmsLogs, setAdminSmsLogs] = useState<SmsAlertLog[]>([]);
  const [adminsList, setAdminsList] = useState<AdminRecord[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [userSearch, setUserSearch] = useState('');

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Inventory editing local state
  const [bagInputs, setBagInputs] = useState<Partial<Record<BloodGroup, number>>>({});
  const [lowInputs, setLowInputs] = useState<Partial<Record<BloodGroup, number>>>({});
  const [critInputs, setCritInputs] = useState<Partial<Record<BloodGroup, number>>>({});

  // Record donation form state
  const [donDonorId, setDonDonorId] = useState('');
  const [donDonorName, setDonDonorName] = useState('');
  const [donGroup, setDonGroup] = useState<BloodGroup>('O+');
  const [donBags, setDonBags] = useState(1);
  const [donHospital, setDonHospital] = useState('');
  const [donLocation, setDonLocation] = useState('');
  const [donDate, setDonDate] = useState(new Date().toISOString().slice(0, 10));
  const [donNotes, setDonNotes] = useState('');

  // Revealed contact phones (requests & donors)
  const [revealedReqPhones, setRevealedReqPhones] = useState<Record<string, string>>({});
  const [revealedDonorPhones, setRevealedDonorPhones] = useState<Record<string, string>>({});

  // Request donor responses
  const [openRespId, setOpenRespId] = useState<string | null>(null);
  const [respMap, setRespMap] = useState<Record<string, RequestResponse[]>>({});

  // Manual SMS broadcast form
  const [smsReqId, setSmsReqId] = useState('');
  const [smsCustomMsg, setSmsCustomMsg] = useState('');

  // Grant admin state
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');

  const inventoryMap = useMemo(() => {
    const map = new Map<BloodGroup, InventoryItem>();
    inventory.forEach((item) => map.set(item.bloodGroup, item));
    return map;
  }, [inventory]);

  const adminUidSet = useMemo(() => new Set(adminsList.map((a) => a.uid)), [adminsList]);
  const filteredUsers = useMemo(
    () => filterUsersForAdmin(allUsers, userSearch),
    [allUsers, userSearch],
  );

  const reloadAdminData = async () => {
    if (!isAdmin) return;
    try {
      const [dons, sms, admins, usersList] = await Promise.all([
        fetchAllDonationsAdmin(),
        fetchAllSmsAlertsAdmin(),
        fetchAdminsList(),
        fetchAllUsersAdmin(),
      ]);
      setAdminDonations(dons);
      setAdminSmsLogs(sms);
      setAdminsList(admins);
      setAllUsers(usersList);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (authReady && isAdmin) {
      void reloadAdminData();
    }
  }, [authReady, isAdmin]);

  if (!authReady) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20 text-center text-sm text-slate-500">
        অনুমতি যাচাই হচ্ছে...
      </div>
    );
  }

  // Strict RBAC Gate — zero admin controls or data exposed to non-administrators
  if (!user || !isAdmin) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-20">
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
          <div className="w-12 h-12 rounded-xl bg-red-50 text-red-700 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" aria-hidden="true" />
          </div>
          <h1 className="mt-5 font-display text-2xl font-bold text-slate-900">
            প্রবেশাধিকার সংরক্ষিত (শুধুমাত্র অ্যাডমিন)
          </h1>
          <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
            {user
              ? 'দুঃখিত, আপনার অ্যাকাউন্টে অ্যাডমিন অধিকার নেই। শুধুমাত্র অনুমোদিত অ্যাডমিনিস্ট্রেটরগণ এই প্যানেল ব্যবহার করতে পারবেন।'
              : 'রক্তের মজুদ, আবেদন অনুমোদন, রক্তদাতা যোগাযোগ এবং SMS অ্যালার্ট পরিচালনার জন্য শুধুমাত্র অনুমোদিত অ্যাডমিন অ্যাকাউন্ট দিয়ে লগইন করুন।'}
          </p>
          {!user && (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={authLoading}
              className="mt-6 px-6 py-3 text-sm font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer disabled:opacity-60"
            >
              {authLoading ? 'প্রবেশ হচ্ছে...' : 'অ্যাডমিন হিসেবে লগইন করুন'}
            </button>
          )}
        </div>
      </div>
    );
  }

  const runAction = async (fn: () => Promise<void>, successText: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      await fn();
      setFeedback({ type: 'success', text: successText });
      await reloadAdminData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: parseQuotaErrorMessage(err) || 'অপারেশন সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSeedDatabase = () =>
    runAction(
      () => seedInitialDatabase(user.uid, user.displayName || 'রক্তসেবা অ্যাডমিন'),
      'সকল ৮টি রক্তের গ্রুপের প্রাথমিক মজুদ ও নমুনা আবেদন ডাটাবেসে যোগ করা হয়েছে।',
    );

  const handleSaveInventory = (group: BloodGroup, val: number, low?: number, crit?: number) =>
    runAction(
      () =>
        updateInventoryBagCount({
          bloodGroup: group,
          bagsAvailable: val,
          thresholdLow: low,
          thresholdCritical: crit,
        }),
      `${group} গ্রুপের মজুদ ${toBanglaDigits(Math.max(0, Math.floor(val)))} ব্যাগে হালনাগাদ করা হয়েছে।`,
    );

  const handleRevealReqPhone = async (requestId: string) => {
    try {
      const p = await fetchRequestContactPhone(requestId);
      setRevealedReqPhones((prev) => ({ ...prev, [requestId]: p || 'পাওয়া যায়নি' }));
    } catch {
      setRevealedReqPhones((prev) => ({ ...prev, [requestId]: 'পড়া যায়নি' }));
    }
  };

  const handleRevealDonorPhone = async (donorId: string) => {
    try {
      const p = await fetchDonorContactPhone(donorId);
      setRevealedDonorPhones((prev) => ({ ...prev, [donorId]: p || 'পাওয়া যায়নি' }));
    } catch {
      setRevealedDonorPhones((prev) => ({ ...prev, [donorId]: 'পড়া যায়নি' }));
    }
  };

  const handleToggleResponses = async (reqId: string) => {
    if (openRespId === reqId) {
      setOpenRespId(null);
      return;
    }
    setOpenRespId(reqId);
    try {
      const list = await fetchRequestResponses(reqId);
      setRespMap((prev) => ({ ...prev, [reqId]: list }));
    } catch {
      setRespMap((prev) => ({ ...prev, [reqId]: [] }));
    }
  };

  const handleDispatchSmsForRequest = (req: BloodRequest, customMessage?: string) => {
    const matched = donors.filter(
      (d) => d.bloodGroup === req.bloodGroup && d.smsAlertsEnabled && d.available,
    ).length;
    const msg =
      customMessage?.trim() ||
      formatUrgentSmsMessage({
        bloodGroup: req.bloodGroup,
        bagsNeeded: req.bagsNeeded,
        hospital: req.hospital,
        location: req.location,
        district: req.district,
        urgency: req.urgency === 'normal' ? 'urgent' : req.urgency,
        reason: req.reason,
      });
    return runAction(
      async () => {
        await adminDispatchSmsAlert({
          requestId: req.id,
          bloodGroup: req.bloodGroup,
          hospital: req.hospital,
          location: req.location,
          district: req.district,
          urgency: req.urgency === 'critical' ? 'critical' : 'urgent',
          bagsNeeded: req.bagsNeeded,
          recipientCount: matched,
          message: msg,
          triggeredBy: user.uid,
        });
        setSmsCustomMsg('');
      },
      `${req.bloodGroup} গ্রুপের জরুরি SMS অ্যালার্ট সফলভাবে রেকর্ড ও সম্প্রচার করা হয়েছে।`,
    );
  };

  const handleManualSmsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetReq = requests.find((r) => r.id === smsReqId);
    if (!targetReq) {
      setFeedback({ type: 'error', text: 'SMS পাঠানোর জন্য একটি রক্তের আবেদন নির্বাচন করুন।' });
      return;
    }
    void handleDispatchSmsForRequest(targetReq, smsCustomMsg);
  };

  const handleRecordDonation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!donDonorName.trim() || !donHospital.trim() || !donLocation.trim()) {
      setFeedback({ type: 'error', text: 'রক্তদাতার নাম, হাসপাতাল এবং অবস্থান পূরণ করুন।' });
      return;
    }
    const targetDonorId = donDonorId.trim() || `manual_${Date.now()}`;
    void runAction(async () => {
      await adminRecordDonation({
        donorId: targetDonorId,
        donorName: donDonorName,
        bloodGroup: donGroup,
        bags: Number(donBags) || 1,
        hospital: donHospital,
        location: donLocation,
        donationDate: donDate,
        notes: donNotes,
        recordedBy: user.uid,
      });
      setDonDonorId('');
      setDonDonorName('');
      setDonHospital('');
      setDonLocation('');
      setDonNotes('');
      setDonBags(1);
    }, 'রক্তদান সফলভাবে নথিভুক্ত হয়েছে এবং মজুদ স্বয়ংক্রিয়ভাবে বৃদ্ধি পেয়েছে।');
  };

  const handleGrantAdmin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUid = newAdminUid.trim();
    const cleanEmail = newAdminEmail.trim();
    if (!VALID_ID_REGEX.test(cleanUid)) {
      setFeedback({ type: 'error', text: 'সঠিক Firebase User UID দিন (শুধু অক্ষর, সংখ্যা, _ বা -)।' });
      return;
    }
    if (!cleanEmail.includes('@')) {
      setFeedback({ type: 'error', text: 'সঠিক ইমেইল ঠিকানা দিন।' });
      return;
    }
    void runAction(async () => {
      await grantAdminRole({
        uid: cleanUid,
        email: cleanEmail,
        grantedBy: user.email || user.uid,
      });
      setNewAdminUid('');
      setNewAdminEmail('');
    }, 'নতুন অ্যাডমিন ভূমিকা (RBAC) সফলভাবে প্রদান করা হয়েছে।');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 mb-1">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>অনুমোদিত অ্যাডমিন প্যানেল (RBAC)</span>
          </div>
          <h1 className="font-display text-3xl font-bold text-slate-900">ব্লাড ব্যাংক কন্ট্রোল সেন্টার</h1>
        </div>
        {inventory.length === 0 && (
          <button
            type="button"
            onClick={() => void handleSeedDatabase()}
            disabled={busy}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>নমুনা তথ্য যোগ করুন</span>
          </button>
        )}
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-lg border text-sm flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
          role="status"
        >
          {feedback.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Segmented Navigation Tabs */}
      <div
        className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit"
        role="tablist"
        aria-label="অ্যাডমিন বিভাগসমূহ"
      >
        {(
          [
            { id: 'inventory', label: 'মজুদ পরিচালনা' },
            { id: 'requests', label: `রক্তের আবেদন (${toBanglaDigits(requests.length)})` },
            { id: 'donors', label: `রক্তদাতা (${toBanglaDigits(donors.length)})` },
            { id: 'donations', label: 'রক্তদান নথিভুক্ত' },
            { id: 'sms', label: `SMS অ্যালার্ট (${toBanglaDigits(adminSmsLogs.length)})` },
            { id: 'admins', label: 'অ্যাডমিন সদস্য' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === item.id
                ? 'bg-white text-slate-900 shadow-sm font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Inventory Control */}
      {tab === 'inventory' && (
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {BLOOD_GROUPS.map((group) => {
            const curr = inventoryMap.get(group);
            const liveBags = curr?.bagsAvailable ?? 0;
            const inputBags = bagInputs[group] ?? liveBags;
            const inputLow = lowInputs[group] ?? curr?.thresholdLow ?? 10;
            const inputCrit = critInputs[group] ?? curr?.thresholdCritical ?? 4;
            const status = getStockStatus(liveBags, inputLow, inputCrit);

            return (
              <div key={group} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
                <div className="flex items-baseline justify-between">
                  <span className="font-mono text-2xl font-bold text-slate-900">{group}</span>
                  <span
                    className={`text-xs font-semibold ${
                      status === 'critical'
                        ? 'text-red-700'
                        : status === 'low'
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {getStockStatusLabelBn(status)}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={`${group} এক ব্যাগ কমান`}
                    disabled={busy || liveBags <= 0}
                    onClick={() => void handleSaveInventory(group, liveBags - 1, inputLow, inputCrit)}
                    className="w-10 h-10 rounded-lg border border-slate-300 text-lg font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                  >
                    -
                  </button>
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    aria-label={`${group} ব্যাগ সংখ্যা`}
                    value={inputBags}
                    onChange={(e) =>
                      setBagInputs((prev) => ({ ...prev, [group]: Number(e.target.value) }))
                    }
                    className="flex-1 h-10 px-2 text-center font-mono font-bold border border-slate-300 rounded-lg tabular-nums"
                  />
                  <button
                    type="button"
                    aria-label={`${group} এক ব্যাগ বাড়ান`}
                    disabled={busy}
                    onClick={() => void handleSaveInventory(group, liveBags + 1, inputLow, inputCrit)}
                    className="w-10 h-10 rounded-lg border border-slate-300 text-lg font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                  >
                    +
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600">
                  <label>
                    <span className="block mb-0.5">কম সীমা</span>
                    <input
                      type="number"
                      min={0}
                      max={1000}
                      value={inputLow}
                      onChange={(e) => setLowInputs((p) => ({ ...p, [group]: Number(e.target.value) }))}
                      className="w-full px-2 py-1 border border-slate-200 rounded tabular-nums text-xs"
                    />
                  </label>
                  <label>
                    <span className="block mb-0.5">সংকট সীমা</span>
                    <input
                      type="number"
                      min={0}
                      max={500}
                      value={inputCrit}
                      onChange={(e) => setCritInputs((p) => ({ ...p, [group]: Number(e.target.value) }))}
                      className="w-full px-2 py-1 border border-slate-200 rounded tabular-nums text-xs"
                    />
                  </label>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSaveInventory(group, inputBags, inputLow, inputCrit)}
                  className="w-full py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  সংরক্ষণ করুন
                </button>
              </div>
            );
          })}
        </section>
      )}

      {/* Tab 2: Requests Management */}
      {tab === 'requests' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {requests.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">কোনো রক্তের আবেদন নেই।</div>
          ) : (
            <ul className="divide-y divide-slate-200">
              {requests.map((req) => (
                <li key={req.id} className="p-6 space-y-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="flex flex-wrap items-baseline gap-2.5">
                      <span className="font-mono text-xl font-bold text-red-700">{req.bloodGroup}</span>
                      <span className="font-display font-bold text-slate-900">{req.patientName}</span>
                      <span className="text-xs text-slate-500">
                        {req.hospital}, {req.location} ({req.district})
                      </span>
                    </div>
                    <div className="text-xs font-semibold space-x-2">
                      <span className="text-red-700">{getUrgencyLabelBn(req.urgency)}</span>
                      <span className="text-slate-300">·</span>
                      <span className="text-slate-800">{getRequestStatusLabelBn(req.status)}</span>
                    </div>
                  </div>
                  <p className="text-sm text-slate-700">
                    প্রয়োজন: <strong className="tabular-nums">{toBanglaDigits(req.bagsNeeded)} ব্যাগ</strong> — {req.reason}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    {req.status === 'pending' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runAction(
                            () => adminUpdateRequestStatus({ requestId: req.id, status: 'approved' }),
                            'আবেদন অনুমোদিত হয়েছে।',
                          )
                        }
                        className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                      >
                        অনুমোদন করুন
                      </button>
                    )}
                    {(req.status === 'pending' || req.status === 'approved') && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runAction(
                            () =>
                              adminUpdateRequestStatus({
                                requestId: req.id,
                                status: 'fulfilled',
                                bagsFulfilled: req.bagsNeeded,
                                bloodGroup: req.bloodGroup,
                                deductFromInventory: req.bagsNeeded,
                              }),
                            'আবেদন সম্পন্ন করা হয়েছে ও মজুদ সমন্বয় করা হয়েছে।',
                          )
                        }
                        className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                      >
                        সম্পন্ন (মজুদ থেকে বাদ)
                      </button>
                    )}
                    {(req.status === 'pending' || req.status === 'approved') && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDispatchSmsForRequest(req)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-red-700 border border-red-300 hover:bg-red-50 rounded-lg cursor-pointer"
                      >
                        <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>জরুরি SMS পাঠান</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleToggleResponses(req.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-red-700 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{openRespId === req.id ? 'বার্তা লুকান' : 'রক্তদাতার বার্তা'}</span>
                    </button>
                    {req.status !== 'cancelled' && req.status !== 'fulfilled' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runAction(
                            () => adminUpdateRequestStatus({ requestId: req.id, status: 'cancelled' }),
                            'আবেদন বাতিল করা হয়েছে।',
                          )
                        }
                        className="px-2 py-1.5 text-xs font-medium text-slate-600 hover:text-red-700 underline cursor-pointer"
                      >
                        বাতিল
                      </button>
                    )}

                    {revealedReqPhones[req.id] && revealedReqPhones[req.id].startsWith('01') ? (
                      <a
                        href={`tel:${revealedReqPhones[req.id]}`}
                        className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-emerald-700 ml-auto hover:underline"
                      >
                        <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{revealedReqPhones[req.id]}</span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleRevealReqPhone(req.id)}
                        className="text-xs font-mono text-slate-600 hover:text-slate-900 underline ml-auto cursor-pointer"
                      >
                        {revealedReqPhones[req.id] ? `ফোন: ${revealedReqPhones[req.id]}` : 'যোগাযোগ নম্বর দেখুন'}
                      </button>
                    )}
                  </div>

                  {openRespId === req.id && (
                    <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2 text-xs">
                      {(respMap[req.id] || []).length === 0 ? (
                        <p className="text-slate-500">এখনো কোনো রক্তদাতা বার্তা পাঠাননি।</p>
                      ) : (
                        <ul className="divide-y divide-slate-200">
                          {(respMap[req.id] || []).map((r) => (
                            <li key={r.id} className="py-2 first:pt-0 last:pb-0 space-y-0.5">
                              <div className="font-semibold text-slate-900">
                                {r.donorName} ({r.donorBloodGroup} · {toBanglaDigits(r.donorAge)} বছর) — {toBanglaDigits(r.bagsOffered)} ব্যাগ
                              </div>
                              <p className="text-slate-700">{r.message}</p>
                              {r.donorPhone && (
                                <a href={`tel:${r.donorPhone}`} className="font-mono text-emerald-700 font-semibold hover:underline">
                                  {r.donorPhone}
                                </a>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Tab 3: Donors Management (Admin Only PII Access) */}
      {tab === 'donors' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="font-display text-lg font-bold text-slate-900">নিবন্ধিত রক্তদাতা পরিচালনা</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              অ্যাডমিন হিসেবে আপনি রক্তদাতাদের বয়স, উপলব্ধতা ও গোপনীয় ফোন নম্বর দেখতে ও নিয়ন্ত্রণ করতে পারবেন।
            </p>
          </div>
          {donors.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">এখনো কোনো রক্তদাতা নিবন্ধিত হননি।</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 text-left text-xs font-semibold text-slate-500 border-b border-slate-200">
                    <th className="px-6 py-3">নাম</th>
                    <th className="px-4 py-3">বয়স</th>
                    <th className="px-4 py-3">গ্রুপ</th>
                    <th className="px-4 py-3">অবস্থান</th>
                    <th className="px-4 py-3 text-right">মোট দান</th>
                    <th className="px-4 py-3">ফোন নম্বর</th>
                    <th className="px-6 py-3 text-right">অবস্থা</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {donors.map((d) => (
                    <tr key={d.uid}>
                      <td className="px-6 py-3.5 font-medium text-slate-900">{d.name}</td>
                      <td className="px-4 py-3.5 tabular-nums text-slate-700">
                        {d.age ? `${toBanglaDigits(d.age)} বছর` : '—'}
                      </td>
                      <td className="px-4 py-3.5 font-mono font-bold text-red-700">{d.bloodGroup}</td>
                      <td className="px-4 py-3.5 text-slate-600">
                        {d.area}, {d.district}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums">{toBanglaDigits(d.totalDonations)}</td>
                      <td className="px-4 py-3.5 font-mono text-xs">
                        {revealedDonorPhones[d.uid] && revealedDonorPhones[d.uid].startsWith('01') ? (
                          <a href={`tel:${revealedDonorPhones[d.uid]}`} className="text-emerald-700 font-semibold hover:underline">
                            {revealedDonorPhones[d.uid]}
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleRevealDonorPhone(d.uid)}
                            className="text-slate-600 hover:text-slate-900 underline cursor-pointer"
                          >
                            {revealedDonorPhones[d.uid] || 'ফোন দেখুন'}
                          </button>
                        )}
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runAction(
                              () => adminToggleDonorAvailability(d.uid, !d.available),
                              `${d.name}-এর উপলব্ধতা হালনাগাদ করা হয়েছে।`,
                            )
                          }
                          className={`text-xs font-semibold underline cursor-pointer ${
                            d.available ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          {d.available ? 'উপলব্ধ' : 'অনুপলব্ধ'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Tab 4: Record Official Donation */}
      {tab === 'donations' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form onSubmit={handleRecordDonation} className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900">নতুন রক্তদান নথিভুক্ত করুন</h2>
            <p className="text-xs text-slate-500">
              নথিভুক্ত করার সাথে সাথে রক্তের মজুদ এবং রক্তদাতার ডোনেশন হিস্ট্রি স্বয়ংক্রিয়ভাবে হালনাগাদ হবে।
            </p>

            {donors.length > 0 && (
              <div>
                <label htmlFor="don-select" className="block text-xs font-medium text-slate-700 mb-1">
                  নিবন্ধিত রক্তদাতা নির্বাচন (ঐচ্ছিক)
                </label>
                <select
                  id="don-select"
                  value={donDonorId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setDonDonorId(id);
                    const found = donors.find((d) => d.uid === id);
                    if (found) {
                      setDonDonorName(found.name);
                      setDonGroup(found.bloodGroup);
                      setDonLocation(`${found.area}, ${found.district}`);
                    }
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">সরাসরি নাম লিখুন</option>
                  {donors.map((d) => (
                    <option key={d.uid} value={d.uid}>
                      {d.name} ({d.bloodGroup}{d.age ? ` · ${toBanglaDigits(d.age)} বছর` : ''} · {d.district})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label htmlFor="don-name" className="block text-xs font-medium text-slate-700 mb-1">
                রক্তদাতার নাম *
              </label>
              <input
                id="don-name"
                type="text"
                value={donDonorName}
                onChange={(e) => setDonDonorName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="don-group" className="block text-xs font-medium text-slate-700 mb-1">
                  গ্রুপ *
                </label>
                <select
                  id="don-group"
                  value={donGroup}
                  onChange={(e) => setDonGroup(e.target.value as BloodGroup)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {BLOOD_GROUPS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="don-bags" className="block text-xs font-medium text-slate-700 mb-1">
                  ব্যাগ সংখ্যা *
                </label>
                <input
                  id="don-bags"
                  type="number"
                  min={1}
                  max={5}
                  value={donBags}
                  onChange={(e) => setDonBags(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
            </div>

            <div>
              <label htmlFor="don-hospital" className="block text-xs font-medium text-slate-700 mb-1">
                হাসপাতাল / কেন্দ্র *
              </label>
              <input
                id="don-hospital"
                type="text"
                value={donHospital}
                onChange={(e) => setDonHospital(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="don-loc" className="block text-xs font-medium text-slate-700 mb-1">
                  অবস্থান *
                </label>
                <input
                  id="don-loc"
                  type="text"
                  value={donLocation}
                  onChange={(e) => setDonLocation(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="don-date" className="block text-xs font-medium text-slate-700 mb-1">
                  তারিখ *
                </label>
                <input
                  id="don-date"
                  type="date"
                  value={donDate}
                  onChange={(e) => setDonDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label htmlFor="don-notes" className="block text-xs font-medium text-slate-700 mb-1">
                মন্তব্য (ঐচ্ছিক)
              </label>
              <input
                id="don-notes"
                type="text"
                value={donNotes}
                onChange={(e) => setDonNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 text-sm font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer disabled:opacity-60"
            >
              {busy ? 'সংরক্ষণ হচ্ছে...' : 'রক্তদান সংরক্ষণ করুন'}
            </button>
          </form>

          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="font-display text-lg font-bold text-slate-900">সকল যাচাইকৃত রক্তদান</h2>
            </div>
            {adminDonations.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">এখনো কোনো রক্তদান নথিভুক্ত হয়নি।</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-left text-xs font-semibold text-slate-500 border-b border-slate-200">
                      <th className="px-6 py-3">তারিখ</th>
                      <th className="px-4 py-3">রক্তদাতা</th>
                      <th className="px-4 py-3">গ্রুপ</th>
                      <th className="px-4 py-3">হাসপাতাল</th>
                      <th className="px-6 py-3 text-right">ব্যাগ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {adminDonations.map((d) => (
                      <tr key={d.id}>
                        <td className="px-6 py-3 tabular-nums text-slate-600">{formatDateBn(d.donationDate)}</td>
                        <td className="px-4 py-3 font-medium text-slate-900">{d.donorName}</td>
                        <td className="px-4 py-3 font-mono font-bold text-red-700">{d.bloodGroup}</td>
                        <td className="px-4 py-3 text-slate-700">{d.hospital}</td>
                        <td className="px-6 py-3 text-right tabular-nums font-semibold">{toBanglaDigits(d.bags)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Tab 5: SMS Alerts Queue & Manual Dispatch */}
      {tab === 'sms' && (
        <div className="space-y-6">
          <form onSubmit={handleManualSmsSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900">নতুন জরুরি SMS অ্যালার্ট সম্প্রচার</h2>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-4">
                <label htmlFor="sms-req" className="block text-xs font-medium text-slate-700 mb-1">
                  রক্তের আবেদন নির্বাচন করুন *
                </label>
                <select
                  id="sms-req"
                  value={smsReqId}
                  onChange={(e) => setSmsReqId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">নির্বাচন করুন</option>
                  {requests
                    .filter((r) => r.status === 'pending' || r.status === 'approved')
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.bloodGroup} · {r.patientName} ({r.district})
                      </option>
                    ))}
                </select>
              </div>
              <div className="md:col-span-6">
                <label htmlFor="sms-msg" className="block text-xs font-medium text-slate-700 mb-1">
                  কাস্টম বার্তা (ঐচ্ছিক, ফাঁকা রাখলে স্বয়ংক্রিয় বাংলা বার্তা তৈরি হবে)
                </label>
                <input
                  id="sms-msg"
                  type="text"
                  value={smsCustomMsg}
                  onChange={(e) => setSmsCustomMsg(e.target.value)}
                  placeholder="জরুরি বার্তা লিখুন..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="md:col-span-2 flex items-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2 text-sm font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer disabled:opacity-60"
                >
                  অ্যালার্ট পাঠান
                </button>
              </div>
            </div>
          </form>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-200">
              <h2 className="font-display text-lg font-bold text-slate-900">জরুরি SMS অ্যালার্ট লগ ও কিউ</h2>
              <p className="mt-1 text-xs text-slate-500">
                সকল জরুরি রক্তের আবেদনের বার্তা এখানে সংরক্ষিত থাকে। বাস্তব মোবাইল ক্যারিয়ার SMS পাঠানোর জন্য বাহ্যিক SMS গেটওয়ে API (যেমন SSLWireless / Twilio) সংযুক্ত করা যাবে।
              </p>
            </div>
            {adminSmsLogs.length === 0 ? (
              <div className="p-12 text-center text-sm text-slate-500">কোনো SMS অ্যালার্ট লগ পাওয়া যায়নি।</div>
            ) : (
              <ul className="divide-y divide-slate-200">
                {adminSmsLogs.map((log) => (
                  <li key={log.id} className="p-6 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="space-y-1.5 max-w-3xl">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono font-bold text-sm text-red-700">{log.bloodGroup}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-red-700">{getUrgencyLabelBn(log.urgency)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">প্রাপক: {toBanglaDigits(log.recipientCount)} জন</span>
                        <span aria-hidden="true">·</span>
                        <span className={log.deliveryStatus === 'dispatched' ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                          {log.deliveryStatus === 'dispatched' ? 'প্রেরিত (সম্প্রচারিত)' : 'কিউতে অপেক্ষমাণ'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatTimestampBn(log.createdAt)}</span>
                      </div>
                      <p className="text-sm text-slate-800 leading-relaxed">{log.message}</p>
                    </div>
                    {log.deliveryStatus === 'queued' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runAction(
                            () => adminMarkAlertDispatched(log.id, log.recipientCount),
                            'অ্যালার্টটি প্রেরিত হিসেবে চিহ্নিত করা হয়েছে।',
                          )
                        }
                        className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg shrink-0 cursor-pointer"
                      >
                        প্রেরিত চিহ্নিত করুন
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* Tab 6: Admin Role Management */}
      {tab === 'admins' && (
        <div className="space-y-8">
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  সদস্য তালিকা থেকে অ্যাডমিন নির্বাচন করুন ({toBanglaDigits(allUsers.length)})
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  যে ব্যক্তিকে অ্যাডমিন করতে চান তাকে একবার এই ওয়েবসাইটে Google দিয়ে লগইন করতে বলুন — তারপর এখানে নাম বা ইমেইল খুঁজে এক ক্লিকেই অ্যাডমিন বানান।
                </p>
              </div>
              <div className="relative w-full sm:w-72 shrink-0">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                <input
                  type="search"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="নাম বা ইমেইল দিয়ে খুঁজুন..."
                  aria-label="সদস্য খুঁজুন"
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-700/20 focus:border-red-700"
                />
              </div>
            </div>

            {filteredUsers.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                {allUsers.length === 0
                  ? 'এখনো কোনো সদস্য লগইন করেননি।'
                  : 'আপনার খোঁজার সাথে মিলে এমন কোনো সদস্য পাওয়া যায়নি।'}
              </div>
            ) : (
              <ul className="divide-y divide-slate-200">
                {filteredUsers.map((u) => {
                  const isRowBootstrap = u.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;
                  const isRowAdmin = isRowBootstrap || adminUidSet.has(u.uid);
                  return (
                    <li key={u.uid} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900 truncate">{u.displayName}</span>
                          {u.bloodGroup && (
                            <span className="text-xs font-mono font-bold text-red-700">{u.bloodGroup}</span>
                          )}
                          {u.district && <span className="text-xs text-slate-500">{u.district}</span>}
                          {u.isDonor && <span className="text-xs text-slate-500">· রক্তদাতা</span>}
                        </div>
                        <div className="text-xs text-slate-600 font-mono truncate">{u.email}</div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        {isRowBootstrap ? (
                          <span className="text-xs font-semibold text-emerald-700">প্রধান অ্যাডমিন</span>
                        ) : isRowAdmin ? (
                          <>
                            <span className="text-xs font-semibold text-emerald-700">অ্যাডমিন</span>
                            {isBootstrapAdmin && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void runAction(
                                    () => revokeAdminRole(u.uid),
                                    `${u.displayName}-এর অ্যাডমিন অধিকার প্রত্যাহার করা হয়েছে।`,
                                  )
                                }
                                className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:text-red-800 underline cursor-pointer disabled:opacity-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>অপসারণ</span>
                              </button>
                            )}
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void runAction(
                                () =>
                                  grantAdminRole({
                                    uid: u.uid,
                                    email: u.email,
                                    grantedBy: user.email || user.uid,
                                  }),
                                `${u.displayName} (${u.email})-কে সফলভাবে অ্যাডমিন করা হয়েছে।`,
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer disabled:opacity-60"
                          >
                            <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>অ্যাডমিন বানান</span>
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="font-display text-lg font-bold text-slate-900">বর্তমান অ্যাডমিন সদস্যগণ</h2>
              </div>
              <ul className="divide-y divide-slate-200">
                <li className="px-6 py-4 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">প্রধান অ্যাডমিন (বুটস্ট্র্যাপ)</div>
                    <div className="text-xs text-slate-500 font-mono">{BOOTSTRAP_ADMIN_EMAIL}</div>
                  </div>
                  <span className="text-xs font-semibold text-emerald-700">সক্রিয়</span>
                </li>
                {adminsList.map((adm) => (
                  <li key={adm.uid} className="px-6 py-4 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">{adm.email}</div>
                      <div className="text-xs text-slate-500 font-mono truncate">{adm.uid}</div>
                    </div>
                    {isBootstrapAdmin && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runAction(
                            () => revokeAdminRole(adm.uid),
                            'অ্যাডমিন অধিকার প্রত্যাহার করা হয়েছে।',
                          )
                        }
                        aria-label={`${adm.email} অপসারণ করুন`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:text-red-800 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                        <span>অপসারণ</span>
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>

            <form onSubmit={handleGrantAdmin} className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">ম্যানুয়ালভাবে UID দিয়ে যুক্ত করুন</h2>
                <p className="mt-1 text-xs text-slate-500">ঐচ্ছিক — উপরের তালিকা থেকে সরাসরি অ্যাডমিন বানানো যাবে।</p>
              </div>
              <div>
                <label htmlFor="adm-uid" className="block text-xs font-medium text-slate-700 mb-1">
                  ব্যবহারকারীর UID *
                </label>
                <input
                  id="adm-uid"
                  type="text"
                  value={newAdminUid}
                  onChange={(e) => setNewAdminUid(e.target.value)}
                  placeholder="Firebase User UID"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="adm-email" className="block text-xs font-medium text-slate-700 mb-1">
                  ইমেইল *
                </label>
                <input
                  id="adm-email"
                  type="email"
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  placeholder="admin@example.com"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer disabled:opacity-60"
              >
                অ্যাডমিন অধিকার দিন
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
