import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { setServiceUnavailableHandler } from '../lib/api.js';

interface ServiceStatusValue {
  unavailable: boolean;
}

const ServiceStatusContext = createContext<ServiceStatusValue>({ unavailable: false });

export function ServiceStatusProvider({ children }: { children: ReactNode }) {
  const [unavailable, setUnavailable] = useState(false);
  const cleanup = useMemo(() => setServiceUnavailableHandler(setUnavailable), []);
  useEffect(() => cleanup, [cleanup]);

  return <ServiceStatusContext.Provider value={{ unavailable }}>{children}</ServiceStatusContext.Provider>;
}

export function useServiceStatus(): ServiceStatusValue {
  return useContext(ServiceStatusContext);
}

export function ServiceUnavailableBanner() {
  const { unavailable } = useServiceStatus();
  if (!unavailable) return null;

  return (
    <div
      className="border-b border-amber-300 bg-amber-50 px-6 py-3 text-sm text-amber-900"
      role="alert"
    >
      <div className="mx-auto max-w-6xl">
        Some services are temporarily unavailable. You can keep working, and actions will retry when the connection is restored.
      </div>
    </div>
  );
}
