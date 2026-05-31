import type {
  Protein,
  ColumnParameters,
  GradientParameters,
  SimulationState,
  SpatialDerivatives,
  PeakBroadeningInfo,
  VanDeemterResult,
} from './types'
import type { AdsorptionIsotherm } from './AdsorptionIsotherm'
import type { MassTransfer } from './MassTransfer'
import type { AxialDispersion } from './AxialDispersion'
import { PeakAnalyzer } from './PeakAnalyzer'
import { LangmuirIsotherm } from './AdsorptionIsotherm'
import { LDFMassTransfer } from './MassTransfer'
import { VanDeemterDispersion } from './AxialDispersion'

export interface SystemConfig {
  column: ColumnParameters
  proteins: Protein[]
  adsorptionIsotherm?: AdsorptionIsotherm
  massTransfer?: MassTransfer
  axialDispersion?: AxialDispersion
  peakAnalyzer?: PeakAnalyzer
}

export interface InletCondition {
  injectionTime: number
  concentration: number
  time: number
}

export class ChromatographySystem {
  readonly column: ColumnParameters
  readonly proteins: Protein[]
  readonly adsorptionIsotherm: AdsorptionIsotherm
  readonly massTransfer: MassTransfer
  readonly axialDispersion: AxialDispersion
  readonly peakAnalyzer: PeakAnalyzer

  constructor(config: SystemConfig) {
    this.column = config.column
    this.proteins = config.proteins
    this.adsorptionIsotherm = config.adsorptionIsotherm || new LangmuirIsotherm()
    this.massTransfer = config.massTransfer || new LDFMassTransfer()
    this.axialDispersion = config.axialDispersion || new VanDeemterDispersion()
    this.peakAnalyzer = config.peakAnalyzer || new PeakAnalyzer()
  }

  createInitialState(): SimulationState {
    const numProteins = this.proteins.length
    const concentrations = Array(numProteins)
      .fill(null)
      .map(() => Array(this.column.numGridPoints).fill(0))
    const boundConcentrations = Array(numProteins)
      .fill(null)
      .map(() => Array(this.column.numGridPoints).fill(0))

    const peakParameters = Array(numProteins)
      .fill(null)
      .map(() => ({
        retentionTime: 0,
        peakHeight: 0,
        peakWidth: 0,
        peakArea: 0,
        asymmetry: 1.0,
        plates: 0,
      }))

    return {
      concentrations,
      boundConcentrations,
      time: 0,
      currentGradient: 0,
      resolution: 0,
      breakthrough: Array(numProteins).fill(0),
      breakthroughHistory: [],
      peakParameters,
      overloadFactor: 0,
      theoreticalPlates: 0,
      HETP: 0,
      peakBroadening: {
        eddyDiffusion: 0,
        molecularDiffusion: 0,
        massTransferContribution: 0,
        totalHETP: 0,
        flowRate: 0,
      },
    }
  }

  calculateGradient(gradientParams: GradientParameters, time: number): number {
    const normalizedTime = Math.min(time / gradientParams.duration, 1)
    return gradientParams.start + (gradientParams.end - gradientParams.start) * normalizedTime
  }

  calculateLinearVelocity(flowRate: number): number {
    const crossSectionalArea = Math.PI * this.column.radius * this.column.radius
    return flowRate / crossSectionalArea
  }

  calculateVanDeemter(
    linearVelocity: number,
  ): { HETP: number; axialDispersion: number; plates: number; vanDeemter: VanDeemterResult } {
    const result = this.axialDispersion.calculateDispersion(
      linearVelocity,
      this.column.particleSize,
      this.column.length,
    )
    return {
      HETP: result.vanDeemter.HETP,
      axialDispersion: result.axialDispersion,
      plates: result.vanDeemter.plates,
      vanDeemter: result.vanDeemter,
    }
  }

  calculatePeakBroadening(linearVelocity: number, flowRate: number): PeakBroadeningInfo {
    return this.axialDispersion.calculatePeakBroadening(
      linearVelocity,
      this.column.particleSize,
      flowRate,
    )
  }

  calculateKD(currentGradient: number, kA: number): number {
    return Math.exp(2.3 * (currentGradient - kA))
  }

  calculateOverloadFactor(
    concentrations: number[][],
    boundConcentrations: number[][],
  ): number {
    let totalBound = 0
    let maxCapacity = 0
    const qMax = this.adsorptionIsotherm.getMaxCapacity()

    for (let p = 0; p < this.proteins.length; p++) {
      for (let i = 0; i < this.column.numGridPoints; i++) {
        totalBound += boundConcentrations[p][i]
        if (isFinite(qMax)) {
          maxCapacity += qMax
        } else {
          maxCapacity += boundConcentrations[p][i] * 1.1 + 0.001
        }
      }
    }

    return totalBound / Math.max(maxCapacity, 0.001)
  }

  calculateSpatialDerivatives(
    concentrations: number[],
    index: number,
    dx: number,
    inletConc: number,
  ): SpatialDerivatives {
    const c = concentrations[index]
    let dCdx: number
    let d2Cdx2: number

    if (index === 0) {
      dCdx = (concentrations[index + 1] - c) / dx
      d2Cdx2 = (concentrations[index + 1] - 2 * c + inletConc) / (dx * dx)
    } else if (index === this.column.numGridPoints - 1) {
      dCdx = (c - concentrations[index - 1]) / dx
      d2Cdx2 = (c - 2 * c + concentrations[index - 1]) / (dx * dx)
    } else {
      dCdx = (concentrations[index + 1] - concentrations[index - 1]) / (2 * dx)
      d2Cdx2 =
        (concentrations[index + 1] - 2 * c + concentrations[index - 1]) / (dx * dx)
    }

    return { dCdx, d2Cdx2 }
  }

  step(
    state: SimulationState,
    flowRate: number,
    gradientParams: GradientParameters,
    inletCondition: InletCondition,
    timeStep: number = 0.01,
  ): SimulationState {
    const { concentrations, boundConcentrations, time, breakthroughHistory } = state
    const numProteins = this.proteins.length

    const newConcentrations = concentrations.map((row) => [...row])
    const newBoundConcentrations = boundConcentrations.map((row) => [...row])

    const linearVelocity = this.calculateLinearVelocity(flowRate)
    const { HETP, axialDispersion, plates } = this.calculateVanDeemter(linearVelocity)
    const peakBroadening = this.calculatePeakBroadening(linearVelocity, flowRate)

    const currentGradient = this.calculateGradient(gradientParams, time)

    const dx = this.column.length / this.column.numGridPoints
    const dt = Math.min(timeStep, dx / Math.max(linearVelocity, 0.01))

    const inletConc = time < inletCondition.injectionTime ? inletCondition.concentration : 0.0

    for (let p = 0; p < numProteins; p++) {
      const kA = this.proteins[p].kA
      const KD = this.calculateKD(currentGradient, kA)

      for (let i = 0; i < this.column.numGridPoints; i++) {
        const c = concentrations[p][i]
        const q = boundConcentrations[p][i]

        const qStar = this.adsorptionIsotherm.calculateEquilibrium(c, KD, p)

        const adsorptionRate = this.massTransfer.calculateRate(
          q,
          qStar,
          linearVelocity,
          this.column.particleSize,
        )

        newBoundConcentrations[p][i] = q + adsorptionRate * dt

        const { dCdx, d2Cdx2 } = this.calculateSpatialDerivatives(
          concentrations[p],
          i,
          dx,
          inletConc,
        )

        const dCdt =
          -linearVelocity * dCdx +
          axialDispersion * d2Cdx2 -
          ((1 - this.column.porosity) / this.column.porosity) * adsorptionRate

        if (i === 0) {
          newConcentrations[p][i] = Math.max(0, inletConc + dCdt * dt)
        } else {
          newConcentrations[p][i] = Math.max(0, c + dCdt * dt)
        }
      }
    }

    const breakthrough = newConcentrations.map((row) => row[this.column.numGridPoints - 1])

    const newHistory = [...breakthroughHistory, { time: time + dt, values: [...breakthrough] }]
    if (newHistory.length > 500) {
      newHistory.shift()
    }

    const peakParameters = this.peakAnalyzer.analyzePeaks(newHistory, numProteins)
    const resolution = this.peakAnalyzer.calculateResolution(peakParameters)
    const overloadFactor = this.calculateOverloadFactor(newConcentrations, newBoundConcentrations)

    return {
      concentrations: newConcentrations,
      boundConcentrations: newBoundConcentrations,
      time: time + dt,
      currentGradient,
      resolution,
      breakthrough,
      breakthroughHistory: newHistory,
      peakParameters,
      overloadFactor,
      theoreticalPlates: plates,
      HETP,
      peakBroadening,
    }
  }

  getQMax(): number {
    return this.adsorptionIsotherm.getMaxCapacity()
  }
}
