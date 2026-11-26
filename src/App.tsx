import { useEffect, useState } from 'react';
import { demoStore } from './services/demoStore';
import type { DemoDatabaseState, UserAccount } from './types/domain';
import { AuthScreen } from './components/AuthScreen';
import { CustomerApp } from './interfaces/CustomerApp';
import { SupplierAdminDashboard } from './interfaces/SupplierAdminDashboard';
import { DeliveryStaffApp } from './interfaces/DeliveryStaffApp';

const SESSION_USER_KEY = 'organise_water_session_user_id';

export function App() {
  const [db, setDb] = useState<DemoDatabaseState>(() => demoStore.getState());
  const [currentUserId, setCurrentUserId] = useState<string | null>(() => {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage.getItem(SESSION_USER_KEY);
    }
    return null;
  });

  useEffect(() => {
    return demoStore.subscribe((nextState) => {
      setDb(nextState);
    });
  }, []);

  const currentUser: UserAccount | undefined = currentUserId
    ? db.users.find((u) => u.id === currentUserId)
    : undefined;

  const handleAuthenticated = (user: UserAccount) => {
    setCurrentUserId(user.id);
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(SESSION_USER_KEY, user.id);
    }
  };

  const handleLogout = () => {
    setCurrentUserId(null);
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(SESSION_USER_KEY);
    }
  };

  if (!currentUser) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  switch (currentUser.role) {
    case 'CUSTOMER':
      return <CustomerApp user={currentUser} db={db} onLogout={handleLogout} />;
    case 'SUPPLIER_ADMIN':
      return <SupplierAdminDashboard user={currentUser} db={db} onLogout={handleLogout} />;
    case 'DELIVERY_STAFF':
      return <DeliveryStaffApp user={currentUser} db={db} onLogout={handleLogout} />;
  }
}

export default App;
