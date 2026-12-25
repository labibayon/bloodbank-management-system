import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Search } from 'lucide-react';
import {
  BANGLADESH_DISTRICTS,
  BLOOD_GROUPS,
  type AppPage,
  type BloodGroup,
  type DonorProfile,
  type InventoryItem,
  type StockStatus,
} from '../types/bloodBank';
import {
  calculateDonationEligibility,
  formatDateBn,
  getStockStatus,
  getStockStatusLabelBn,
  toBanglaDigits,
} from '../utils/bloodBank';

interface InventoryPageProps {
  inventory: InventoryItem[];
  inventoryLoading: boolean;
  donors: DonorProfile[];
  onNavigate: (page: AppPage, presetGroup?: BloodGroup) => void;
}

type StatusFilter = 'all' | StockStatus;

export function InventoryPage({
  inventory,
  inventoryLoading,
  donors,
  onNavigate,
}: InventoryPageProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [donorGroupFilter, setDonorGroupFilter] = useState<BloodGroup | 'all'>('all');
  const [donorDistrictFilter, setDonorDistrictFilter] = useState<string>('all');
  const [donorQuery, setDonorQuery] = useState('');

  const fullInventory = useMemo(() => {
    const map = new Map<BloodGroup, InventoryItem>();
    inventory.forEach((item) => map.set(item.bloodGroup, item));
    return BLOOD_GROUPS.map((group) => {
      const existing = map.get(group);
      const bags = existing?.bagsAvailable ?? 0;
      const low = existing?.thresholdLow ?? 10;
      const crit = existing?.thresholdCritical ?? 4;
      const status = getStockStatus(bags, low, crit);
      return {
        bloodGroup: group,
        bagsAvailable: bags,
        thresholdLow: low,
        thresholdCritical: crit,
        status,
        hasRecord: Boolean(existing),
      };
    });
  }, [inventory]);

  const filteredInventory = useMemo(() => {
    if (statusFilter === 'all') return fullInventory;
    return fullInventory.filter((item) => item.status === statusFilter);
  }, [fullInventory, statusFilter]);

  const filteredDonors = useMemo(() => {
    const q = donorQuery.trim().toLowerCase();
    return donors.filter((d) => {
      if (donorGroupFilter !== 'all' && d.bloodGroup !== donorGroupFilter) return false;
      if (donorDistrictFilter !== 'all' && d.district !== donorDistrictFilter) return false;
      if (q && !`${d.name} ${d.area} ${d.district}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [donors, donorGroupFilter, donorDistrictFilter, donorQuery]);

  const totalBags = fullInventory.reduce((s, x) => s + x.bagsAvailable, 0);
  const criticalGroups = fullInventory.filter((x) => x.hasRecord && x.status === 'critical').length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900">
            রিয়েল-টাইম রক্তের মজুদ ও রক্তদাতা তালিকা
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            প্রতিটি গ্রুপের বর্তমান মজুদ, সংকটাপন্ন অবস্থান এবং নিবন্ধিত রক্তদাতাদের জেলা ভিত্তিক তালিকা।
          </p>
        </div>
        <div className="flex items-center gap-6 text-sm text-slate-600 tabular-nums shrink-0">
          <span>
            মোট মজুদ: <strong className="text-slate-900">{toBanglaDigits(totalBags)} ব্যাগ</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            সংকটাপন্ন গ্রুপ: <strong className="text-red-700">{toBanglaDigits(criticalGroups)} টি</strong>
          </span>
        </div>
      </div>

      {/* Inventory Chart + Filterable Table */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="font-display text-lg font-bold text-slate-900">গ্রুপভিত্তিক মজুদ চিত্র</h2>
          <p className="mt-1 text-xs text-slate-500">
            লাল: সংকটাপন্ন · হলুদ: কম মজুদ · সবুজ: পর্যাপ্ত
          </p>
          <div className="mt-6 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={fullInventory} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="bloodGroup"
                  tick={{ fill: '#334155', fontSize: 12, fontFamily: 'JetBrains Mono' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  domain={inventory.length === 0 ? [0, 10] : [0, 'auto']}
                  allowDecimals={false}
                />
                <Tooltip
                  cursor={{ fill: '#F8FAFC' }}
                  formatter={(value) => [`${toBanglaDigits(Number(value))} ব্যাগ`, 'মজুদ']}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '13px',
                  }}
                />
                <Bar dataKey="bagsAvailable" radius={[6, 6, 0, 0]} maxBarSize={36}>
                  {fullInventory.map((entry) => (
                    <Cell
                      key={entry.bloodGroup}
                      fill={
                        !entry.hasRecord
                          ? '#CBD5E1'
                          : entry.status === 'critical'
                          ? '#B91C1C'
                          : entry.status === 'low'
                          ? '#D97706'
                          : '#15803D'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold text-slate-900">মজুদ বিবরণী</h2>
            <div
              className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
              role="group"
              aria-label="মজুদের অবস্থা অনুযায়ী ফিল্টার"
            >
              {(
                [
                  { id: 'all', label: 'সকল' },
                  { id: 'sufficient', label: 'পর্যাপ্ত' },
                  { id: 'low', label: 'কম' },
                  { id: 'critical', label: 'সংকটাপন্ন' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    statusFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 text-left text-xs font-semibold text-slate-500 border-b border-slate-200">
                  <th className="px-6 py-3">গ্রুপ</th>
                  <th className="px-4 py-3 text-right">ব্যাগ সংখ্যা</th>
                  <th className="px-4 py-3">অবস্থা</th>
                  <th className="px-6 py-3 text-right">কার্যক্রম</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {inventoryLoading ? (
                  <tr>
                    <td colSpan={4} className="px-6 py-10 text-center text-slate-500">
                      মজুদ লোড হচ্ছে...
                    </td>
                  </tr>
                ) : filteredInventory.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-6 py-10 text-center text-slate-500">
                      নির্বাচিত অবস্থায় কোনো রক্তের গ্রুপ পাওয়া যায়নি।
                    </td>
                  </tr>
                ) : (
                  filteredInventory.map((item) => {
                    const color =
                      !item.hasRecord
                        ? 'text-slate-500'
                        : item.status === 'critical'
                        ? 'text-red-700'
                        : item.status === 'low'
                        ? 'text-amber-700'
                        : 'text-emerald-700';
                    return (
                      <tr key={item.bloodGroup} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-6 py-3.5 font-mono font-bold text-slate-900">
                          {item.bloodGroup}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {toBanglaDigits(item.bagsAvailable)} ব্যাগ
                        </td>
                        <td className={`px-4 py-3.5 text-xs font-semibold ${color}`}>
                          {item.hasRecord ? getStockStatusLabelBn(item.status) : 'অ্যাডমিন সেটআপ বাকি'}
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => onNavigate('request', item.bloodGroup)}
                            className="text-xs font-semibold text-red-700 hover:text-red-800 underline underline-offset-4 cursor-pointer whitespace-nowrap"
                          >
                            আবেদন করুন
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          {!inventoryLoading && inventory.length === 0 && (
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 text-xs text-slate-600">
              ডাটাবেসে এখনো প্রাথমিক মজুদ যোগ করা হয়নি। অ্যাডমিন প্যানেল থেকে &ldquo;নমুনা তথ্য যোগ করুন&rdquo; বাটনে ক্লিক করে অথবা প্রতিটি গ্রুপের ব্যাগ সংখ্যা নির্ধারণ করে শুরু করুন।
            </div>
          )}
        </div>
      </section>

      {/* Public-Safe Donor Directory */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              নিবন্ধিত রক্তদাতা ডিরেক্টরি
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              গোপনীয়তা সুরক্ষার জন্য ফোন নম্বর ও ইমেইল প্রকাশ্য তালিকায় প্রদর্শিত হয় না; অ্যাডমিন ও জরুরি অ্যালার্টের মাধ্যমে যোগাযোগ করা হয়।
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="relative">
              <span className="sr-only">রক্তদাতা খুঁজুন</span>
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={donorQuery}
                onChange={(e) => setDonorQuery(e.target.value)}
                placeholder="নাম বা এলাকা..."
                className="pl-9 pr-3 py-2 text-sm bg-[#FAFAFA] border border-slate-200 rounded-lg focus:outline-none focus:border-red-600 w-52"
              />
            </label>

            <label>
              <span className="sr-only">রক্তের গ্রুপ ফিল্টার</span>
              <select
                value={donorGroupFilter}
                onChange={(e) => setDonorGroupFilter(e.target.value as BloodGroup | 'all')}
                className="px-3 py-2 text-sm bg-[#FAFAFA] border border-slate-200 rounded-lg focus:outline-none focus:border-red-600"
              >
                <option value="all">সকল গ্রুপ</option>
                {BLOOD_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span className="sr-only">জেলা ফিল্টার</span>
              <select
                value={donorDistrictFilter}
                onChange={(e) => setDonorDistrictFilter(e.target.value)}
                className="px-3 py-2 text-sm bg-[#FAFAFA] border border-slate-200 rounded-lg focus:outline-none focus:border-red-600"
              >
                <option value="all">সকল জেলা</option>
                {BANGLADESH_DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {filteredDonors.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm text-slate-600">
              {donors.length === 0
                ? 'এখনো কোনো রক্তদাতা নিবন্ধিত হননি।'
                : 'আপনার ফিল্টারের সাথে মিলছে এমন কোনো রক্তদাতা পাওয়া যায়নি।'}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('donate')}
              className="mt-4 px-5 py-2 text-sm font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg transition-colors cursor-pointer"
            >
              প্রথম রক্তদাতা হিসেবে নিবন্ধন করুন
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 text-left text-xs font-semibold text-slate-500 border-b border-slate-200">
                  <th className="px-6 py-3">রক্তদাতা</th>
                  <th className="px-4 py-3">বয়স</th>
                  <th className="px-4 py-3">গ্রুপ</th>
                  <th className="px-4 py-3">অবস্থান</th>
                  <th className="px-4 py-3">সর্বশেষ রক্তদান</th>
                  <th className="px-4 py-3 text-right">মোট দান</th>
                  <th className="px-6 py-3">উপলব্ধতা</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredDonors.map((donor) => {
                  const elig = calculateDonationEligibility(donor.lastDonationDate);
                  return (
                    <tr key={donor.uid} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-6 py-3.5 font-medium text-slate-900">{donor.name}</td>
                      <td className="px-4 py-3.5 text-slate-600 tabular-nums">
                        {donor.age ? `${toBanglaDigits(donor.age)} বছর` : '—'}
                      </td>
                      <td className="px-4 py-3.5 font-mono font-bold text-red-700">{donor.bloodGroup}</td>
                      <td className="px-4 py-3.5 text-slate-600">
                        {donor.area}, {donor.district}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600 tabular-nums">
                        {donor.lastDonationDate ? formatDateBn(donor.lastDonationDate) : 'নতুন রক্তদাতা'}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-800">
                        {toBanglaDigits(donor.totalDonations)} বার
                      </td>
                      <td className="px-6 py-3.5 text-xs font-semibold">
                        {donor.available && elig.eligible ? (
                          <span className="text-emerald-700">রক্তদানে প্রস্তুত</span>
                        ) : !donor.available ? (
                          <span className="text-slate-500">সাময়িক অনুপলব্ধ</span>
                        ) : (
                          <span className="text-amber-700">বিরতিতে ({toBanglaDigits(elig.daysRemaining)} দিন)</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
