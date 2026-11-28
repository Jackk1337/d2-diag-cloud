import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { getBackend } from "./backend";
import type { AuthUser, DeviceMeta, DiagBackend, Vehicle } from "./backend/types";

interface AppState {
  backend: DiagBackend;
  user: AuthUser | null;
  authReady: boolean;
  devices: Array<DeviceMeta & { id: string }>;
  activeDeviceId: string | null;
  setActiveDeviceId: (id: string | null) => void;
  vehicles: Vehicle[];
  activeVehicleId: string | null;
  setActiveVehicleId: (id: string | null) => void;
}

const AV_KEY = "d2-active-vehicle";

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const backend = useMemo(() => getBackend(), []);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [devices, setDevices] = useState<Array<DeviceMeta & { id: string }>>([]);
  const [activeDeviceId, setActiveDeviceId] = useState<string | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [activeVehicleId, setActiveVehicleIdState] = useState<string | null>(
    () => localStorage.getItem(AV_KEY),
  );
  const touched = useRef(false);

  useEffect(() => backend.onAuth((u) => {
    setUser(u);
    setAuthReady(true);
  }), [backend]);

  useEffect(() => {
    if (!user) {
      setVehicles([]);
      return;
    }
    return backend.subscribeVehicles(user.uid, (vs) => {
      setVehicles(vs);
      setActiveVehicleIdState((cur) => (cur && vs.some((v) => v.id === cur) ? cur : vs[0]?.id ?? null));
    });
  }, [backend, user]);

  useEffect(() => {
    if (!user) {
      setDevices([]);
      return;
    }
    return backend.subscribeDevices(user.uid, (d) => {
      setDevices(d);
      // auto-select the first device once
      setActiveDeviceId((cur) => {
        if (cur && d.some((x) => x.id === cur)) return cur;
        if (!touched.current && d[0]) return d[0].id;
        return cur;
      });
    });
  }, [backend, user]);

  const value: AppState = {
    backend,
    user,
    authReady,
    devices,
    activeDeviceId,
    setActiveDeviceId: (id) => {
      touched.current = true;
      setActiveDeviceId(id);
    },
    vehicles,
    activeVehicleId,
    setActiveVehicleId: (id) => {
      setActiveVehicleIdState(id);
      if (id) localStorage.setItem(AV_KEY, id);
      else localStorage.removeItem(AV_KEY);
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp must be used within AppProvider");
  return v;
}
