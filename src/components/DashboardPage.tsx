import React, { useEffect, useMemo, useState } from 'react';
import { Bell, CheckCircle2, Lock, MessageSquare, Phone } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { parseQuotaErrorMessage } from '../lib/firebase';
import {
  cancelOwnBloodRequest,
  fetchRequestResponses,
  fetchUserDonations,
  fetchUserSmsAlerts,
  updateUserPreferences,
} from '../services/bloodBankService';
import {
  BANGLADESH_DISTRICTS,
  BLOOD_GROUPS,
  type AppPage,
  type BloodGroup,
  type BloodRequest,
  type DonationRecord,
  type DonorProfile,
  type RequestResponse,
  type SmsAlertLog,
  type UrgentBroadcast,
} from '../types/bloodBank';
import {
  calculateDonationEligibility,
  formatDateBn,
  formatTimestampBn,
  getRequestStatusLabelBn,
  getUrgencyLabelBn,
  toBanglaDigits,
} from '../utils/bloodBank';

interface DashboardPageProps {
  requests: BloodRequest[];
  donors: DonorProfile[];
  broadcasts: UrgentBroadcast[];
  onNavigate: (page: AppPage) => void;
}

export function DashboardPage({
  requests,
  donors,
  broadcasts,
  onNavigate,
}: DashboardPageProps) {
  const { user, profile, authReady, authLoading, signInWithGoogle, refreshProfile } = useAuth();

  const [donations, setDonations] = useState<DonationRecord[]>([]);
  const [smsLogs, setSmsLogs] = useState<SmsAlertLog[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [openRespReqId, setOpenRespReqId] = useState<string | null>(null);
  const [respMap, setRespMap] = useState<Record<string, RequestResponse[]>>({});
  const [respLoadingId, setRespLoadingId] = useState<string | null>(null);

  const [smsOptIn, setSmsOptIn] = useState(true);
  const [prefDistrict, setPrefDistrict] = useState('ঢাকা');
  const [prefBloodGroup, setPrefBloodGroup] = useState<BloodGroup | ''>('');
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsSaved, setPrefsSaved] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setSmsOptIn(profile.smsOptIn);
      setPrefDistrict(profile.district || 'ঢাকা');
      setPrefBloodGroup(profile.bloodGroup || '');
    }
  }, [profile]);

  useEffect(() => {
    let active = true;
    if (!authReady || !user) return;
    setLoadingHistory(true);
    Promise.all([fetchUserDonations(user.uid), fetchUserSmsAlerts(user.uid)])
      .then(([dons, logs]) => {
        if (!active) return;
        setDonations(dons);
        setSmsLogs(logs);
      })
      .catch((err) => {
        console.error(err);
      })
      .finally(() => {
        if (active) setLoadingHistory(false);
      });
    return () => {
      active = false;
    };
  }, [authReady, user]);

  const myDonor = useMemo(
    () => (user ? donors.find((d) => d.uid === user.uid) ?? null : null),
    [donors, user],
  );

  const myRequests = useMemo(
    () => (user ? requests.filter((r) => r.requesterId === user.uid) : []),
    [requests, user],
  );

  const matchingBroadcasts = useMemo(() => {
    const grp = myDonor?.bloodGroup || profile?.bloodGroup;
    if (!grp) return broadcasts.slice(0, 5);
    return broadcasts.filter((b) => b.bloodGroup === grp).slice(0, 5);
  }, [broadcasts, myDonor, profile]);

  const eligibility = useMemo(
    () => calculateDonationEligibility(myDonor?.lastDonationDate || profile?.lastDonationDate || ''),
    [myDonor, profile],
  );

  const totalBagsDonated = donations.reduce((sum, d) => sum + d.bags, 0);

  if (!authReady) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center text-sm text-slate-500">
        তথ্য যাচাই হচ্ছে...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-20">
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
          <div className="w-12 h-12 rounded-xl bg-red-50 text-red-700 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" aria-hidden="true" />
          </div>
          <h1 className="mt-5 font-display text-2xl font-bold text-slate-900">
            ব্যক্তিগত ড্যাশবোর্ডে প্রবেশ করুন
          </h1>
          <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
            আপনার ডোনেশন হিস্ট্রি, নিজের রক্তের আবেদনসমূহ এবং SMS অ্যালার্ট সেটিংস দেখতে নিরাপদে লগইন করুন।
          </p>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            disabled={authLoading}
            className="mt-6 px-6 py-3 text-sm font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
          >
            {authLoading ? 'প্রবেশ হচ্ছে...' : 'Google দিয়ে লগইন করুন'}
          </button>
        </div>
      </div>
    );
  }

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPrefs(true);
    setPrefsSaved(false);
    setActionError(null);
    try {
      await updateUserPreferences({
        uid: user.uid,
        displayName: profile?.displayName || user.displayName || 'সদস্য',
        phone: profile?.phone || '',
        bloodGroup: prefBloodGroup,
        district: prefDistrict,
        lastDonationDate: profile?.lastDonationDate || myDonor?.lastDonationDate || '',
        smsOptIn,
      });
      await refreshProfile();
      setPrefsSaved(true);
    } catch (err) {
      setActionError(parseQuotaErrorMessage(err) || 'পছন্দ সংরক্ষণ করা যায়নি।');
    } finally {
      setSavingPrefs(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900">
            স্বাগতম, {profile?.displayName || user.displayName || 'সদস্য'}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            আপনার রক্তদানের ইতিহাস, আবেদনগুলোর বর্তমান অবস্থা ও জরুরি SMS অ্যালার্ট ট্র্যাকার।
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate(myDonor ? 'donate' : 'request')}
          className="px-5 py-2.5 text-sm font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {myDonor ? 'রক্তদাতা তথ্য হালনাগাদ' : 'নতুন রক্তের আবেদন'}
        </button>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-6">
          <div className="text-xs font-medium text-slate-500">মোট যাচাইকৃত রক্তদান</div>
          <div className="mt-2 font-display text-3xl font-bold text-slate-900 tabular-nums">
            {toBanglaDigits(Math.max(totalBagsDonated, myDonor?.totalDonations ?? 0))}
            <span className="ml-1.5 text-sm font-normal text-slate-500">ব্যাগ</span>
          </div>
        </div>
        <div className="p-6">
          <div className="text-xs font-medium text-slate-500">আমার মোট আবেদন</div>
          <div className="mt-2 font-display text-3xl font-bold text-slate-900 tabular-nums">
            {toBanglaDigits(myRequests.length)}
            <span className="ml-1.5 text-sm font-normal text-slate-500">টি</span>
          </div>
        </div>
        <div className="p-6">
          <div className="text-xs font-medium text-slate-500">SMS অ্যালার্ট লগ</div>
          <div className="mt-2 font-display text-3xl font-bold text-slate-900 tabular-nums">
            {toBanglaDigits(smsLogs.length)}
            <span className="ml-1.5 text-sm font-normal text-slate-500">টি</span>
          </div>
        </div>
        <div className="p-6">
          <div className="text-xs font-medium text-slate-500">রক্তদানের যোগ্যতা</div>
          <div
            className={`mt-2 font-display text-xl font-bold ${
              eligibility.eligible ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {eligibility.eligible ? 'প্রস্তুত' : `${toBanglaDigits(eligibility.daysRemaining)} দিন বাকি`}
          </div>
        </div>
      </div>

      {actionError && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-900 text-sm" role="alert">
          {actionError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-8">
          {/* Donation History */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="font-display text-lg font-bold text-slate-900">ডোনেশন হিস্ট্রি</h2>
            </div>
            {loadingHistory ? (
              <div className="px-6 py-10 text-center text-sm text-slate-500">লোড হচ্ছে...</div>
            ) : donations.length === 0 ? (
              <div className="px-6 py-10 text-center text-sm text-slate-600">
                আপনার কোনো যাচাইকৃত রক্তদানের রেকর্ড এখনো যোগ হয়নি। রক্তদানের পর অ্যাডমিন আপনার ডোনেশন হিস্ট্রি আপডেট করবেন।
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-left text-xs font-semibold text-slate-500 border-b border-slate-200">
                      <th className="px-6 py-3">তারিখ</th>
                      <th className="px-4 py-3">হাসপাতাল</th>
                      <th className="px-4 py-3">গ্রুপ</th>
                      <th className="px-6 py-3 text-right">পরিমাণ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {donations.map((don) => (
                      <tr key={don.id}>
                        <td className="px-6 py-3.5 tabular-nums text-slate-700">
                          {formatDateBn(don.donationDate)}
                        </td>
                        <td className="px-4 py-3.5 text-slate-900">
                          {don.hospital}
                          <div className="text-xs text-slate-500">{don.location}</div>
                        </td>
                        <td className="px-4 py-3.5 font-mono font-bold text-red-700">{don.bloodGroup}</td>
                        <td className="px-6 py-3.5 text-right tabular-nums font-semibold text-slate-900">
                          {toBanglaDigits(don.bags)} ব্যাগ
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* My Blood Requests */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <h2 className="font-display text-lg font-bold text-slate-900">আমার রক্তের আবেদনসমূহ</h2>
              <button
                type="button"
                onClick={() => onNavigate('request')}
                className="text-xs font-semibold text-red-700 hover:text-red-800 cursor-pointer"
              >
                নতুন আবেদন
              </button>
            </div>
            {myRequests.length === 0 ? (
              <div className="px-6 py-10 text-center text-sm text-slate-600">
                আপনি এখনো কোনো রক্তের আবেদন করেননি।
              </div>
            ) : (
              <ul className="divide-y divide-slate-200">
                {myRequests.map((req) => (
                  <li key={req.id} className="px-6 py-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono font-bold text-sm text-red-700">{req.bloodGroup}</span>
                          <span aria-hidden="true">·</span>
                          <span>{toBanglaDigits(req.bagsNeeded)} ব্যাগ</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-slate-800">{getRequestStatusLabelBn(req.status)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatTimestampBn(req.createdAt)}</span>
                        </div>
                        <p className="mt-1 text-sm font-medium text-slate-900">{req.hospital}, {req.district}</p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            if (openRespReqId === req.id) {
                              setOpenRespReqId(null);
                              return;
                            }
                            setOpenRespReqId(req.id);
                            setRespLoadingId(req.id);
                            try {
                              const list = await fetchRequestResponses(req.id);
                              setRespMap((prev) => ({ ...prev, [req.id]: list }));
                            } catch {
                              setRespMap((prev) => ({ ...prev, [req.id]: [] }));
                            } finally {
                              setRespLoadingId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:text-red-800 cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{openRespReqId === req.id ? 'বার্তা লুকান' : 'রক্তদাতার বার্তা'}</span>
                        </button>
                        {(req.status === 'pending' || req.status === 'approved') && (
                          <button
                            type="button"
                            onClick={() => void cancelOwnBloodRequest(req.id)}
                            className="text-xs font-semibold text-slate-600 hover:text-red-700 underline underline-offset-4 cursor-pointer"
                          >
                            বাতিল করুন
                          </button>
                        )}
                      </div>
                    </div>

                    {openRespReqId === req.id && (
                      <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                        {respLoadingId === req.id ? (
                          <p className="text-xs text-slate-500">লোড হচ্ছে...</p>
                        ) : (respMap[req.id] || []).length === 0 ? (
                          <p className="text-xs text-slate-500">এই আবেদনে এখনো কোনো রক্তদাতা বার্তা পাঠাননি।</p>
                        ) : (
                          <ul className="divide-y divide-slate-200">
                            {(respMap[req.id] || []).map((r) => (
                              <li key={r.id} className="py-2 first:pt-0 last:pb-0 text-xs space-y-1">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-semibold text-slate-900">
                                    {r.donorName} ({r.donorBloodGroup} · {toBanglaDigits(r.donorAge)} বছর · {r.donorDistrict})
                                  </span>
                                  <span className="text-slate-500 tabular-nums">{toBanglaDigits(r.bagsOffered)} ব্যাগ</span>
                                </div>
                                <p className="text-slate-700">{r.message}</p>
                                {r.donorPhone && (
                                  <a
                                    href={`tel:${r.donorPhone}`}
                                    className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-700 hover:underline"
                                  >
                                    <Phone className="w-3 h-3" aria-hidden="true" />
                                    <span>{r.donorPhone}</span>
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
        </div>

        {/* Right Sidebar: Preferences & Matching Alerts */}
        <aside className="lg:col-span-4 space-y-6">
          <form onSubmit={handleSavePrefs} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900">SMS অ্যালার্ট সেটিংস</h2>

            {prefsSaved && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>সেটিংস সংরক্ষিত হয়েছে।</span>
              </div>
            )}

            <div>
              <label htmlFor="pref-group" className="block text-xs font-medium text-slate-700 mb-1">
                আমার রক্তের গ্রুপ
              </label>
              <select
                id="pref-group"
                value={prefBloodGroup}
                onChange={(e) => setPrefBloodGroup(e.target.value as BloodGroup | '')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">নির্বাচন করুন</option>
                {BLOOD_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="pref-dist" className="block text-xs font-medium text-slate-700 mb-1">
                জেলা
              </label>
              <select
                id="pref-dist"
                value={prefDistrict}
                onChange={(e) => setPrefDistrict(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {BANGLADESH_DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-start gap-2.5 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={smsOptIn}
                onChange={(e) => setSmsOptIn(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-red-700"
              />
              <span className="text-xs text-slate-700 leading-relaxed">
                জরুরি রক্তের প্রয়োজনে আমাকে SMS অ্যালার্ট ও ড্যাশবোর্ড বিজ্ঞপ্তি পাঠান।
              </span>
            </label>

            <button
              type="submit"
              disabled={savingPrefs}
              className="w-full py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {savingPrefs ? 'সংরক্ষণ হচ্ছে...' : 'পছন্দ সংরক্ষণ করুন'}
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
              <Bell className="w-4 h-4 text-red-700" aria-hidden="true" />
              <h2 className="font-display text-base font-bold text-slate-900">জরুরি অ্যালার্টসমূহ</h2>
            </div>
            {matchingBroadcasts.length === 0 ? (
              <div className="p-6 text-xs text-slate-500 text-center">কোনো জরুরি অ্যালার্ট নেই।</div>
            ) : (
              <ul className="divide-y divide-slate-200">
                {matchingBroadcasts.map((alert) => (
                  <li key={alert.id} className="p-4 space-y-1">
                    <div className="text-xs text-slate-500 flex items-center gap-1.5">
                      <span className="font-mono font-bold text-red-700">{alert.bloodGroup}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-red-700 font-semibold">{getUrgencyLabelBn(alert.urgency)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{alert.district}</span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">{alert.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
