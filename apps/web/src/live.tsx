import { createContext, useContext, type ReactNode } from "react";
import { useApp } from "./state";
import { useDeviceLive, type LiveState } from "./hooks";

const Ctx = createContext<LiveState | null>(null);

/** Subscribes once to the active device's live stream and shares it with all sections. */
export function LiveProvider({ children }: { children: ReactNode }) {
  const { activeDeviceId } = useApp();
  const live = useDeviceLive(activeDeviceId);
  return <Ctx.Provider value={live}>{children}</Ctx.Provider>;
}

export function useLive(): LiveState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useLive must be used within LiveProvider");
  return v;
}
