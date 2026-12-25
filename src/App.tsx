import { useEffect, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { AdminPage } from './components/AdminPage';
import { DashboardPage } from './components/DashboardPage';
import { DonorRegisterPage } from './components/DonorRegisterPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { InventoryPage } from './components/InventoryPage';
import { LandingPage } from './components/LandingPage';
import { RequestBloodPage } from './components/RequestBloodPage';
import { AuthProvider, useAuth } from './context/AuthContext';
import { db, handleFirestoreError, OperationType } from './lib/firebase';
import type {
  AppPage,
  BloodGroup,
  BloodRequest,
  DonorProfile,
  InventoryItem,
  UrgentBroadcast,
} from './types/bloodBank';

const VALID_PAGES: AppPage[] = ['home', 'inventory', 'request', 'donate', 'dashboard', 'admin'];

function getInitialPage(): AppPage {
  if (typeof window === 'undefined') return 'home';
  const param = new URLSearchParams(window.location.search).get('page') as AppPage | null;
  return param && VALID_PAGES.includes(param) ? param : 'home';
}

function BloodBankApp() {
  const { authError } = useAuth();
  const [page, setPage] = useState<AppPage>(getInitialPage);
  const [presetGroup, setPresetGroup] = useState<BloodGroup | ''>('');

  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [inventoryLoading, setInventoryLoading] = useState(true);
  const [donors, setDonors] = useState<DonorProfile[]>([]);
  const [requests, setRequests] = useState<BloodRequest[]>([]);
  const [broadcasts, setBroadcasts] = useState<UrgentBroadcast[]>([]);

  useEffect(() => {
    const unsubInventory = onSnapshot(
      query(collection(db, 'inventory'), limit(16)),
      (snap) => {
        setInventory(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<InventoryItem, 'id'>),
          })),
        );
        setInventoryLoading(false);
      },
      (error) => {
        setInventoryLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'inventory');
      },
    );

    const unsubDonors = onSnapshot(
      query(collection(db, 'donors'), limit(100)),
      (snap) => {
        setDonors(snap.docs.map((d) => d.data() as DonorProfile));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'donors');
      },
    );

    const unsubRequests = onSnapshot(
      query(collection(db, 'requests'), orderBy('createdAt', 'desc'), limit(60)),
      (snap) => {
        setRequests(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<BloodRequest, 'id'>),
          })),
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'requests');
      },
    );

    const unsubBroadcasts = onSnapshot(
      query(collection(db, 'broadcasts'), orderBy('createdAt', 'desc'), limit(25)),
      (snap) => {
        setBroadcasts(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<UrgentBroadcast, 'id'>),
          })),
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'broadcasts');
      },
    );

    return () => {
      unsubInventory();
      unsubDonors();
      unsubRequests();
      unsubBroadcasts();
    };
  }, []);

  const handleNavigate = (nextPage: AppPage, group?: BloodGroup) => {
    setPresetGroup(group ?? '');
    setPage(nextPage);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (nextPage === 'home') {
        url.searchParams.delete('page');
      } else {
        url.searchParams.set('page', nextPage);
      }
      window.history.replaceState({}, '', url.toString());
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-slate-900">
      <Header currentPage={page} onNavigate={(next) => handleNavigate(next)} />

      {authError && (
        <div
          className="bg-red-50 border-b border-red-200 px-4 py-2.5 text-center text-xs sm:text-sm text-red-900"
          role="alert"
        >
          {authError}
        </div>
      )}

      <main className="flex-1">
        {page === 'home' && (
          <LandingPage
            inventory={inventory}
            inventoryLoading={inventoryLoading}
            donors={donors}
            requests={requests}
            broadcasts={broadcasts}
            onNavigate={handleNavigate}
          />
        )}
        {page === 'inventory' && (
          <InventoryPage
            inventory={inventory}
            inventoryLoading={inventoryLoading}
            donors={donors}
            onNavigate={handleNavigate}
          />
        )}
        {page === 'request' && (
          <RequestBloodPage
            key={presetGroup || 'request'}
            presetGroup={presetGroup}
            requests={requests}
            donors={donors}
            onNavigate={handleNavigate}
          />
        )}
        {page === 'donate' && (
          <DonorRegisterPage
            key={presetGroup || 'donate'}
            presetGroup={presetGroup}
            donors={donors}
          />
        )}
        {page === 'dashboard' && (
          <DashboardPage
            requests={requests}
            donors={donors}
            broadcasts={broadcasts}
            onNavigate={(next) => handleNavigate(next)}
          />
        )}
        {page === 'admin' && (
          <AdminPage
            inventory={inventory}
            requests={requests}
            donors={donors}
          />
        )}
      </main>

      <Footer onNavigate={(next) => handleNavigate(next)} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BloodBankApp />
      </AuthProvider>
    </ErrorBoundary>
  );
}
