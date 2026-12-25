import { useState } from 'react';
import { ArrowRight, Bell, ChevronRight } from 'lucide-react';
import { SafeImage } from './SafeImage';
import {
  BLOOD_GROUPS,
  type AppPage,
  type BloodGroup,
  type BloodRequest,
  type DonorProfile,
  type InventoryItem,
  type UrgentBroadcast,
} from '../types/bloodBank';
import {
  formatTimestampBn,
  getBloodCompatibility,
  getStockStatus,
  getStockStatusLabelBn,
  getUrgencyLabelBn,
  toBanglaDigits,
} from '../utils/bloodBank';

interface LandingPageProps {
  inventory: InventoryItem[];
  inventoryLoading: boolean;
  donors: DonorProfile[];
  requests: BloodRequest[];
  broadcasts: UrgentBroadcast[];
  onNavigate: (page: AppPage, presetGroup?: BloodGroup) => void;
}

export function LandingPage({
  inventory,
  inventoryLoading,
  donors,
  requests,
  broadcasts,
  onNavigate,
}: LandingPageProps) {
  const [selectedCompatGroup, setSelectedCompatGroup] = useState<BloodGroup>('O-');
  const compat = getBloodCompatibility(selectedCompatGroup);

  const inventoryMap = new Map<BloodGroup, InventoryItem>();
  inventory.forEach((item) => inventoryMap.set(item.bloodGroup, item));

  const totalBags = inventory.reduce((sum, item) => sum + item.bagsAvailable, 0);
  const activeRequests = requests.filter((r) => r.status === 'pending' || r.status === 'approved');
  const urgentCount = activeRequests.filter((r) => r.urgency === 'urgent' || r.urgency === 'critical').length;

  return (
    <div className="bg-[#FAFAFA]">
      {/* Hero Split */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-12 lg:pt-14 lg:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-sm font-medium text-red-700 tracking-wide">
              স্বেচ্ছায় রক্তদান ও জরুরি ব্যবস্থাপনা
            </p>
            <h1 className="mt-4 font-display font-bold text-slate-900 balance-text leading-[1.15] text-[clamp(2.25rem,4vw,3.75rem)]">
              এক ব্যাগ রক্ত, একটি নতুন জীবন
            </h1>
            <p className="mt-5 text-[16px] leading-[1.7] text-slate-600 max-w-xl">
              রক্তদাতা হিসেবে নিবন্ধন করুন, জরুরি মুহূর্তে রোগীর জন্য রক্তের আবেদন জানান এবং রিয়েল-টাইমে সকল গ্রুপের রক্তের মজুদ ও SMS অ্যালার্ট পর্যবেক্ষণ করুন।
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-5">
              <button
                type="button"
                onClick={() => onNavigate('request')}
                className="inline-flex items-center gap-2 px-6 py-3 text-[15px] font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>রক্তের আবেদন করুন</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('donate')}
                className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-slate-900 hover:text-red-700 underline underline-offset-4 decoration-slate-300 hover:decoration-red-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>রক্তদাতা হিসেবে নিবন্ধন করুন</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-72 sm:h-96 lg:h-full lg:min-h-[420px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
              <SafeImage
                src="/src/assets/images/hero_blood_bank_1798176978959.jpg"
                alt="আধুনিক রক্তদান কেন্দ্রে একজন রক্তদাতাকে সহায়তা করছেন নার্স"
                fallbackTitle="নিরাপদ রক্তদান কেন্দ্র"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Full-width 4-column summary row below hero */}
        <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 border border-slate-200 bg-white rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          <div className="p-6">
            <div className="text-xs font-medium text-slate-500">মোট সংরক্ষিত রক্ত</div>
            <div className="mt-2 font-display text-3xl font-bold text-slate-900 tabular-nums">
              {inventoryLoading ? '—' : `${toBanglaDigits(totalBags)}`}
              <span className="ml-1.5 text-sm font-medium text-slate-500">ব্যাগ</span>
            </div>
          </div>
          <div className="p-6">
            <div className="text-xs font-medium text-slate-500">নিবন্ধিত রক্তদাতা</div>
            <div className="mt-2 font-display text-3xl font-bold text-slate-900 tabular-nums">
              {toBanglaDigits(donors.length)}
              <span className="ml-1.5 text-sm font-medium text-slate-500">জন</span>
            </div>
          </div>
          <div className="p-6">
            <div className="text-xs font-medium text-slate-500">সক্রিয় রক্তের আবেদন</div>
            <div className="mt-2 font-display text-3xl font-bold text-slate-900 tabular-nums">
              {toBanglaDigits(activeRequests.length)}
              <span className="ml-1.5 text-sm font-medium text-slate-500">টি</span>
            </div>
          </div>
          <div className="p-6">
            <div className="text-xs font-medium text-slate-500">জরুরি SMS অ্যালার্ট</div>
            <div className="mt-2 font-display text-3xl font-bold text-red-700 tabular-nums">
              {toBanglaDigits(Math.max(urgentCount, broadcasts.length))}
              <span className="ml-1.5 text-sm font-medium text-slate-500">টি</span>
            </div>
          </div>
        </div>
      </section>

      {/* Live Inventory Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-slate-200">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
              রিয়েল-টাইম রক্তের মজুদ
            </h2>
            <p className="mt-2 text-sm sm:text-[15px] text-slate-600">
              সকল ৮টি গ্রুপের হালনাগাদ ব্যাগ সংখ্যা সরাসরি ডাটাবেস থেকে প্রদর্শিত।
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('inventory')}
            className="text-sm font-semibold text-red-700 hover:text-red-800 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>বিস্তারিত মজুদ দেখুন</span>
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-4">
          {BLOOD_GROUPS.map((group) => {
            const item = inventoryMap.get(group);
            const bags = item?.bagsAvailable ?? 0;
            const status = getStockStatus(bags, item?.thresholdLow ?? 10, item?.thresholdCritical ?? 4);
            const hasData = inventory.length > 0;
            const statusColor = !hasData
              ? 'text-slate-500'
              : status === 'critical'
              ? 'text-red-700'
              : status === 'low'
              ? 'text-amber-700'
              : 'text-emerald-700';
            const barColor = !hasData
              ? 'bg-slate-200'
              : status === 'critical'
              ? 'bg-red-600'
              : status === 'low'
              ? 'bg-amber-500'
              : 'bg-emerald-600';
            const fillPct = Math.min(100, Math.round((bags / 45) * 100));

            return (
              <button
                key={group}
                type="button"
                onClick={() => onNavigate('request', group)}
                className="group text-left bg-white border border-slate-200 hover:border-red-300 rounded-xl p-5 transition-colors cursor-pointer"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono text-2xl font-bold text-slate-900 group-hover:text-red-700 transition-colors">
                    {group}
                  </span>
                  <span className={`text-xs font-semibold ${statusColor}`}>
                    {inventoryLoading ? 'লোড হচ্ছে' : inventory.length === 0 ? 'তথ্য নেই' : getStockStatusLabelBn(status)}
                  </span>
                </div>
                <div className="mt-4 font-display text-2xl font-bold text-slate-900 tabular-nums">
                  {inventoryLoading ? '—' : toBanglaDigits(bags)}
                  <span className="ml-1 text-xs font-normal text-slate-500">ব্যাগ</span>
                </div>
                <div className="mt-3 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full ${barColor} transition-all duration-300`}
                    style={{ width: `${inventory.length === 0 ? 0 : fillPct}%` }}
                  />
                </div>
                <div className="mt-3 text-xs text-slate-500 group-hover:text-slate-700">
                  আবেদন করতে ক্লিক করুন
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Interactive Blood Compatibility Matrix */}
      <section className="bg-white border-y border-slate-200 py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-5">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
                রক্তের গ্রুপ সামঞ্জস্যতা যাচাই
              </h2>
              <p className="mt-2.5 text-[15px] text-slate-600 leading-relaxed">
                যেকোনো একটি গ্রুপ নির্বাচন করে জেনে নিন কাকে রক্ত দিতে পারবেন এবং কার কাছ থেকে রক্ত গ্রহণ করতে পারবেন।
              </p>

              <div
                className="mt-6 grid grid-cols-4 gap-2"
                role="tablist"
                aria-label="রক্তের গ্রুপ নির্বাচন করুন"
              >
                {BLOOD_GROUPS.map((group) => {
                  const active = selectedCompatGroup === group;
                  return (
                    <button
                      key={group}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedCompatGroup(group)}
                      className={`py-2.5 text-sm font-mono font-semibold rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-red-700 text-white border-red-700'
                          : 'bg-[#FAFAFA] text-slate-800 border-slate-200 hover:border-red-300'
                      }`}
                    >
                      {group}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6 lg:pt-2">
              <div className="p-6 rounded-xl border border-slate-200 bg-[#FAFAFA]">
                <div className="text-xs font-medium text-slate-500">
                  নির্বাচিত গ্রুপ: <span className="font-mono text-slate-900 font-semibold">{selectedCompatGroup}</span>
                </div>
                <h3 className="mt-2 font-display text-lg font-bold text-slate-900">
                  যাদের রক্ত দিতে পারবেন
                </h3>
                <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 font-mono text-lg font-semibold text-red-700 leading-relaxed">
                  {compat.canDonateTo.map((g) => (
                    <span key={g} className="whitespace-nowrap">{g}</span>
                  ))}
                </div>
                <p className="mt-3 text-xs text-slate-500">
                  মোট {toBanglaDigits(compat.canDonateTo.length)}টি গ্রুপে রক্তদান সম্ভব
                </p>
              </div>

              <div className="p-6 rounded-xl border border-slate-200 bg-[#FAFAFA]">
                <div className="text-xs font-medium text-slate-500">
                  নির্বাচিত গ্রুপ: <span className="font-mono text-slate-900 font-semibold">{selectedCompatGroup}</span>
                </div>
                <h3 className="mt-2 font-display text-lg font-bold text-slate-900">
                  যাদের কাছ থেকে নিতে পারবেন
                </h3>
                <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 font-mono text-lg font-semibold text-emerald-700 leading-relaxed">
                  {compat.canReceiveFrom.map((g) => (
                    <span key={g} className="whitespace-nowrap">{g}</span>
                  ))}
                </div>
                <p className="mt-3 text-xs text-slate-500">
                  মোট {toBanglaDigits(compat.canReceiveFrom.length)}টি গ্রুপ থেকে গ্রহণ সম্ভব
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Editorial Capabilities / Process */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 balance-text">
            কীভাবে রক্তসেবা কাজ করে
          </h2>
          <p className="mt-2.5 text-[15px] text-slate-600 leading-relaxed">
            রক্তদাতা নিবন্ধন থেকে শুরু করে হাসপাতাল পর্যন্ত নিরাপদ রক্ত পৌঁছানোর প্রতিটি ধাপ সহজ ও স্বচ্ছ।
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <article className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
            <div className="aspect-[4/3] w-full bg-slate-100 overflow-hidden">
              <SafeImage
                src="/src/assets/images/donor_community_1798176978736.jpg"
                alt="বিশ্ববিদ্যালয় ক্যাম্পাসে রক্তদাতা নিবন্ধন করছেন স্বেচ্ছাসেবীরা"
                fallbackTitle="স্বেচ্ছাসেবী রক্তদাতা নিবন্ধন"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 flex-1 flex flex-col">
              <h3 className="font-display text-xl font-bold text-slate-900">
                ০১. রক্তদাতা নিবন্ধন ও SMS অ্যালার্ট
              </h3>
              <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
                আপনার রক্তের গ্রুপ, জেলা ও সর্বশেষ রক্তদানের তারিখ দিয়ে একবার নিবন্ধন করুন। আপনার গ্রুপের জরুরি প্রয়োজন হলে তাৎক্ষণিক অ্যালার্ট পাবেন।
              </p>
            </div>
          </article>

          <div className="lg:col-span-6 flex flex-col gap-6">
            <article className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 sm:grid-cols-5 flex-1">
              <div className="sm:col-span-2 aspect-[4/3] sm:aspect-auto bg-slate-100 overflow-hidden">
                <SafeImage
                  src="/src/assets/images/blood_lab_storage_1798176979831.jpg"
                  alt="তাপমাত্রা নিয়ন্ত্রিত আধুনিক ব্লাড ব্যাংক সংরক্ষণ কক্ষ"
                  fallbackTitle="আধুনিক রক্ত সংরক্ষণ ল্যাব"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="sm:col-span-3 p-6 flex flex-col justify-center">
                <h3 className="font-display text-lg font-bold text-slate-900">
                  ০২. রিয়েল-টাইম মজুদ ও যাচাইকৃত রেকর্ড
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  প্রতিটি রক্তদান ও সরবরাহ অ্যাডমিন প্যানেল থেকে অনুমোদিত হওয়ায় সকল গ্রুপের ব্যাগ সংখ্যা সবসময় নির্ভুল থাকে।
                </p>
              </div>
            </article>

            <article className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 sm:grid-cols-5 flex-1">
              <div className="sm:col-span-2 aspect-[4/3] sm:aspect-auto bg-slate-100 overflow-hidden">
                <SafeImage
                  src="/src/assets/images/emergency_hospital_1798176979939.jpg"
                  alt="হাসপাতালের সমন্বয় ডেস্কে রক্ত পরিবহন প্রস্তুতি"
                  fallbackTitle="জরুরি হাসপাতাল সমন্বয়"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="sm:col-span-3 p-6 flex flex-col justify-center">
                <h3 className="font-display text-lg font-bold text-slate-900">
                  ০৩. দ্রুত হাসপাতালের সমন্বয়
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  অবস্থান, হাসপাতালের নাম, কত ব্যাগ প্রয়োজন এবং কারণ উল্লেখ করে আবেদন করলেই সংশ্লিষ্ট রক্তদাতা ও অ্যাডমিন দলের কাছে তথ্য পৌঁছে যায়।
                </p>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* Urgent Broadcasts Feed */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-8">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Bell className="w-5 h-5 text-red-700 shrink-0" aria-hidden="true" />
              <h2 className="font-display text-xl font-bold text-slate-900">
                সাম্প্রতিক জরুরি রক্তের অ্যালার্ট
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('request')}
              className="text-sm font-semibold text-red-700 hover:text-red-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              নতুন আবেদন জানান
            </button>
          </div>

          {broadcasts.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm text-slate-600">
                এই মুহূর্তে কোনো জরুরি অ্যালার্ট নেই। প্রয়োজনে রক্তের আবেদন পাতা থেকে নতুন জরুরি অনুরোধ পাঠান।
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200">
              {broadcasts.slice(0, 5).map((alert) => (
                <li key={alert.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                      <span className="font-mono font-bold text-sm text-red-700">{alert.bloodGroup}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-red-700">{getUrgencyLabelBn(alert.urgency)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{toBanglaDigits(alert.bagsNeeded)} ব্যাগ</span>
                      <span aria-hidden="true">·</span>
                      <span>{alert.district}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatTimestampBn(alert.createdAt)}</span>
                    </div>
                    <p className="mt-1 text-sm text-slate-800 leading-relaxed">{alert.message}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('donate', alert.bloodGroup)}
                    className="text-xs font-semibold text-red-700 hover:text-red-800 underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    সাড়া দিন
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
