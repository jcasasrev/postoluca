import { create } from 'zustand';
import { db } from '../data/db';

interface ConnectionState {
  online: boolean;
  pending: number;
  setOnline(online: boolean): void;
  refreshPending(): Promise<void>;
}

export const useConnection = create<ConnectionState>((set) => ({
  online: true,
  pending: 0,
  setOnline: (online) => set({ online }),
  async refreshPending() {
    const pending = await db.outbox.where('status').anyOf('pending', 'rejected').count();
    set({ pending });
  }
}));
