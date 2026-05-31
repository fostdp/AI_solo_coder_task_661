import type { ColumnParameters } from './types'

export interface MassTransfer {
  name: string
  calculateRate(
    boundConcentration: number,
    equilibriumConcentration: number,
    linearVelocity: number,
    particleSize: number,
  ): number
  getCoefficient(linearVelocity: number, particleSize: number): number
}

export class LDFMassTransfer implements MassTransfer {
  name = 'Linear Driving Force'
  readonly baseCoefficient: number

  constructor(baseCoefficient: number = 0.1) {
    this.baseCoefficient = baseCoefficient
  }

  getCoefficient(linearVelocity: number, particleSize: number): number {
    const particleSizeCm = particleSize / 10
    return this.baseCoefficient * Math.pow(linearVelocity, 0.5) / Math.pow(particleSizeCm, 0.5)
  }

  calculateRate(
    boundConcentration: number,
    equilibriumConcentration: number,
    linearVelocity: number,
    particleSize: number,
  ): number {
    const kL = this.getCoefficient(linearVelocity, particleSize)
    return kL * (equilibriumConcentration - boundConcentration)
  }
}

export class FilmDiffusionMassTransfer implements MassTransfer {
  name = 'Film Diffusion'
  readonly shermanNumber: number
  readonly diffusivity: number

  constructor(shermanNumber: number = 2.0, diffusivity: number = 1e-5) {
    this.shermanNumber = shermanNumber
    this.diffusivity = diffusivity
  }

  getCoefficient(linearVelocity: number, particleSize: number): number {
    const particleSizeCm = particleSize / 10000
    const kf = (this.shermanNumber * this.diffusivity) / particleSizeCm
    const a = 6 * (1 - 0.4) / particleSizeCm
    return kf * a
  }

  calculateRate(
    boundConcentration: number,
    equilibriumConcentration: number,
    linearVelocity: number,
    particleSize: number,
  ): number {
    const kf = this.getCoefficient(linearVelocity, particleSize)
    return kf * (equilibriumConcentration - boundConcentration)
  }
}

export class PoreDiffusionMassTransfer implements MassTransfer {
  name = 'Pore Diffusion'
  readonly poreDiffusivity: number
  readonly porosity: number

  constructor(poreDiffusivity: number = 1e-6, porosity: number = 0.4) {
    this.poreDiffusivity = poreDiffusivity
    this.porosity = porosity
  }

  getCoefficient(linearVelocity: number, particleSize: number): number {
    const particleSizeCm = particleSize / 10000
    const kp = (15 * this.poreDiffusivity * this.porosity) / Math.pow(particleSizeCm, 2)
    return kp
  }

  calculateRate(
    boundConcentration: number,
    equilibriumConcentration: number,
    linearVelocity: number,
    particleSize: number,
  ): number {
    const kp = this.getCoefficient(linearVelocity, particleSize)
    return kp * (equilibriumConcentration - boundConcentration)
  }
}
