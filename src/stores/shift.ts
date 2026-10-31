import { create } from 'zustand';
import { repos } from '../data/repositories';
import type { Shift } from '../data/types';
import { activeBranchKey } from './company';

interface ShiftState {
  shift: Shift | null;
  load(companyId: string): Promise<void>;
  save(shift: Shift): Promise<void>;
}

export const useShift = create<ShiftState>((set) => ({
  shift: null,
  async load(companyId) {
    set({ shift: (await repos.shift.get(companyId, activeBranchKey())) ?? null });
  },
  async save(shift) {
    await repos.shift.save(shift);
    set({ shift });
  }
}));
