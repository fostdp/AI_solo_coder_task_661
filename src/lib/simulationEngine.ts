import {
  ChromatographySystem,
  LangmuirIsotherm,
  LDFMassTransfer,
  VanDeemterDispersion,
  PeakAnalyzer,
  defaultPeakAnalyzer,
} from './chromatography'
import type {
  Protein,
  PeakParameters,
  SimulationParameters,
  SimulationState,
  GradientParameters,
  InletCondition,
} from './chromatography'

export interface SimulationParams {
  flowRate: number
  gradientStart: number
  gradientEnd: number
  gradientDuration: number
  columnLength: number
  particleSize: number
}

export type { Protein, PeakParameters, SimulationState }

export const PROTEINS: Protein[] = [
  { name: 'Protein A', color: '#ef4444', kA: 0.8, molecularWeight: 25000 },
  { name: 'Protein B', color: '#3b82f6', kA: 1.5, molecularWeight: 45000 },
  { name: 'Protein C', color: '#22c55e', kA: 2.5, molecularWeight: 65000 },
  { name: 'Protein D', color: '#f59e0b', kA: 3.8, molecularWeight: 150000 },
]

const NUM_GRID_POINTS = 50
const POROSITY = 0.4
export const Q_MAX = 0.3

const EDDY_DIFFUSION_COEFF = 2.0
const MOLECULAR_DIFFUSION = 1e-5
const MASS_TRANSFER_RESISTANCE = 0.05

function createDefaultSystem(): ChromatographySystem {
  return new ChromatographySystem({
    column: {
      length: 10,
      particleSize: 10,
      radius: 0.5,
      porosity: POROSITY,
      numGridPoints: NUM_GRID_POINTS,
    },
    proteins: PROTEINS,
    adsorptionIsotherm: new LangmuirIsotherm(Q_MAX),
    massTransfer: new LDFMassTransfer(MASS_TRANSFER_RESISTANCE * 2),
    axialDispersion: new VanDeemterDispersion(
      EDDY_DIFFUSION_COEFF,
      MOLECULAR_DIFFUSION,
      MASS_TRANSFER_RESISTANCE,
    ),
    peakAnalyzer: new PeakAnalyzer({ minPeakHeight: 0.005 }),
  })
}

let defaultSystem = createDefaultSystem()

export function createInitialState(): SimulationState {
  return defaultSystem.createInitialState()
}

export function calculateGradient(
  params: SimulationParams,
  time: number,
): number {
  const gradientParams: GradientParameters = {
    start: params.gradientStart,
    end: params.gradientEnd,
    duration: params.gradientDuration,
  }
  return defaultSystem.calculateGradient(gradientParams, time)
}

export function calculateVanDeemter(
  linearVelocity: number,
  particleSize: number,
  columnLength: number,
): { HETP: number; axialDispersion: number; plates: number } {
  const tempSystem = new ChromatographySystem({
    column: {
      length: columnLength,
      particleSize,
      radius: 0.5,
      porosity: POROSITY,
      numGridPoints: NUM_GRID_POINTS,
    },
    proteins: PROTEINS,
  })
  const result = tempSystem.calculateVanDeemter(linearVelocity)
  return {
    HETP: result.HETP,
    axialDispersion: result.axialDispersion,
    plates: result.plates,
  }
}

export function calculateOverloadFactor(
  concentrations: number[][],
  boundConcentrations: number[][],
): number {
  return defaultSystem.calculateOverloadFactor(concentrations, boundConcentrations)
}

function paramsToGradient(params: SimulationParams): GradientParameters {
  return {
    start: params.gradientStart,
    end: params.gradientEnd,
    duration: params.gradientDuration,
  }
}

function getInletCondition(time: number): InletCondition {
  return {
    injectionTime: 1.0,
    concentration: 1.0,
    time,
  }
}

export function simulationStep(
  params: SimulationParams,
  state: SimulationState,
  timeStep: number = 0.01,
): SimulationState {
  defaultSystem = new ChromatographySystem({
    column: {
      length: params.columnLength,
      particleSize: params.particleSize,
      radius: 0.5,
      porosity: POROSITY,
      numGridPoints: NUM_GRID_POINTS,
    },
    proteins: PROTEINS,
    adsorptionIsotherm: new LangmuirIsotherm(Q_MAX),
    massTransfer: new LDFMassTransfer(MASS_TRANSFER_RESISTANCE * 2),
    axialDispersion: new VanDeemterDispersion(
      EDDY_DIFFUSION_COEFF,
      MOLECULAR_DIFFUSION,
      MASS_TRANSFER_RESISTANCE,
    ),
    peakAnalyzer: new PeakAnalyzer({ minPeakHeight: 0.005 }),
  })

  const gradientParams = paramsToGradient(params)
  const inletCondition = getInletCondition(state.time)

  return defaultSystem.step(state, params.flowRate, gradientParams, inletCondition, timeStep)
}

export function getDefaultParams(): SimulationParams {
  return {
    flowRate: 1.0,
    gradientStart: 0.1,
    gradientEnd: 1.0,
    gradientDuration: 10,
    columnLength: 10,
    particleSize: 10,
  }
}

export {
  ChromatographySystem,
  LangmuirIsotherm,
  LDFMassTransfer,
  VanDeemterDispersion,
  PeakAnalyzer,
  defaultPeakAnalyzer,
}

export type {
  GradientParameters,
  InletCondition,
}
