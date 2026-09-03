import { create } from "zustand";

type MetisState = {
  selectedProjectId: string | null;
  isPresentationMode: boolean;
  setSelectedProjectId: (value: string | null) => void;
  setPresentationMode: (value: boolean) => void;
};

export const useMetisStore = create<MetisState>((set) => ({
  selectedProjectId: null,
  isPresentationMode: false,
  setSelectedProjectId: (value) => set({ selectedProjectId: value }),
  setPresentationMode: (value) => set({ isPresentationMode: value }),
}));
