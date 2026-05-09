import { create } from 'zustand'

export type ViewMode = 'home' | 'grid' | 'single' | 'orphanRaw' | 'history' | 'settings'

interface ViewState {
  mode: ViewMode
  singleViewIndex: number | null
  gridColumns: number
  setMode: (mode: ViewMode) => void
  setSingleViewIndex: (index: number | null) => void
  setGridColumns: (columns: number) => void
}

export const useViewStore = create<ViewState>((set) => ({
  mode: 'home',
  singleViewIndex: null,
  gridColumns: 5,
  setMode: (mode) => set({ mode }),
  setSingleViewIndex: (singleViewIndex) => set({ singleViewIndex }),
  setGridColumns: (gridColumns) => set({ gridColumns })
}))
