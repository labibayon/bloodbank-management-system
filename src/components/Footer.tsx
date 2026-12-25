import type { AppPage } from '../types/bloodBank';

interface FooterProps {
  onNavigate: (page: AppPage) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  const go = (page: AppPage) => {
    onNavigate(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="bg-slate-950 text-slate-300 border-t border-slate-800 mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 md:grid-cols-12 gap-10">
        <div className="md:col-span-5">
          <div className="font-display text-2xl font-bold text-white">রক্তসেবা</div>
          <p className="mt-3 text-sm text-slate-400 leading-relaxed max-w-sm">
            নিরাপদ রক্তদান, রিয়েল-টাইম রক্তের মজুদ এবং জরুরি মুহূর্তে রক্তদাতা ও গ্রহীতার দ্রুত সংযোগের জন্য একটি আধুনিক ডিজিটাল ব্লাড ব্যাংক প্ল্যাটফর্ম।
          </p>
          <p className="mt-4 text-xs text-slate-400">
            জরুরি রক্তের প্রয়োজনে জাতীয় জরুরি সেবা: <span className="font-mono text-white tabular-nums">৯৯৯</span>
          </p>
        </div>

        <div className="md:col-span-3">
          <h3 className="text-sm font-semibold text-white mb-4">দ্রুত লিংক</h3>
          <ul className="space-y-2.5 text-sm">
            <li>
              <button type="button" onClick={() => go('home')} className="hover:text-white transition-colors cursor-pointer">
                হোম
              </button>
            </li>
            <li>
              <button type="button" onClick={() => go('inventory')} className="hover:text-white transition-colors cursor-pointer">
                রক্তের মজুদ
              </button>
            </li>
            <li>
              <button type="button" onClick={() => go('request')} className="hover:text-white transition-colors cursor-pointer">
                রক্তের আবেদন
              </button>
            </li>
            <li>
              <button type="button" onClick={() => go('donate')} className="hover:text-white transition-colors cursor-pointer">
                রক্তদাতা নিবন্ধন
              </button>
            </li>
          </ul>
        </div>

        <div className="md:col-span-4">
          <h3 className="text-sm font-semibold text-white mb-4">সদস্য ও নিরাপত্তা</h3>
          <ul className="space-y-2.5 text-sm text-slate-400">
            <li>
              <button type="button" onClick={() => go('dashboard')} className="hover:text-white transition-colors cursor-pointer">
                ডোনেশন হিস্ট্রি ড্যাশবোর্ড
              </button>
            </li>
            <li>
              <button type="button" onClick={() => go('admin')} className="hover:text-white transition-colors cursor-pointer">
                অ্যাডমিন কন্ট্রোল প্যানেল
              </button>
            </li>
            <li className="pt-2 text-xs leading-relaxed text-slate-400">
              সকল ব্যক্তিগত ফোন নম্বর ও ইমেইল কঠোরভাবে সুরক্ষিত এবং শুধুমাত্র মালিক ও অনুমোদিত অ্যাডমিনের কাছে দৃশ্যমান।
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
          <span>© ২০২৬ রক্তসেবা। সর্বস্বত্ব সংরক্ষিত।</span>
          <span>নিরাপদ ও স্বেচ্ছায় রক্তদান উৎসাহিত করি</span>
        </div>
      </div>
    </footer>
  );
}
