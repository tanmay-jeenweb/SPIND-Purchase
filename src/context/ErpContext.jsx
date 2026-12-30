import { createContext, useContext, useEffect, useState } from 'react';
import { loadDb, subscribeDb } from '../services/storage/db';
import { setCurrentRole } from '../services/repositories/masterRepo';
import { ROLES } from '../data/seedData';

const ErpContext = createContext(null);

export function ErpProvider({ children }) {
  const [db, setDb] = useState(() => loadDb());

  useEffect(() => {
    const unsub = subscribeDb((next) => setDb({ ...next }));
    return unsub;
  }, []);

  const currentRoleId = db?.settings?.current_role || 'admin';
  const currentRole = ROLES.find((r) => r.id === currentRoleId) || ROLES[0];

  const switchRole = (roleId) => {
    setCurrentRole(roleId);
  };

  const refresh = () => setDb({ ...loadDb() });

  return (
    <ErpContext.Provider value={{ db, currentRole, currentRoleId, switchRole, refresh }}>
      {children}
    </ErpContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useErp() {
  const ctx = useContext(ErpContext);
  if (!ctx) throw new Error('useErp must be used inside ErpProvider');
  return ctx;
}
