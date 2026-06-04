import { create } from "zustand";

type MetisState = {
  selectedProjectId: string | null;
  setSelectedProjectId: (value: string | null) => void;
};

export const useMetisStore = create<MetisState>((set) => ({
  selectedProjectId: null,
  setSelectedProjectId: (value) => set({ selectedProjectId: value }),
}));
