export interface AdsorptionIsotherm {
  name: string
  calculateEquilibrium(
    liquidConcentration: number,
    KD: number,
    proteinIndex?: number,
  ): number
  getMaxCapacity(): number
}

export class LangmuirIsotherm implements AdsorptionIsotherm {
  name = 'Langmuir'
  readonly qMax: number

  constructor(qMax: number = 0.3) {
    this.qMax = qMax
  }

  calculateEquilibrium(
    liquidConcentration: number,
    KD: number,
  ): number {
    if (liquidConcentration <= 0) return 0
    return (this.qMax * KD * liquidConcentration) / (1 + KD * liquidConcentration)
  }

  getMaxCapacity(): number {
    return this.qMax
  }
}

export class LinearIsotherm implements AdsorptionIsotherm {
  name = 'Linear'
  readonly partitionCoefficient: number

  constructor(partitionCoefficient: number = 1.0) {
    this.partitionCoefficient = partitionCoefficient
  }

  calculateEquilibrium(
    liquidConcentration: number,
    KD: number,
  ): number {
    return KD * liquidConcentration * this.partitionCoefficient
  }

  getMaxCapacity(): number {
    return Infinity
  }
}

export class FreundlichIsotherm implements AdsorptionIsotherm {
  name = 'Freundlich'
  readonly kF: number
  readonly n: number

  constructor(kF: number = 0.5, n: number = 1.5) {
    this.kF = kF
    this.n = n
  }

  calculateEquilibrium(
    liquidConcentration: number,
  ): number {
    if (liquidConcentration <= 0) return 0
    return this.kF * Math.pow(liquidConcentration, 1 / this.n)
  }

  getMaxCapacity(): number {
    return Infinity
  }
}
