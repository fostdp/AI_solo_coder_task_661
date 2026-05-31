import type { PeakParameters } from './types'

export interface PeakAnalyzerConfig {
  minPeakHeight: number
  minHistoryLength: number
  peakHeightThreshold: number
}

const DEFAULT_CONFIG: PeakAnalyzerConfig = {
  minPeakHeight: 0.005,
  minHistoryLength: 10,
  peakHeightThreshold: 0.5,
}

export class PeakAnalyzer {
  private config: PeakAnalyzerConfig

  constructor(config?: Partial<PeakAnalyzerConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config }
  }

  analyzePeaks(
    history: Array<{ time: number; values: number[] }>,
    numProteins: number,
  ): PeakParameters[] {
    const results: PeakParameters[] = []

    for (let p = 0; p < numProteins; p++) {
      const peakData = this.findPeakCharacteristics(history, p)
      results.push(
        peakData || {
          retentionTime: 0,
          peakHeight: 0,
          peakWidth: 0,
          peakArea: 0,
          asymmetry: 1.0,
          plates: 0,
        },
      )
    }

    return results
  }

  calculateResolution(peakParams: PeakParameters[]): number {
    const validPeaks = peakParams.filter((p) => p.retentionTime > 0 && p.peakWidth > 0)

    if (validPeaks.length >= 2) {
      const sortedPeaks = [...validPeaks].sort((a, b) => a.retentionTime - b.retentionTime)

      const t1 = sortedPeaks[0].retentionTime
      const t2 = sortedPeaks[1].retentionTime
      const w1 = sortedPeaks[0].peakWidth
      const w2 = sortedPeaks[1].peakWidth

      if (w1 + w2 > 0) {
        return (2 * Math.abs(t2 - t1)) / (w1 + w2)
      }
    }

    return 0
  }

  calculateFlowDependentPeakWidth(
    basePeakWidth: number,
    flowRate: number,
    referenceFlowRate: number = 1.0,
  ): number {
    const scalingFactor = Math.sqrt(flowRate / referenceFlowRate)
    return basePeakWidth * scalingFactor
  }

  private findPeakCharacteristics(
    history: Array<{ time: number; values: number[] }>,
    proteinIndex: number,
  ): PeakParameters | null {
    if (history.length < this.config.minHistoryLength) return null

    let maxHeight = 0
    let peakIndex = -1

    for (let i = 0; i < history.length; i++) {
      const val = history[i].values[proteinIndex]
      if (val > maxHeight) {
        maxHeight = val
        peakIndex = i
      }
    }

    if (peakIndex < 0 || maxHeight < this.config.minPeakHeight) return null

    const halfMax = maxHeight * this.config.peakHeightThreshold
    const tenPercentMax = maxHeight * 0.1

    let leftHalfIdx = peakIndex
    while (leftHalfIdx > 0 && history[leftHalfIdx].values[proteinIndex] > halfMax) {
      leftHalfIdx--
    }

    let rightHalfIdx = peakIndex
    while (
      rightHalfIdx < history.length - 1 &&
      history[rightHalfIdx].values[proteinIndex] > halfMax
    ) {
      rightHalfIdx++
    }

    if (rightHalfIdx - leftHalfIdx < 2) return null

    let leftTenIdx = peakIndex
    while (leftTenIdx > 0 && history[leftTenIdx].values[proteinIndex] > tenPercentMax) {
      leftTenIdx--
    }

    let rightTenIdx = peakIndex
    while (
      rightTenIdx < history.length - 1 &&
      history[rightTenIdx].values[proteinIndex] > tenPercentMax
    ) {
      rightTenIdx++
    }

    const peakWidth = history[rightHalfIdx].time - history[leftHalfIdx].time

    const leftWidth = history[peakIndex].time - history[leftTenIdx].time
    const rightWidth = history[rightTenIdx].time - history[peakIndex].time
    const asymmetry = rightWidth > 0 ? rightWidth / leftWidth : 1.0

    let peakArea = 0
    for (
      let i = Math.max(0, leftHalfIdx - 5);
      i < Math.min(history.length - 1, rightHalfIdx + 5);
      i++
    ) {
      const dt = history[i + 1].time - history[i].time
      const avgVal =
        (history[i].values[proteinIndex] + history[i + 1].values[proteinIndex]) / 2
      peakArea += avgVal * dt
    }

    const retentionTime = history[peakIndex].time
    const plates = peakWidth > 0 ? 5.54 * Math.pow(retentionTime / peakWidth, 2) : 0

    return {
      retentionTime,
      peakHeight: maxHeight,
      peakWidth: Math.max(peakWidth, 0.01),
      peakArea,
      asymmetry,
      plates,
    }
  }
}

export const defaultPeakAnalyzer = new PeakAnalyzer()
