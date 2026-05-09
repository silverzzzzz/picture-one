import { create } from 'zustand'
import type { OperationProgress } from '../../../shared/types'

interface OperationState {
  progress: OperationProgress | null
  isOperating: boolean
  setProgress: (progress: OperationProgress | null) => void
  setIsOperating: (isOperating: boolean) => void
}

export const useOperationStore = create<OperationState>((set) => ({
  progress: null,
  isOperating: false,
  setProgress: (progress) => set({ progress }),
  setIsOperating: (isOperating) => set({ isOperating })
}))
