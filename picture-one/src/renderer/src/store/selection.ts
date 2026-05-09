import { create } from 'zustand'

interface SelectionState {
  selectedJpgIds: Set<number>
  lastClickedId: number | null
  toggle: (id: number) => void
  setOnly: (id: number) => void
  selectRange: (toId: number, allIds: number[]) => void
  selectAll: (allIds: number[]) => void
  clear: () => void
  has: (id: number) => boolean
  count: () => number
}

export const useSelectionStore = create<SelectionState>((set, get) => ({
  selectedJpgIds: new Set<number>(),
  lastClickedId: null,
  toggle: (id) =>
    set((state) => {
      const next = new Set(state.selectedJpgIds)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return { selectedJpgIds: next, lastClickedId: id }
    }),
  setOnly: (id) => set({ selectedJpgIds: new Set([id]), lastClickedId: id }),
  selectRange: (toId, allIds) =>
    set((state) => {
      const from = state.lastClickedId ?? toId
      const fromIndex = allIds.indexOf(from)
      const toIndex = allIds.indexOf(toId)
      if (fromIndex < 0 || toIndex < 0)
        return { selectedJpgIds: new Set([toId]), lastClickedId: toId }
      const [start, end] = [Math.min(fromIndex, toIndex), Math.max(fromIndex, toIndex)]
      const next = new Set(state.selectedJpgIds)
      for (const id of allIds.slice(start, end + 1)) next.add(id)
      return { selectedJpgIds: next, lastClickedId: toId }
    }),
  selectAll: (allIds) =>
    set({ selectedJpgIds: new Set(allIds), lastClickedId: allIds.at(-1) ?? null }),
  clear: () => set({ selectedJpgIds: new Set(), lastClickedId: null }),
  has: (id) => get().selectedJpgIds.has(id),
  count: () => get().selectedJpgIds.size
}))
