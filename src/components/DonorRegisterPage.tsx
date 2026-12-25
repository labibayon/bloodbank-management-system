import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { parseQuotaErrorMessage } from '../lib/firebase';
import {
  fetchDonorContactPhone,
  registerOrUpdateDonor,
} from '../services/bloodBankService';
import {
  BANGLADESH_DISTRICTS,
  BLOOD_GROUPS,
  type BloodGroup,
  type DonorProfile,
} from '../types/bloodBank';
import {
  calculateDonationEligibility,
  formatDateBn,
  toBanglaDigits,
  validateDonorForm,
} from '../utils/bloodBank';

interface DonorRegisterPageProps {
  presetGroup?: BloodGroup | '';
  donors: DonorProfile[];
}

export function DonorRegisterPage({ presetGroup = '', donors }: DonorRegisterPageProps) {
  const { user, signInWithGoogle, authLoading, refreshProfile } = useAuth();

  const existingDonor = useMemo(
    () => (user ? donors.find((d) => d.uid === user.uid) ?? null : null),
    [donors, user],
  );

  const [name, setName] = useState('');
  const [age, setAge] = useState<string>('');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup | ''>(presetGroup);
  const [district, setDistrict] = useState('ঢাকা');
  const [area, setArea] = useState('');
  const [phone, setPhone] = useState('');
  const [lastDonationDate, setLastDonationDate] = useState('');
  const [available, setAvailable] = useState(true);
  const [smsAlertsEnabled, setSmsAlertsEnabled] = useState(true);

  const [calcDate, setCalcDate] = useState('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    if (existingDonor) {
      setName(existingDonor.name);
      setAge(existingDonor.age ? String(existingDonor.age) : '');
      setBloodGroup(existingDonor.bloodGroup);
      setDistrict(existingDonor.district);
      setArea(existingDonor.area);
      setLastDonationDate(existingDonor.lastDonationDate);
      setAvailable(existingDonor.available);
      setSmsAlertsEnabled(existingDonor.smsAlertsEnabled);
      setCalcDate(existingDonor.lastDonationDate);
    } else if (user?.displayName && !name) {
      setName(user.displayName);
    }
  }, [existingDonor, user]);

  useEffect(() => {
    let active = true;
    if (user && existingDonor) {
      fetchDonorContactPhone(user.uid)
        .then((p) => {
          if (active && p) setPhone(p);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [user, existingDonor]);

  const eligibility = useMemo(() => calculateDonationEligibility(calcDate), [calcDate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSavedSuccess(false);

    const validationErrors = validateDonorForm({
      name,
      age,
      bloodGroup,
      district,
      area,
      phone,
      lastDonationDate,
    });
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors as Record<string, string>);
      return;
    }
    setErrors({});

    if (!user) {
      setSubmitError('নিবন্ধন সম্পন্ন করতে প্রথমে Google অ্যাকাউন্ট দিয়ে লগইন করুন। আপনার তথ্য সংরক্ষিত থাকবে।');
      return;
    }

    setSubmitting(true);
    try {
      await registerOrUpdateDonor({
        uid: user.uid,
        name,
        age: Number(age),
        bloodGroup: bloodGroup as BloodGroup,
        district,
        area,
        phone,
        lastDonationDate,
        available,
        smsAlertsEnabled,
      });
      await refreshProfile();
      setSavedSuccess(true);
    } catch (err) {
      setSubmitError(parseQuotaErrorMessage(err) || 'রক্তদাতা নিবন্ধন সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="border-b border-slate-200 pb-6">
        <h1 className="font-display text-3xl font-bold text-slate-900">
          {existingDonor ? 'রক্তদাতার তথ্য হালনাগাদ করুন' : 'রক্তদাতা হিসেবে নিবন্ধন করুন'}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          আপনার তথ্য সুরক্ষিত থাকবে। জরুরি মুহূর্তে আপনার রক্তের গ্রুপের প্রয়োজন হলে SMS অ্যালার্টের মাধ্যমে জানানো হবে।
        </p>
      </div>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
          <h2 className="font-display text-xl font-bold text-slate-900">ব্যক্তিগত রক্তদাতা ফর্ম</h2>

          {savedSuccess && (
            <div className="mt-4 p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>রক্তদাতার তথ্য সফলভাবে সংরক্ষিত হয়েছে।</span>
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
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
              <div className="sm:col-span-6">
                <label htmlFor="donor-name" className="block text-sm font-medium text-slate-800 mb-1.5">
                  পূর্ণ নাম *
                </label>
                <input
                  id="donor-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="আপনার পূর্ণ নাম"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-red-700"
                />
                {errors.name && <p className="mt-1 text-xs text-red-700">{errors.name}</p>}
              </div>

              <div className="sm:col-span-3">
                <label htmlFor="donor-age" className="block text-sm font-medium text-slate-800 mb-1.5">
                  বয়স (বছর) *
                </label>
                <input
                  id="donor-age"
                  type="number"
                  min={18}
                  max={60}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="যেমন: ২৫"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:border-red-700"
                />
                {errors.age && <p className="mt-1 text-xs text-red-700">{errors.age}</p>}
              </div>

              <div className="sm:col-span-3">
                <label htmlFor="donor-group" className="block text-sm font-medium text-slate-800 mb-1.5">
                  রক্তের গ্রুপ *
                </label>
                <select
                  id="donor-group"
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value as BloodGroup | '')}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-red-700"
                >
                  <option value="">নির্বাচন</option>
                  {BLOOD_GROUPS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
                {errors.bloodGroup && <p className="mt-1 text-xs text-red-700">{errors.bloodGroup}</p>}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="donor-district" className="block text-sm font-medium text-slate-800 mb-1.5">
                  জেলা *
                </label>
                <select
                  id="donor-district"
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

              <div>
                <label htmlFor="donor-area" className="block text-sm font-medium text-slate-800 mb-1.5">
                  এলাকা / থানা *
                </label>
                <input
                  id="donor-area"
                  type="text"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  placeholder="যেমন: ধানমন্ডি, মিরপুর"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-red-700"
                />
                {errors.area && <p className="mt-1 text-xs text-red-700">{errors.area}</p>}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="donor-phone" className="block text-sm font-medium text-slate-800 mb-1.5">
                  মোবাইল নম্বর (গোপনীয়) *
                </label>
                <input
                  id="donor-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="01712345678"
                  className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-red-700"
                />
                {errors.phone && <p className="mt-1 text-xs text-red-700">{errors.phone}</p>}
              </div>

              <div>
                <label htmlFor="donor-last-date" className="block text-sm font-medium text-slate-800 mb-1.5">
                  সর্বশেষ রক্তদানের তারিখ (ঐচ্ছিক)
                </label>
                <input
                  id="donor-last-date"
                  type="date"
                  value={lastDonationDate}
                  onChange={(e) => {
                    setLastDonationDate(e.target.value);
                    setCalcDate(e.target.value);
                  }}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-red-700"
                />
                {errors.lastDonationDate && (
                  <p className="mt-1 text-xs text-red-700">{errors.lastDonationDate}</p>
                )}
              </div>
            </div>

            <div className="pt-2 space-y-3 border-t border-slate-100">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={available}
                  onChange={(e) => setAvailable(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-red-700"
                />
                <span className="text-sm text-slate-700">
                  আমি বর্তমানে প্রয়োজনে রক্তদানের জন্য উপলব্ধ আছি।
                </span>
              </label>

              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={smsAlertsEnabled}
                  onChange={(e) => setSmsAlertsEnabled(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-red-700"
                />
                <span className="text-sm text-slate-700">
                  আমার রক্তের গ্রুপের জরুরি প্রয়োজন হলে SMS অ্যালার্ট পেতে চাই।
                </span>
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 text-sm font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {submitting
                ? 'সংরক্ষণ হচ্ছে...'
                : existingDonor
                ? 'তথ্য হালনাগাদ করুন'
                : 'রক্তদাতা হিসেবে নিবন্ধন করুন'}
            </button>
          </form>
        </section>

        {/* Eligibility Calculator & Safety Notes */}
        <aside className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="font-display text-xl font-bold text-slate-900">
              রক্তদানের যোগ্যতা যাচাই
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              দুইবার রক্তদানের মাঝে কমপক্ষে ৯০ দিনের নিরাপদ বিরতি থাকা জরুরি। আপনার সর্বশেষ রক্তদানের তারিখ দিয়ে যাচাই করুন।
            </p>
            <div className="mt-4">
              <label htmlFor="calc-date" className="block text-sm font-medium text-slate-800 mb-1.5">
                সর্বশেষ রক্তদানের তারিখ
              </label>
              <input
                id="calc-date"
                type="date"
                value={calcDate}
                onChange={(e) => setCalcDate(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-red-700"
              />
            </div>

            <div
              className={`mt-5 p-4 rounded-lg border text-sm ${
                eligibility.eligible
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
              role="status"
            >
              <div className="font-semibold">
                {eligibility.eligible ? 'রক্তদানের জন্য উপযুক্ত' : 'এখনো বিরতিতে আছেন'}
              </div>
              <p className="mt-1 text-xs leading-relaxed">{eligibility.messageBn}</p>
              {eligibility.nextEligibleDate && (
                <p className="mt-2 text-xs font-medium tabular-nums">
                  পরবর্তী তারিখ: {formatDateBn(eligibility.nextEligibleDate)} ({toBanglaDigits(eligibility.daysRemaining)} দিন বাকি)
                </p>
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h3 className="font-display text-lg font-bold text-slate-900">রক্তদানের সাধারণ শর্তাবলী</h3>
            <ul className="mt-3 space-y-2.5 text-sm text-slate-600 leading-relaxed list-disc pl-5">
              <li>বয়স ১৮ থেকে ৬০ বছরের মধ্যে হতে হবে।</li>
              <li>শারীরিক ওজন কমপক্ষে ৪৮ কেজি হওয়া প্রয়োজন।</li>
              <li>রক্তদানের সময় সুস্থ ও জ্বর বা সংক্রমণমুক্ত থাকতে হবে।</li>
              <li>রক্তদানের পর পর্যাপ্ত পানি পান করুন এবং অন্তত ১৫ মিনিট বিশ্রাম নিন।</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
