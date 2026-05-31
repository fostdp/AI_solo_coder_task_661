import type { VanDeemterResult, PeakBroadeningInfo } from './types'

export interface AxialDispersion {
  name: string
  calculateDispersion(
    linearVelocity: number,
    particleSize: number,
    columnLength: number,
  ): { axialDispersion: number; vanDeemter: VanDeemterResult }
  calculatePeakBroadening(
    linearVelocity: number,
    particleSize: number,
    flowRate: number,
  ): PeakBroadeningInfo
}

export class VanDeemterDispersion implements AxialDispersion {
  name = 'Van Deemter'
  readonly eddyDiffusionCoeff: number
  readonly molecularDiffusion: number
  readonly massTransferResistance: number

  constructor(
    eddyDiffusionCoeff: number = 2.0,
    molecularDiffusion: number = 1e-5,
    massTransferResistance: number = 0.05,
  ) {
    this.eddyDiffusionCoeff = eddyDiffusionCoeff
    this.molecularDiffusion = molecularDiffusion
    this.massTransferResistance = massTransferResistance
  }

  calculateDispersion(
    linearVelocity: number,
    particleSize: number,
    columnLength: number,
  ): { axialDispersion: number; vanDeemter: VanDeemterResult } {
    const dp = particleSize / 10000

    const A = this.eddyDiffusionCoeff * dp
    const B = 2 * this.molecularDiffusion
    const C = (this.massTransferResistance * dp * dp) / this.molecularDiffusion

    const HETP = A + B / Math.max(linearVelocity, 0.001) + C * linearVelocity
    const plates = columnLength / Math.max(HETP, 0.001)
    const axialDispersion = (HETP * linearVelocity) / 2

    return {
      axialDispersion,
      vanDeemter: { HETP, axialDispersion, plates, A, B, C },
    }
  }

  calculatePeakBroadening(
    linearVelocity: number,
    particleSize: number,
    flowRate: number,
  ): PeakBroadeningInfo {
    const dp = particleSize / 10000

    const A = this.eddyDiffusionCoeff * dp
    const B = 2 * this.molecularDiffusion
    const C = (this.massTransferResistance * dp * dp) / this.molecularDiffusion

    const HETP = A + B / Math.max(linearVelocity, 0.001) + C * linearVelocity

    return {
      eddyDiffusion: A,
      molecularDiffusion: B / Math.max(linearVelocity, 0.001),
      massTransferContribution: C * linearVelocity,
      totalHETP: HETP,
      flowRate,
    }
  }
}

export class ConstantDispersion implements AxialDispersion {
  name = 'Constant'
  readonly dispersionCoefficient: number

  constructor(dispersionCoefficient: number = 0.001) {
    this.dispersionCoefficient = dispersionCoefficient
  }

  calculateDispersion(
    linearVelocity: number,
    particleSize: number,
    columnLength: number,
  ): { axialDispersion: number; vanDeemter: VanDeemterResult } {
    const axialDispersion = this.dispersionCoefficient * linearVelocity * columnLength
    const HETP = (2 * axialDispersion) / Math.max(linearVelocity, 0.001)
    const plates = columnLength / Math.max(HETP, 0.001)

    return {
      axialDispersion,
      vanDeemter: {
        HETP,
        axialDispersion,
        plates,
        A: 0,
        B: 0,
        C: 0,
      },
    }
  }

  calculatePeakBroadening(
    linearVelocity: number,
    particleSize: number,
    flowRate: number,
  ): PeakBroadeningInfo {
    const result = this.calculateDispersion(linearVelocity, particleSize, 10)

    return {
      eddyDiffusion: 0,
      molecularDiffusion: 0,
      massTransferContribution: 0,
      totalHETP: result.vanDeemter.HETP,
      flowRate,
    }
  }
}
