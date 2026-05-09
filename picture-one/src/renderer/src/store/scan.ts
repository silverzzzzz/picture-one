import { create } from 'zustand'
import type { Scan, ScanProgress } from '../../../shared/types'

interface ScanState {
  currentScan: Scan | null
  progress: ScanProgress | null
  isScanning: boolean
  setScan: (scan: Scan | null) => void
  setProgress: (progress: ScanProgress | null) => void
  setIsScanning: (isScanning: boolean) => void
}

export const useScanStore = create<ScanState>((set) => ({
  currentScan: null,
  progress: null,
  isScanning: false,
  setScan: (currentScan) => set({ currentScan }),
  setProgress: (progress) => set({ progress }),
  setIsScanning: (isScanning) => set({ isScanning })
}))
