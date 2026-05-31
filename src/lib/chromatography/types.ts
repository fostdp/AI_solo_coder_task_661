export interface Protein {
  name: string
  color: string
  kA: number
  molecularWeight: number
}

export interface ColumnParameters {
  length: number
  particleSize: number
  radius: number
  porosity: number
  numGridPoints: number
}

export interface FlowParameters {
  flowRate: number
  linearVelocity: number
}

export interface GradientParameters {
  start: number
  end: number
  duration: number
}

export interface SimulationParameters {
  column: ColumnParameters
  flow: FlowParameters
  gradient: GradientParameters
  proteins: Protein[]
}

export interface PeakParameters {
  retentionTime: number
  peakHeight: number
  peakWidth: number
  peakArea: number
  asymmetry: number
  plates: number
}

export interface SimulationState {
  concentrations: number[][]
  boundConcentrations: number[][]
  time: number
  currentGradient: number
  resolution: number
  breakthrough: number[]
  breakthroughHistory: Array<{ time: number; values: number[] }>
  peakParameters: PeakParameters[]
  overloadFactor: number
  theoreticalPlates: number
  HETP: number
  peakBroadening: PeakBroadeningInfo
}

export interface PeakBroadeningInfo {
  eddyDiffusion: number
  molecularDiffusion: number
  massTransferContribution: number
  totalHETP: number
  flowRate: number
}

export interface SpatialDerivatives {
  dCdx: number
  d2Cdx2: number
}

export interface VanDeemterResult {
  HETP: number
  axialDispersion: number
  plates: number
  A: number
  B: number
  C: number
}
