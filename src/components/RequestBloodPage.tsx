import React, { useMemo, useState } from 'react';
import { Bell, CheckCircle2, MessageSquare, Phone, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { parseQuotaErrorMessage } from '../lib/firebase';
import {
  cancelOwnBloodRequest,
  createBloodRequestWithAlert,
  createRequestResponse,
  fetchDonorContactPhone,
  fetchRequestContactPhone,
  fetchRequestResponses,
} from '../services/bloodBankService';
import {
  BANGLADESH_DISTRICTS,
  BLOOD_GROUPS,
  type AppPage,
  type BloodGroup,
  type BloodRequest,
  type DonorProfile,
  type RequestResponse,
  type RequestUrgency,
} from '../types/bloodBank';
import {
  formatTimestampBn,
  formatUrgentSmsMessage,
  getRequestStatusLabelBn,
  getUrgencyLabelBn,
  toBanglaDigits,
  validateDonorResponseForm,
  validateRequestForm,
} from '../utils/bloodBank';

interface RequestBloodPageProps {
  presetGroup?: BloodGroup | '';
  requests: BloodRequest[];
  donors: DonorProfile[];
  onNavigate: (page: AppPage, presetGroup?: BloodGroup) => void;
}

export function RequestBloodPage({
  presetGroup = '',
  requests,
  donors,
  onNavigate,
}: RequestBloodPageProps) {
  const { user, isAdmin, signInWithGoogle, authLoading } = useAuth();

  const myDonor = useMemo(
    () => (user ? donors.find((d) => d.uid === user.uid) ?? null : null),
    [donors, user],
  );

  const [patientName, setPatientName] = useState('');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup | ''>(presetGroup);
  const [bagsNeeded, setBagsNeeded] = useState<number>(1);
  const [hospital, setHospital] = useState('');
  const [location, setLocation] = useState('');
  const [district, setDistrict] = useState('ঢাকা');
  const [phone, setPhone] = useState('');
  const [reason, setReason] = useState('');
  const [urgency, setUrgency] = useState<RequestUrgency>('urgent');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<{ requestId: string; alertCreated: boolean; matchedCount: number } | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  // Donor-to-requester contact state
  const [revealedPhones, setRevealedPhones] = useState<Record<string, string>>({});
  const [phoneLoadingId, setPhoneLoadingId] = useState<string | null>(null);
  const [contactNotice, setContactNotice] = useState<{ reqId: string; text: string; needsDonor?: boolean } | null>(null);

  // Inline donor response/message state
  const [respondingReqId, setRespondingReqId] = useState<string | null>(null);
  const [respBags, setRespBags] = useState(1);
  const [respMsg, setRespMsg] = useState('');
  const [respSharePhone, setRespSharePhone] = useState(true);
  const [respPhone, setRespPhone] = useState('');
  const [respError, setRespError] = useState<string | null>(null);
  const [respSubmitting, setRespSubmitting] = useState(false);
  const [respSuccessReqId, setRespSuccessReqId] = useState<string | null>(null);

  // Responses viewer for owner / admin / sender
  const [openResponsesId, setOpenResponsesId] = useState<string | null>(null);
  const [responsesMap, setResponsesMap] = useState<Record<string, RequestResponse[]>>({});
  const [responsesLoadingId, setResponsesLoadingId] = useState<string | null>(null);

  const [listGroupFilter, setListGroupFilter] = useState<BloodGroup | 'all'>('all');
  const [listSearch, setListSearch] = useState('');

  const matchingDonors = useMemo(() => {
    if (!bloodGroup) return 0;
    return donors.filter((d) => d.bloodGroup === bloodGroup && d.smsAlertsEnabled && d.available).length;
  }, [bloodGroup, donors]);

  const smsPreview = useMemo(() => {
    if (!bloodGroup || !hospital.trim() || !location.trim()) return null;
    return formatUrgentSmsMessage({
      bloodGroup,
      bagsNeeded: Number(bagsNeeded) || 1,
      hospital,
      location,
      district,
      urgency,
      reason,
    });
  }, [bloodGroup, bagsNeeded, hospital, location, district, urgency, reason]);

  const filteredRequests = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    return requests.filter((r) => {
      if (listGroupFilter !== 'all' && r.bloodGroup !== listGroupFilter) return false;
      if (q && !`${r.hospital} ${r.location} ${r.district} ${r.reason} ${r.patientName}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [requests, listGroupFilter, listSearch]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitSuccess(null);

    const validationErrors = validateRequestForm({
      patientName,
      bloodGroup,
      bagsNeeded: Number(bagsNeeded),
      hospital,
      location,
      district,
      phone,
      reason,
      urgency,
    });

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors as Record<string, string>);
      return;
    }
    setErrors({});

    if (!user) {
      setSubmitError('আবেদন জমা দেওয়ার জন্য প্রথমে Google অ্যাকাউন্ট দিয়ে লগইন করুন। আপনার পূরণকৃত তথ্য অক্ষত থাকবে।');
      return;
    }

    setSubmitting(true);
    try {
      const res = await createBloodRequestWithAlert({
        requesterId: user.uid,
        requesterName: user.displayName || patientName.trim(),
        patientName,
        bloodGroup: bloodGroup as BloodGroup,
        bagsNeeded: Number(bagsNeeded),
        hospital,
        location,
        district,
        phone,
        reason,
        urgency,
        matchingDonorCount: matchingDonors,
      });
      setSubmitSuccess({
        requestId: res.requestId,
        alertCreated: res.alertCreated,
        matchedCount: matchingDonors,
      });
      setPatientName('');
      setBagsNeeded(1);
      setHospital('');
      setLocation('');
      setPhone('');
      setReason('');
    } catch (err) {
      setSubmitError(parseQuotaErrorMessage(err) || 'আবেদন জমা দেওয়া যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (requestId: string) => {
    setCancellingId(requestId);
    try {
      await cancelOwnBloodRequest(requestId);
    } catch (err) {
      setSubmitError(parseQuotaErrorMessage(err) || 'আবেদন বাতিল করা যায়নি।');
    } finally {
      setCancellingId(null);
    }
  };

  const handleRevealContact = async (req: BloodRequest) => {
    setContactNotice(null);
    if (!user) {
      setContactNotice({
        reqId: req.id,
        text: 'রোগীর পরিবারের সাথে যোগাযোগের নম্বর দেখতে প্রথমে Google দিয়ে লগইন করুন।',
      });
      return;
    }
    const isOwn = user.uid === req.requesterId;
    if (!isOwn && !isAdmin && !myDonor) {
      setContactNotice({
        reqId: req.id,
        text: 'নিরাপত্তার স্বার্থে শুধুমাত্র নিবন্ধিত রক্তদাতারা আবেদনকারীর মোবাইল নম্বর দেখতে পারবেন।',
        needsDonor: true,
      });
      return;
    }

    setPhoneLoadingId(req.id);
    try {
      const num = await fetchRequestContactPhone(req.id);
      if (num) {
        setRevealedPhones((prev) => ({ ...prev, [req.id]: num }));
      } else {
        setContactNotice({ reqId: req.id, text: 'এই আবেদনের জন্য ফোন নম্বর সংরক্ষিত নেই।' });
      }
    } catch (err) {
      setContactNotice({
        reqId: req.id,
        text: parseQuotaErrorMessage(err) || 'যোগাযোগের নম্বর পড়া যায়নি। অনুগ্রহ করে নিশ্চিত করুন আপনি রক্তদাতা হিসেবে নিবন্ধিত।',
      });
    } finally {
      setPhoneLoadingId(null);
    }
  };

  const handleOpenResponseForm = async (req: BloodRequest) => {
    setContactNotice(null);
    setRespError(null);
    setRespSuccessReqId(null);

    if (!user) {
      setContactNotice({
        reqId: req.id,
        text: 'রক্তদানের বার্তা পাঠাতে প্রথমে Google দিয়ে লগইন করুন।',
      });
      return;
    }
    if (!myDonor) {
      setContactNotice({
        reqId: req.id,
        text: 'সরাসরি বার্তা পাঠাতে আগে রক্তদাতা হিসেবে নিবন্ধন করুন (বয়স ও রক্তের গ্রুপসহ)।',
        needsDonor: true,
      });
      return;
    }

    if (respondingReqId === req.id) {
      setRespondingReqId(null);
      return;
    }

    setRespondingReqId(req.id);
    setRespBags(1);
    setRespMsg(`আমি ${myDonor.bloodGroup} গ্রুপের রক্তদাতা। ${req.hospital}-এ এসে রক্ত দিতে প্রস্তুত।`);
    setRespSharePhone(true);
    try {
      const myPhone = await fetchDonorContactPhone(user.uid);
      if (myPhone) setRespPhone(myPhone);
    } catch {
      // user can still type their number
    }
  };

  const handleSendResponse = async (e: React.FormEvent, req: BloodRequest) => {
    e.preventDefault();
    if (!user || !myDonor) return;
    setRespError(null);

    const errs = validateDonorResponseForm({
      bagsOffered: Number(respBags),
      message: respMsg,
      phone: respPhone,
      sharePhone: respSharePhone,
    });
    const firstErr = Object.values(errs)[0];
    if (firstErr) {
      setRespError(firstErr);
      return;
    }

    setRespSubmitting(true);
    try {
      await createRequestResponse({
        requestId: req.id,
        donorId: user.uid,
        donorName: myDonor.name,
        donorBloodGroup: myDonor.bloodGroup,
        donorAge: myDonor.age && myDonor.age >= 18 && myDonor.age <= 60 ? myDonor.age : 25,
        donorDistrict: myDonor.district,
        donorPhone: respSharePhone ? respPhone : '',
        bagsOffered: Number(respBags),
        message: respMsg,
      });
      setRespSuccessReqId(req.id);
      setRespondingReqId(null);
      setRespMsg('');
    } catch (err) {
      setRespError(parseQuotaErrorMessage(err) || 'বার্তা পাঠানো যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
    } finally {
      setRespSubmitting(false);
    }
  };

  const handleToggleResponses = async (reqId: string) => {
    if (openResponsesId === reqId) {
      setOpenResponsesId(null);
      return;
    }
    setOpenResponsesId(reqId);
    setResponsesLoadingId(reqId);
    try {
      const list = await fetchRequestResponses(reqId);
      setResponsesMap((prev) => ({ ...prev, [reqId]: list }));
    } catch {
      setResponsesMap((prev) => ({ ...prev, [reqId]: [] }));
    } finally {
      setResponsesLoadingId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="border-b border-slate-200 pb-6">
        <h1 className="font-display text-3xl font-bold text-slate-900">জরুরি রক্তের আবেদন</h1>
        <p className="mt-2 text-sm text-slate-600">
          হাসপাতাল, অবস্থান, প্রয়োজনীয় ব্যাগের সংখ্যা ও কারণ উল্লেখ করে আবেদন করুন। নিবন্ধিত রক্তদাতারা সরাসরি আবেদনকারীর সাথে যোগাযোগ করতে ও বার্তা পাঠাতে পারবেন।
        </p>
      </div>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Request Form */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="font-display text-xl font-bold text-slate-900">নতুন রক্তের আবেদন ফর্ম</h2>

          {submitSuccess && (
            <div className="mt-4 p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm space-y-1">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>রক্তের আবেদন সফলভাবে সংরক্ষিত হয়েছে</span>
              </div>
              {submitSuccess.alertCreated && (
                <p className="text-xs text-emerald-800 leading-relaxed">
                  জরুরি SMS অ্যালার্ট কিউতে সংরক্ষিত হয়েছে ({toBanglaDigits(submitSuccess.matchedCount)} জন সম্ভাব্য রক্তদাতা শনাক্ত)।
                </p>
              )}
            </div>
          )}

          {submitError && (
            <div className="mt-4 p-4 rounded-lg bg-red-50 border border-red-200 text-red-900 text-sm space-y-2" role="alert">
              <p>{submitError}</p>
              {!user && (
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  disabled={authLoading}
                  className="px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer"
                >
                  {authLoading ? 'প্রবেশ হচ্ছে...' : 'Google দিয়ে লগইন করুন'}
                </button>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
            <div>
              <label htmlFor="req-patient" className="block text-sm font-medium text-slate-800 mb-1.5">
                রোগীর নাম *
              </label>
              <input
                id="req-patient"
                type="text"
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                placeholder="যেমন: মো. করিম উল্লাহ"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-red-700"
              />
              {errors.patientName && <p className="mt-1 text-xs text-red-700">{errors.patientName}</p>}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="req-group" className="block text-sm font-medium text-slate-800 mb-1.5">
                  রক্তের গ্রুপ *
                </label>
                <select
                  id="req-group"
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value as BloodGroup | '')}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-red-700"
                >
                  <option value="">নির্বাচন করুন</option>
                  {BLOOD_GROUPS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
                {errors.bloodGroup && <p className="mt-1 text-xs text-red-700">{errors.bloodGroup}</p>}
              </div>

              <div>
                <label htmlFor="req-bags" className="block text-sm font-medium text-slate-800 mb-1.5">
                  কত ব্যাগ প্রয়োজন *
                </label>
                <input
                  id="req-bags"
                  type="number"
                  min={1}
                  max={20}
                  value={bagsNeeded}
                  onChange={(e) => setBagsNeeded(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:border-red-700"
                />
                {errors.bagsNeeded && <p className="mt-1 text-xs text-red-700">{errors.bagsNeeded}</p>}
              </div>
            </div>

            <div>
              <label htmlFor="req-hospital" className="block text-sm font-medium text-slate-800 mb-1.5">
                হাসপাতালের নাম *
              </label>
              <input
                id="req-hospital"
                type="text"
                value={hospital}
                onChange={(e) => setHospital(e.target.value)}
                placeholder="যেমন: ঢাকা মেডিকেল কলেজ হাসপাতাল"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-red-700"
              />
              {errors.hospital && <p className="mt-1 text-xs text-red-700">{errors.hospital}</p>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="req-location" className="block text-sm font-medium text-slate-800 mb-1.5">
                  অবস্থান / ওয়ার্ড *
                </label>
                <input
                  id="req-location"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="যেমন: বকশিবাজার, ওয়ার্ড ১৪"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-red-700"
                />
                {errors.location && <p className="mt-1 text-xs text-red-700">{errors.location}</p>}
              </div>

              <div>
                <label htmlFor="req-district" className="block text-sm font-medium text-slate-800 mb-1.5">
                  জেলা *
                </label>
                <select
                  id="req-district"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-red-700"
                >
                  {BANGLADESH_DISTRICTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                {errors.district && <p className="mt-1 text-xs text-red-700">{errors.district}</p>}
              </div>
            </div>

            <div>
              <label htmlFor="req-phone" className="block text-sm font-medium text-slate-800 mb-1.5">
                যোগাযোগের মোবাইল নম্বর *
              </label>
              <input
                id="req-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="01712345678"
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-red-700"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                শুধুমাত্র নিবন্ধিত রক্তদাতা ও অ্যাডমিন এই নম্বরটি দেখতে পারবেন।
              </p>
              {errors.phone && <p className="mt-1 text-xs text-red-700">{errors.phone}</p>}
            </div>

            <div>
              <span className="block text-sm font-medium text-slate-800 mb-1.5">জরুরি মাত্রা *</span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    { id: 'normal', label: 'সাধারণ' },
                    { id: 'urgent', label: 'জরুরি' },
                    { id: 'critical', label: 'অতি জরুরি' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setUrgency(opt.id)}
                    className={`py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      urgency === opt.id
                        ? opt.id === 'critical'
                          ? 'bg-red-700 text-white'
                          : 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="req-reason" className="block text-sm font-medium text-slate-800 mb-1.5">
                রক্তের প্রয়োজনের কারণ *
              </label>
              <textarea
                id="req-reason"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="যেমন: জরুরি অস্ত্রোপচার, থ্যালাসেমিয়া, প্রসূতি চিকিৎসা বা দুর্ঘটনা"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-red-700 resize-none"
              />
              {errors.reason && <p className="mt-1 text-xs text-red-700">{errors.reason}</p>}
            </div>

            {(urgency === 'urgent' || urgency === 'critical') && smsPreview && (
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                    <Bell className="w-3.5 h-3.5 text-red-700" aria-hidden="true" />
                    SMS অ্যালার্ট প্রিভিউ
                  </span>
                  <span className="text-slate-500 tabular-nums">
                    সম্ভাব্য প্রাপক: {toBanglaDigits(matchingDonors)} জন
                  </span>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">{smsPreview}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 text-sm font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {submitting ? 'আবেদন জমা হচ্ছে...' : 'রক্তের আবেদন জমা দিন'}
            </button>
          </form>
        </section>

        {/* Active Requests Board */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">চলমান রক্তের আবেদনসমূহ</h2>
              <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                মোট {toBanglaDigits(filteredRequests.length)}টি আবেদন প্রদর্শিত
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="relative">
                <span className="sr-only">আবেদন খুঁজুন</span>
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="search"
                  value={listSearch}
                  onChange={(e) => setListSearch(e.target.value)}
                  placeholder="হাসপাতাল বা এলাকা..."
                  className="pl-9 pr-3 py-2 text-sm bg-[#FAFAFA] border border-slate-200 rounded-lg focus:outline-none focus:border-red-600 w-52 sm:w-56"
                />
              </label>

              <label>
                <span className="sr-only">গ্রুপ অনুযায়ী ফিল্টার</span>
                <select
                  value={listGroupFilter}
                  onChange={(e) => setListGroupFilter(e.target.value as BloodGroup | 'all')}
                  className="pl-3 pr-7 py-2 text-sm bg-[#FAFAFA] border border-slate-200 rounded-lg focus:outline-none focus:border-red-600"
                >
                  <option value="all">সকল গ্রুপ</option>
                  {BLOOD_GROUPS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {filteredRequests.length === 0 ? (
            <div className="px-6 py-16 text-center text-sm text-slate-500">
              {requests.length === 0
                ? 'এই মুহূর্তে কোনো সক্রিয় রক্তের আবেদন নেই।'
                : 'আপনার ফিল্টারের সাথে মিলছে এমন কোনো আবেদন পাওয়া যায়নি।'}
            </div>
          ) : (
            <ul className="divide-y divide-slate-200">
              {filteredRequests.map((req) => {
                const isOwn = user?.uid === req.requesterId;
                const isOpen = req.status === 'pending' || req.status === 'approved';
                const canCancel = isOwn && isOpen;
                const urgencyColor =
                  req.urgency === 'critical'
                    ? 'text-red-700'
                    : req.urgency === 'urgent'
                    ? 'text-amber-700'
                    : 'text-slate-600';
                const statusColor =
                  req.status === 'fulfilled'
                    ? 'text-emerald-700'
                    : req.status === 'cancelled'
                    ? 'text-slate-400'
                    : req.status === 'approved'
                    ? 'text-blue-700'
                    : 'text-amber-700';

                return (
                  <li key={req.id} className="p-6 hover:bg-slate-50/50 transition-colors space-y-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex flex-wrap items-baseline gap-2.5">
                        <span className="font-mono text-xl font-bold text-red-700">{req.bloodGroup}</span>
                        <h3 className="font-display text-base font-bold text-slate-900">
                          {req.hospital}
                        </h3>
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        <span className={`font-semibold ${urgencyColor}`}>{getUrgencyLabelBn(req.urgency)}</span>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <span className={`font-semibold ${statusColor}`}>{getRequestStatusLabelBn(req.status)}</span>
                      </div>
                    </div>

                    <p className="text-sm text-slate-700 leading-relaxed">{req.reason}</p>

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                      <span>রোগী: {req.patientName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums font-semibold text-slate-700">
                        প্রয়োজন: {toBanglaDigits(req.bagsNeeded)} ব্যাগ
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {req.location}, {req.district}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatTimestampBn(req.createdAt)}</span>
                    </div>

                    {/* Action Controls for Contacting Requester */}
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      {isOpen && (
                        <>
                          {revealedPhones[req.id] ? (
                            <a
                              href={`tel:${revealedPhones[req.id]}`}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-mono font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
                            >
                              <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{revealedPhones[req.id]}</span>
                            </a>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleRevealContact(req)}
                              disabled={phoneLoadingId === req.id}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-slate-800 border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer disabled:opacity-50"
                            >
                              <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{phoneLoadingId === req.id ? 'লোড হচ্ছে...' : 'যোগাযোগ নম্বর দেখুন'}</span>
                            </button>
                          )}

                          {!isOwn && (
                            <button
                              type="button"
                              onClick={() => void handleOpenResponseForm(req)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer"
                            >
                              <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>রক্তদানের বার্তা পাঠান</span>
                            </button>
                          )}
                        </>
                      )}

                      {(isOwn || isAdmin) && (
                        <button
                          type="button"
                          onClick={() => void handleToggleResponses(req.id)}
                          className="text-xs font-semibold text-slate-700 hover:text-red-700 underline underline-offset-4 cursor-pointer"
                        >
                          {openResponsesId === req.id ? 'বার্তা লুকান' : 'রক্তদাতাদের বার্তা দেখুন'}
                        </button>
                      )}

                      {canCancel && (
                        <button
                          type="button"
                          onClick={() => void handleCancel(req.id)}
                          disabled={cancellingId === req.id}
                          className="text-xs font-semibold text-slate-500 hover:text-red-700 underline underline-offset-4 ml-auto cursor-pointer disabled:opacity-50"
                        >
                          {cancellingId === req.id ? 'বাতিল হচ্ছে...' : 'বাতিল করুন'}
                        </button>
                      )}
                    </div>

                    {contactNotice?.reqId === req.id && (
                      <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
                        <span>{contactNotice.text}</span>
                        {!user ? (
                          <button
                            type="button"
                            onClick={() => void signInWithGoogle()}
                            className="font-semibold text-red-700 underline cursor-pointer"
                          >
                            লগইন করুন
                          </button>
                        ) : contactNotice.needsDonor ? (
                          <button
                            type="button"
                            onClick={() => onNavigate('donate', req.bloodGroup)}
                            className="font-semibold text-red-700 underline cursor-pointer"
                          >
                            রক্তদাতা নিবন্ধন করুন
                          </button>
                        ) : null}
                      </div>
                    )}

                    {respSuccessReqId === req.id && (
                      <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>আপনার রক্তদানের প্রস্তাব সফলভাবে আবেদনকারীর কাছে পাঠানো হয়েছে।</span>
                      </div>
                    )}

                    {/* Inline Donor Response Form */}
                    {respondingReqId === req.id && myDonor && (
                      <form
                        onSubmit={(e) => void handleSendResponse(e, req)}
                        className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3"
                      >
                        <div className="text-xs font-semibold text-slate-900">
                          {req.patientName}-এর জন্য রক্তদানের বার্তা পাঠান
                        </div>
                        {respError && (
                          <p className="text-xs text-red-700" role="alert">{respError}</p>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">
                              কত ব্যাগ দিতে চান
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={5}
                              value={respBags}
                              onChange={(e) => setRespBags(Number(e.target.value))}
                              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white tabular-nums"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">
                              আপনার মোবাইল নম্বর (ঐচ্ছিক শেয়ার)
                            </label>
                            <input
                              type="tel"
                              value={respPhone}
                              onChange={(e) => setRespPhone(e.target.value)}
                              disabled={!respSharePhone}
                              placeholder="01712345678"
                              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg bg-white disabled:opacity-50"
                            />
                          </div>
                        </div>
                        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={respSharePhone}
                            onChange={(e) => setRespSharePhone(e.target.checked)}
                            className="accent-red-700"
                          />
                          <span>আবেদনকারীর সাথে আমার ফোন নম্বর শেয়ার করুন</span>
                        </label>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            বার্তা *
                          </label>
                          <textarea
                            rows={2}
                            value={respMsg}
                            onChange={(e) => setRespMsg(e.target.value)}
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white resize-none"
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="submit"
                            disabled={respSubmitting}
                            className="px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer disabled:opacity-60"
                          >
                            {respSubmitting ? 'পাঠানো হচ্ছে...' : 'বার্তা পাঠান'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setRespondingReqId(null)}
                            className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                          >
                            বাতিল
                          </button>
                        </div>
                      </form>
                    )}

                    {/* Responses List (Owner / Admin) */}
                    {openResponsesId === req.id && (
                      <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
                        <div className="text-xs font-semibold text-slate-900">আগত রক্তদাতাদের বার্তা</div>
                        {responsesLoadingId === req.id ? (
                          <p className="text-xs text-slate-500">লোড হচ্ছে...</p>
                        ) : (responsesMap[req.id] || []).length === 0 ? (
                          <p className="text-xs text-slate-500">এখনো কোনো রক্তদাতা বার্তা পাঠাননি।</p>
                        ) : (
                          <ul className="divide-y divide-slate-200">
                            {(responsesMap[req.id] || []).map((r) => (
                              <li key={r.id} className="py-2.5 first:pt-0 last:pb-0 text-xs space-y-1">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-semibold text-slate-900">
                                    {r.donorName} ({r.donorBloodGroup} · {toBanglaDigits(r.donorAge)} বছর · {r.donorDistrict})
                                  </span>
                                  <span className="text-slate-500 tabular-nums">
                                    {toBanglaDigits(r.bagsOffered)} ব্যাগ
                                  </span>
                                </div>
                                <p className="text-slate-700 leading-relaxed">{r.message}</p>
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
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
