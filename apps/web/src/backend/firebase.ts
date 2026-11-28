import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { ref, onValue, push, set, remove } from "firebase/database";
import { ref as storageRef, getDownloadURL } from "firebase/storage";
import {
  makeNonce,
  type Snapshot,
  type DeviceMeta,
  type Command,
  type LoggingSession,
  type FaultHistoryEntry,
  type ModuleFaultRow,
  type Vehicle,
} from "@d2/shared";
import { firebase } from "../firebase";
import type { AuthUser, CommandHandle, DiagBackend, Unsub } from "./types";

/**
 * v1 Firebase backend — RTDB-only (Auth + Realtime Database + Storage). Keeps the
 * whole real-time surface in one low-latency store and lets the Python connector use
 * a tiny REST client. Firestore can be layered in later for richer history queries.
 */
export class FirebaseBackend implements DiagBackend {
  readonly kind = "firebase" as const;
  private fb = firebase();

  onAuth(cb: (u: AuthUser | null) => void): Unsub {
    return onAuthStateChanged(this.fb.auth, (u) => cb(u ? { uid: u.uid, email: u.email } : null));
  }
  async signIn(email: string, password: string) {
    await signInWithEmailAndPassword(this.fb.auth, email, password);
  }
  async signUp(email: string, password: string) {
    await createUserWithEmailAndPassword(this.fb.auth, email, password);
  }
  async signOutUser() {
    await signOut(this.fb.auth);
  }

  subscribeDevices(uid: string, cb: (d: Array<DeviceMeta & { id: string }>) => void): Unsub {
    const metaUnsubs = new Map<string, Unsub>();
    const metas = new Map<string, DeviceMeta>();
    const names = new Map<string, string>();
    const emit = () =>
      cb(
        [...names.keys()].map((id) => ({
          id,
          ownerUid: uid,
          name: metas.get(id)?.name ?? names.get(id) ?? id,
          connectorVersion: metas.get(id)?.connectorVersion ?? "",
          online: metas.get(id)?.online ?? false,
          lastSeen: metas.get(id)?.lastSeen ?? 0,
        })),
      );
    const idxUnsub = onValue(ref(this.fb.rtdb, `users/${uid}/devices`), (snap) => {
      const val = (snap.val() as Record<string, { name?: string }> | null) ?? {};
      const seen = new Set(Object.keys(val));
      for (const id of Object.keys(val)) {
        names.set(id, val[id]?.name ?? id);
        if (!metaUnsubs.has(id)) {
          metaUnsubs.set(
            id,
            onValue(ref(this.fb.rtdb, `devices/${id}/meta`), (m) => {
              metas.set(id, (m.val() as DeviceMeta) ?? ({} as DeviceMeta));
              emit();
            }),
          );
        }
      }
      for (const id of [...names.keys()]) {
        if (!seen.has(id)) {
          names.delete(id);
          metaUnsubs.get(id)?.();
          metaUnsubs.delete(id);
          metas.delete(id);
        }
      }
      emit();
    });
    return () => {
      idxUnsub();
      metaUnsubs.forEach((u) => u());
    };
  }

  async createPairingCode(uid: string, deviceName: string): Promise<string> {
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    await set(ref(this.fb.rtdb, `pairingCodes/${code}`), {
      code,
      ownerUid: uid,
      deviceName,
      createdAt: Date.now(),
      expiresAt: Date.now() + 10 * 60_000,
    });
    return code;
  }

  subscribeLive(deviceId: string, cb: (s: Snapshot | null, m: DeviceMeta | null) => void): Unsub {
    let latestMeta: DeviceMeta | null = null;
    const uMeta = onValue(ref(this.fb.rtdb, `devices/${deviceId}/meta`), (m) => {
      latestMeta = (m.val() as DeviceMeta) ?? null;
    });
    const uLive = onValue(ref(this.fb.rtdb, `devices/${deviceId}/live`), (s) => {
      cb((s.val() as Snapshot) ?? null, latestMeta);
    });
    return () => {
      uMeta();
      uLive();
    };
  }

  async sendCommand(
    deviceId: string,
    uid: string,
    action: string,
    params?: Record<string, unknown>,
    opts?: { requireConfirm?: boolean },
  ): Promise<CommandHandle> {
    const cmdRef = push(ref(this.fb.rtdb, `commands/${deviceId}`));
    const cmd: Command = {
      action,
      params: params ?? {},
      issuedByUid: uid,
      ts: Date.now(),
      nonce: makeNonce(),
      status: "queued",
      requireConfirm: opts?.requireConfirm ?? false,
    };
    await set(cmdRef, cmd);
    return { deviceId, cmdId: cmdRef.key! };
  }

  watchCommand(handle: CommandHandle, cb: (c: Command) => void): Unsub {
    return onValue(ref(this.fb.rtdb, `commands/${handle.deviceId}/${handle.cmdId}`), (s) => {
      const v = s.val() as Command | null;
      if (v) cb({ ...v, id: handle.cmdId });
    });
  }

  async saveFaultHistory(uid: string, deviceId: string, report: ModuleFaultRow[]): Promise<void> {
    const entryRef = push(ref(this.fb.rtdb, `users/${uid}/faultHistory`));
    await set(entryRef, { deviceId, at: Date.now(), report });
  }
  subscribeFaultHistory(uid: string, cb: (e: FaultHistoryEntry[]) => void): Unsub {
    return onValue(ref(this.fb.rtdb, `users/${uid}/faultHistory`), (s) => {
      const val = (s.val() as Record<string, Omit<FaultHistoryEntry, "id">>) ?? {};
      cb(
        Object.entries(val)
          .map(([id, e]) => ({ id, ...e }))
          .sort((a, b) => b.at - a.at),
      );
    });
  }
  subscribeSessions(uid: string, cb: (s: LoggingSession[]) => void): Unsub {
    return onValue(ref(this.fb.rtdb, `users/${uid}/sessions`), (s) => {
      const val = (s.val() as Record<string, Omit<LoggingSession, "id">>) ?? {};
      cb(
        Object.entries(val)
          .map(([id, e]) => ({ id, ...e }))
          .sort((a, b) => b.startedAt - a.startedAt),
      );
    });
  }
  async getLogDownloadUrl(_uid: string, session: LoggingSession): Promise<string | null> {
    if (!session.storagePath) return null;
    try {
      return await getDownloadURL(storageRef(this.fb.storage, session.storagePath));
    } catch {
      return null;
    }
  }

  subscribeVehicles(uid: string, cb: (v: Vehicle[]) => void): Unsub {
    return onValue(ref(this.fb.rtdb, `users/${uid}/vehicles`), (s) => {
      const val = (s.val() as Record<string, Omit<Vehicle, "id">>) ?? {};
      cb(
        Object.entries(val)
          .map(([id, e]) => ({ id, ...e }))
          .sort((a, b) => a.createdAt - b.createdAt),
      );
    });
  }
  async saveVehicle(uid: string, vehicle: Vehicle): Promise<void> {
    const { id, ...data } = vehicle;
    data.createdAt = data.createdAt || Date.now();
    if (id) await set(ref(this.fb.rtdb, `users/${uid}/vehicles/${id}`), data);
    else await set(push(ref(this.fb.rtdb, `users/${uid}/vehicles`)), data);
  }
  async deleteVehicle(uid: string, vehicleId: string): Promise<void> {
    await remove(ref(this.fb.rtdb, `users/${uid}/vehicles/${vehicleId}`));
  }
}
