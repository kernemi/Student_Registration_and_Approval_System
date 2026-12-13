import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { setServiceUnavailableHandler } from '../lib/api.js';

interface ServiceStatusValue {
  unavailable: boolean;
}

const ServiceStatusContext = createContext<ServiceStatusValue>({ unavailable: false });

export function ServiceStatusProvider({ children }: { children: ReactNode }) {
  const [unavailable, setUnavailable] = useState(false);

  // Register during render, not in an effect: child effects (the session
  // restore in AuthProvider) can issue a request before a parent effect runs,
  // and that first response must still raise the banner.
  const cleanup = useMemo(() => setServiceUnavailableHandler(setUnavailable), []);
  useEffect(() => cleanup, [cleanup]);

  return (
    <ServiceStatusContext.Provider value={{ unavailable }}>
      {children}
    </ServiceStatusContext.Provider>
  );
}

export function useServiceStatus(): ServiceStatusValue {
  return useContext(ServiceStatusContext);
}

export function ServiceUnavailableBanner() {
  const { unavailable } = useServiceStatus();
  if (!unavailable) return null;

  return (
    <div
      className="border-b border-amber-500 bg-amber-100 px-6 py-2.5 text-sm text-amber-900"
      role="alert"
    >
      Some services are temporarily unavailable. Anything that needs them will
      retry automatically when they come back — the portal keeps running.
    </div>
  );
}
