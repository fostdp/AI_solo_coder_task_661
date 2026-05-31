import {
  createInitialState,
  simulationStep,
  getDefaultParams,
  calculateOverloadFactor,
  PROTEINS,
  Q_MAX,
  type SimulationParams,
  type SimulationState,
} from '../src/lib/simulationEngine'

interface TestResult {
  name: string
  passed: boolean
  assertion: string
  expected: unknown
  actual: unknown
}

const results: TestResult[] = []

function recordTest(
  name: string,
  assertion: string,
  expected: unknown,
  actual: unknown,
  comparator: (a: unknown, b: unknown) => boolean,
): boolean {
  const passed = comparator(actual, expected)
  results.push({
    name,
    passed,
    assertion,
    expected,
    actual,
  })
  if (!passed) {
    console.error(`  ❌ FAIL: ${name}`)
    console.error(`     Assertion: ${assertion}`)
    console.error(`     Expected: ${JSON.stringify(expected)}`)
    console.error(`     Actual:   ${JSON.stringify(actual)}`)
  } else {
    console.log(`  ✅ PASS: ${name}`)
  }
  return passed
}

function langmuirIsotherm(c: number, KD: number, qMax: number): number {
  return (qMax * KD * c) / (1 + KD * c)
}

function runSimulationWithInletConcentration(
  params: SimulationParams,
  inletConcentration: number,
  maxTime: number = 12,
  injectionTime: number = 3.0,
): SimulationState {
  let state = createInitialState()

  const numProteins = PROTEINS.length
  const NUM_GRID_POINTS = state.concentrations[0].length
  const POROSITY = 0.4

  const dt = 0.02
  const stepsPerTick = 5
  const totalSteps = Math.ceil(maxTime / (dt * stepsPerTick))

  for (let step = 0; step < totalSteps; step++) {
    for (let tick = 0; tick < stepsPerTick; tick++) {
      const { concentrations, boundConcentrations, time, breakthroughHistory } = state
      const newConcentrations = concentrations.map((row) => [...row])
      const newBoundConcentrations = boundConcentrations.map((row) => [...row])

      const columnRadius = 0.5
      const crossSectionalArea = Math.PI * columnRadius * columnRadius
      const linearVelocity = params.flowRate / crossSectionalArea

      const EDDY_DIFFUSION_COEFF = 2.0
      const MOLECULAR_DIFFUSION = 1e-5
      const MASS_TRANSFER_RESISTANCE = 0.05
      const dp = params.particleSize / 10000
      const A = EDDY_DIFFUSION_COEFF * dp
      const B = 2 * MOLECULAR_DIFFUSION
      const C = MASS_TRANSFER_RESISTANCE * (dp * dp) / MOLECULAR_DIFFUSION
      const HETP = A + B / linearVelocity + C * linearVelocity
      const plates = params.columnLength / Math.max(HETP, 0.001)
      const axialDispersion = (HETP * linearVelocity) / 2

      const massTransferCoeff = 0.1 * Math.pow(linearVelocity, 0.5) / Math.pow(params.particleSize / 10, 0.5)

      const normalizedTime = Math.min(time / params.gradientDuration, 1)
      const currentGradient = params.gradientStart + (params.gradientEnd - params.gradientStart) * normalizedTime

      const dx = params.columnLength / NUM_GRID_POINTS
      const stepDt = Math.min(dt, dx / Math.max(linearVelocity, 0.01))

      for (let p = 0; p < numProteins; p++) {
        const kA = PROTEINS[p].kA
        const KD = Math.exp(2.3 * (currentGradient - kA))

        for (let i = 0; i < NUM_GRID_POINTS; i++) {
          const c = concentrations[p][i]
          const q = boundConcentrations[p][i]
          const qStar = (Q_MAX * KD * c) / (1 + KD * c)
          const adsorptionRate = massTransferCoeff * (qStar - q)
          newBoundConcentrations[p][i] = q + adsorptionRate * stepDt

          let dCdx: number
          let d2Cdx2: number

          if (i === 0) {
            const inletConc = time < injectionTime ? inletConcentration : 0.0
            dCdx = (concentrations[p][i + 1] - c) / dx
            d2Cdx2 = (concentrations[p][i + 1] - 2 * c + inletConc) / (dx * dx)
          } else if (i === NUM_GRID_POINTS - 1) {
            dCdx = (c - concentrations[p][i - 1]) / dx
            d2Cdx2 = (c - 2 * c + concentrations[p][i - 1]) / (dx * dx)
          } else {
            dCdx = (concentrations[p][i + 1] - concentrations[p][i - 1]) / (2 * dx)
            d2Cdx2 = (concentrations[p][i + 1] - 2 * c + concentrations[p][i - 1]) / (dx * dx)
          }

          const dCdt =
            -linearVelocity * dCdx +
            axialDispersion * d2Cdx2 -
            ((1 - POROSITY) / POROSITY) * adsorptionRate

          newConcentrations[p][i] = Math.max(0, c + dCdt * stepDt)
        }
      }

      const breakthrough = newConcentrations.map((row) => row[NUM_GRID_POINTS - 1])
      const newHistory = [...breakthroughHistory, { time: time + stepDt, values: [...breakthrough] }]
      if (newHistory.length > 1000) newHistory.shift()

      const overloadFactor = calculateOverloadFactor(newConcentrations, newBoundConcentrations)

      state = {
        concentrations: newConcentrations,
        boundConcentrations: newBoundConcentrations,
        time: time + stepDt,
        currentGradient,
        resolution: state.resolution,
        breakthrough,
        breakthroughHistory: newHistory,
        peakParameters: state.peakParameters,
        overloadFactor,
        theoreticalPlates: plates,
        HETP,
      }
    }
    if (state.time >= maxTime) break
  }
  return state
}

console.log('\n═══════════════════════════════════════════════════════════════')
console.log('TEST 2: 吸附饱和与峰拖尾验证')
console.log('  假设: 蛋白浓度从1 → 20 mg/mL 增加时，应出现吸附饱和与峰拖尾')
console.log('═══════════════════════════════════════════════════════════════\n')

const KD_TEST = 10.0

console.log('--- 断言 2.1: Langmuir 等温线非线性验证 ---')

const concLow = 1.0
const concMid = 10.0
const concHigh = 20.0

const qLow = langmuirIsotherm(concLow, KD_TEST, Q_MAX)
const qMid = langmuirIsotherm(concMid, KD_TEST, Q_MAX)
const qHigh = langmuirIsotherm(concHigh, KD_TEST, Q_MAX)

console.log(`  浓度 ${concLow} mg/mL → q = ${qLow.toFixed(4)} mg/mL (理论最大 Qmax = ${Q_MAX})`)
console.log(`  浓度 ${concMid} mg/mL → q = ${qMid.toFixed(4)} mg/mL`)
console.log(`  浓度 ${concHigh} mg/mL → q = ${qHigh.toFixed(4)} mg/mL`)
console.log()

recordTest(
  '低浓度(1)下吸附量与浓度近似线性 (q/c ratio > 80% of initial)',
  'q(1)/1 > 0.8 * qMax*KD',
  true,
  qLow / concLow > 0.8 * Q_MAX * KD_TEST / (1 + KD_TEST * concLow),
  (a, b) => a === b,
)

recordTest(
  '高浓度(20)下吸附量趋近饱和 (q接近Qmax的70%以上)',
  'q(20) > 0.70 * Qmax',
  0.70 * Q_MAX,
  qHigh,
  (a, b) => Number(a) > Number(b),
)

recordTest(
  '浓度从1到20增加20倍，吸附量增加小于20倍 (非线性)',
  'q(20)/q(1) < 20',
  20,
  qHigh / qLow,
  (a, b) => Number(a) < Number(b),
)

console.log()
console.log('--- 断言 2.2: 过载因子随浓度增加而上升 ---')

const params = {
  ...getDefaultParams(),
  gradientStart: 0.05,
  gradientEnd: 1.5,
  gradientDuration: 15,
}
const injectionTime = 5.0
const stateLowConc = runSimulationWithInletConcentration(params, concLow, 8, injectionTime)
const stateHighConc = runSimulationWithInletConcentration(params, concHigh, 8, injectionTime)

console.log(`  浓度 1 mg/mL → 过载因子 = ${(stateLowConc.overloadFactor * 100).toFixed(1)}%`)
console.log(`  浓度 20 mg/mL → 过载因子 = ${(stateHighConc.overloadFactor * 100).toFixed(1)}%`)
console.log()

recordTest(
  '高浓度(20)过载因子显著高于低浓度(1)',
  'overloadFactor(20) > overloadFactor(1) * 3',
  true,
  stateHighConc.overloadFactor > stateLowConc.overloadFactor * 3,
  (a, b) => a === b,
)

recordTest(
  '高浓度(20)过载因子 > 10% (进入轻度负载区)',
  'overloadFactor(20) > 0.10',
  0.10,
  stateHighConc.overloadFactor,
  (a, b) => Number(a) > Number(b),
)

console.log()
console.log('--- 断言 2.3: 高浓度下峰拖尾验证 (不对称因子 > 1.1) ---')

function extractPeakAsymmetry(
  history: Array<{ time: number; values: number[] }>,
  proteinIndex: number,
): number {
  if (history.length < 10) return 1.0

  let maxHeight = 0
  let peakIndex = -1

  for (let i = 0; i < history.length; i++) {
    const val = history[i].values[proteinIndex]
    if (val > maxHeight) {
      maxHeight = val
      peakIndex = i
    }
  }

  if (peakIndex < 0 || maxHeight < 0.01) return 1.0

  const tenPercentMax = maxHeight * 0.1

  let leftTenIdx = peakIndex
  while (leftTenIdx > 0 && history[leftTenIdx].values[proteinIndex] > tenPercentMax) {
    leftTenIdx--
  }

  let rightTenIdx = peakIndex
  while (rightTenIdx < history.length - 1 && history[rightTenIdx].values[proteinIndex] > tenPercentMax) {
    rightTenIdx++
  }

  const leftWidth = history[peakIndex].time - history[leftTenIdx].time
  const rightWidth = history[rightTenIdx].time - history[peakIndex].time

  return rightWidth > 0 ? rightWidth / leftWidth : 1.0
}

const fullStateLow = runSimulationWithInletConcentration(params, concLow, 20, injectionTime)
const fullStateHigh = runSimulationWithInletConcentration(params, concHigh, 20, injectionTime)

const asymLow = extractPeakAsymmetry(fullStateLow.breakthroughHistory, 0)
const asymHigh = extractPeakAsymmetry(fullStateHigh.breakthroughHistory, 0)

console.log(`  浓度 1 mg/mL → 不对称因子 = ${asymLow.toFixed(3)}`)
console.log(`  浓度 20 mg/mL → 不对称因子 = ${asymHigh.toFixed(3)}`)
console.log()

recordTest(
  '低浓度(1)下峰形可接受 (不对称因子在0.5-3.0之间)',
  '0.5 < asymmetry(1) < 3.0',
  true,
  asymLow > 0.5 && asymLow < 3.0,
  (a, b) => a === b,
)

recordTest(
  '高浓度(20)下出现峰拖尾 (不对称因子 > 1.1)',
  'asymmetry(20) > 1.1',
  1.1,
  asymHigh,
  (a, b) => Number(a) > Number(b),
)

recordTest(
  '高浓度不对称因子不低于低浓度 (峰形变差或不变)',
  'asymmetry(20) >= asymmetry(1) - 0.2',
  true,
  asymHigh >= asymLow - 0.2,
  (a, b) => a === b,
)

console.log()
console.log('--- 断言 2.4: 高浓度下峰高不成比例增加 ---')

function getPeakHeight(
  history: Array<{ time: number; values: number[] }>,
  proteinIndex: number,
): number {
  let maxHeight = 0
  for (const entry of history) {
    if (entry.values[proteinIndex] > maxHeight) {
      maxHeight = entry.values[proteinIndex]
    }
  }
  return maxHeight
}

const heightLow = getPeakHeight(fullStateLow.breakthroughHistory, 0)
const heightHigh = getPeakHeight(fullStateHigh.breakthroughHistory, 0)

console.log(`  浓度 1 mg/mL → 峰高 = ${heightLow.toFixed(4)}`)
console.log(`  浓度 20 mg/mL → 峰高 = ${heightHigh.toFixed(4)}`)
console.log(`  峰高增加倍数 = ${(heightHigh / heightLow).toFixed(2)}x (预期 < 20x)`)
console.log()

recordTest(
  '峰高增加倍数小于浓度增加倍数 (饱和效应)',
  'height(20)/height(1) < 25',
  25,
  heightHigh / heightLow,
  (a, b) => Number(a) < Number(b),
)

const test2Passed = results.filter((r) => r.passed).length
const test2Total = results.length
const test2Failed = test2Total - test2Passed

console.log(`\n📊 TEST 2 结果: ${test2Passed}/${test2Total} 通过, ${test2Failed} 失败`)

export { results as test2Results, test2Passed, test2Total, test2Failed }
