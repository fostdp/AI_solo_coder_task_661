import assert from 'node:assert/strict'
import {
  createInitialState,
  getDefaultParams,
  calculateVanDeemter,
  calculateGradient,
  calculateOverloadFactor,
  PROTEINS,
  Q_MAX,
  type SimulationParams,
  type SimulationState,
  type PeakParameters,
} from '../src/lib/simulationEngine'

interface TestResult {
  name: string
  passed: boolean
  assertion: string
  expected: unknown
  actual: unknown
}

const results: TestResult[] = []

function findPeakCharacteristics(
  history: Array<{ time: number; values: number[] }>,
  proteinIndex: number,
): PeakParameters | null {
  if (history.length < 10) return null

  let maxHeight = 0
  let peakIndex = -1

  for (let i = 0; i < history.length; i++) {
    const val = history[i].values[proteinIndex]
    if (val > maxHeight) {
      maxHeight = val
      peakIndex = i
    }
  }

  if (peakIndex < 0 || maxHeight < 0.005) return null

  const halfMax = maxHeight * 0.5
  const tenPercentMax = maxHeight * 0.1

  let leftHalfIdx = peakIndex
  while (leftHalfIdx > 0 && history[leftHalfIdx].values[proteinIndex] > halfMax) {
    leftHalfIdx--
  }

  let rightHalfIdx = peakIndex
  while (rightHalfIdx < history.length - 1 && history[rightHalfIdx].values[proteinIndex] > halfMax) {
    rightHalfIdx++
  }

  if (rightHalfIdx - leftHalfIdx < 2) return null

  let leftTenIdx = peakIndex
  while (leftTenIdx > 0 && history[leftTenIdx].values[proteinIndex] > tenPercentMax) {
    leftTenIdx--
  }

  let rightTenIdx = peakIndex
  while (rightTenIdx < history.length - 1 && history[rightTenIdx].values[proteinIndex] > tenPercentMax) {
    rightTenIdx++
  }

  const peakWidth = history[rightHalfIdx].time - history[leftHalfIdx].time
  const leftWidth = history[peakIndex].time - history[leftTenIdx].time
  const rightWidth = history[rightTenIdx].time - history[peakIndex].time
  const asymmetry = rightWidth > 0 ? rightWidth / leftWidth : 1.0

  let peakArea = 0
  for (let i = Math.max(0, leftHalfIdx - 5); i < Math.min(history.length - 1, rightHalfIdx + 5); i++) {
    const dt = history[i + 1].time - history[i].time
    const avgVal = (history[i].values[proteinIndex] + history[i + 1].values[proteinIndex]) / 2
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

function calculateAllPeakParameters(
  history: Array<{ time: number; values: number[] }>,
  numProteins: number,
): PeakParameters[] {
  const results: PeakParameters[] = []
  for (let p = 0; p < numProteins; p++) {
    const peakData = findPeakCharacteristics(history, p)
    results.push(peakData || {
      retentionTime: 0,
      peakHeight: 0,
      peakWidth: 0,
      peakArea: 0,
      asymmetry: 1.0,
      plates: 0,
    })
  }
  return results
}

function calculateResolution(peakParams: PeakParameters[]): number {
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

function runSimulation(
  params: SimulationParams,
  maxTime: number = 12,
  injectionTime: number = 3.0,
): SimulationState {
  let state = createInitialState()
  const NUM_GRID_POINTS = state.concentrations[0].length
  const numProteins = PROTEINS.length
  const POROSITY = 0.4

  for (let p = 0; p < numProteins; p++) {
    for (let i = 0; i < 10; i++) {
      state.concentrations[p][i] = 5.0
    }
  }

  const columnRadius = 0.5
  const crossSectionalArea = Math.PI * columnRadius * columnRadius
  const dx = params.columnLength / NUM_GRID_POINTS

  const dt = 0.02
  const stepsPerTick = 5
  const totalSteps = Math.ceil(maxTime / (dt * stepsPerTick))

  for (let i = 0; i < totalSteps; i++) {
    for (let j = 0; j < stepsPerTick; j++) {
      const { concentrations, boundConcentrations, time, breakthroughHistory } = state
      const newConcentrations = concentrations.map((row) => [...row])
      const newBoundConcentrations = boundConcentrations.map((row) => [...row])

      const linearVelocity = params.flowRate / crossSectionalArea
      const { HETP, axialDispersion, plates } = calculateVanDeemter(
        linearVelocity,
        params.particleSize,
        params.columnLength,
      )
      const massTransferCoeff = 0.1 * Math.pow(linearVelocity, 0.5) / Math.pow(params.particleSize / 10, 0.5)
      const currentGradient = calculateGradient(params, time)
      const stepDt = Math.min(dt, dx / Math.max(linearVelocity, 0.01))

      for (let p = 0; p < numProteins; p++) {
        const kA = PROTEINS[p].kA
        const KD = Math.exp(2.3 * (currentGradient - kA))

        for (let idx = 0; idx < NUM_GRID_POINTS; idx++) {
          const c = concentrations[p][idx]
          const q = boundConcentrations[p][idx]
          const qStar = (Q_MAX * KD * c) / (1 + KD * c)
          const adsorptionRate = massTransferCoeff * (qStar - q)
          newBoundConcentrations[p][idx] = q + adsorptionRate * stepDt

          let dCdx: number
          let d2Cdx2: number

          if (idx === 0) {
            const inletConc = time < injectionTime ? 5.0 : 0.0
            dCdx = (concentrations[p][idx + 1] - c) / dx
            d2Cdx2 = (concentrations[p][idx + 1] - 2 * c + inletConc) / (dx * dx)
          } else if (idx === NUM_GRID_POINTS - 1) {
            dCdx = (c - concentrations[p][idx - 1]) / dx
            d2Cdx2 = (c - 2 * c + concentrations[p][idx - 1]) / (dx * dx)
          } else {
            dCdx = (concentrations[p][idx + 1] - concentrations[p][idx - 1]) / (2 * dx)
            d2Cdx2 = (concentrations[p][idx + 1] - 2 * c + concentrations[p][idx - 1]) / (dx * dx)
          }

          const dCdt =
            -linearVelocity * dCdx +
            axialDispersion * d2Cdx2 -
            ((1 - POROSITY) / POROSITY) * adsorptionRate

          newConcentrations[p][idx] = Math.max(0, c + dCdt * stepDt)
        }
      }

      const breakthrough = newConcentrations.map((row) => row[NUM_GRID_POINTS - 1])
      const newHistory = [...breakthroughHistory, { time: time + stepDt, values: [...breakthrough] }]
      if (newHistory.length > 500) newHistory.shift()

      const peakParameters = calculateAllPeakParameters(newHistory, numProteins)
      const resolution = calculateResolution(peakParameters)
      const overloadFactor = calculateOverloadFactor(newConcentrations, newBoundConcentrations)

      state = {
        concentrations: newConcentrations,
        boundConcentrations: newBoundConcentrations,
        time: time + stepDt,
        currentGradient,
        resolution,
        breakthrough,
        breakthroughHistory: newHistory,
        peakParameters,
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
console.log('TEST 1: 流速-分离度关联验证')
console.log('  假设: 流速从0.5 → 5 mL/min 增加时，分离度应下降')
console.log('═══════════════════════════════════════════════════════════════\n')

const flowRates = [1.0, 2.0, 3.0, 5.0]
const simResults: Array<{
  flowRate: number
  HETP: number
  plates: number
  resolution: number
  peakWidths: number[]
  retentionTimes: number[]
}> = []

const allStates: SimulationState[] = []

for (const flowRate of flowRates) {
  const params = {
    ...getDefaultParams(),
    flowRate,
    columnLength: 10,
    particleSize: 10,
    gradientStart: 0.05,
    gradientEnd: 2.0,
    gradientDuration: 8 + 15 / flowRate,
  }
  const injectionTime = 2.0
  const maxTime = 15 + 30 / flowRate
  const state = runSimulation(params, maxTime, injectionTime)
  allStates.push(state)
  simResults.push({
    flowRate,
    HETP: state.HETP,
    plates: state.theoreticalPlates,
    resolution: state.resolution,
    peakWidths: state.peakParameters.map((p) => p.peakWidth),
    retentionTimes: state.peakParameters.map((p) => p.retentionTime),
  })
}

console.log('--- 峰值检测调试 ---')
for (let i = 0; i < simResults.length; i++) {
  const r = simResults[i]
  const s = allStates[i]
  console.log(`  流速 ${r.flowRate}:`)
  for (let p = 0; p < 4; p++) {
    const lastC = s.breakthrough.length > 0 ? s.breakthrough[p] : 0
    let maxC = 0
    for (const entry of s.breakthroughHistory) {
      if (entry.values[p] > maxC) maxC = entry.values[p]
    }
    console.log(`    P${p+1}: maxC=${maxC.toFixed(4)}, tR=${r.retentionTimes[p].toFixed(2)}, w=${r.peakWidths[p].toFixed(3)}`)
  }
}

console.log('--- 峰参数详情 ---')
for (const r of simResults) {
  console.log(`  流速 ${r.flowRate} mL/min:`)
  for (let i = 0; i < 2; i++) {
    console.log(`    Protein ${i + 1}: tR=${r.retentionTimes[i].toFixed(2)}min, w=${r.peakWidths[i].toFixed(3)}min`)
  }
}

console.log('--- 模拟结果汇总 ---')
for (const r of simResults) {
  console.log(`  流速 ${r.flowRate} mL/min: HETP=${(r.HETP * 10).toFixed(4)}mm, 塔板数=${r.plates.toFixed(0)}, 分离度=${r.resolution.toFixed(3)}`)
}
console.log()

const closeTo = (a: unknown, b: unknown) => Math.abs(Number(a) - Number(b)) < 0.01
const greaterThan = (a: unknown, b: unknown) => Number(a) > Number(b)
const lessThan = (a: unknown, b: unknown) => Number(a) < Number(b)

console.log('--- 断言 1.1: Van Deemter 方程验证 ---')

const vdLow = calculateVanDeemter(0.5 / (Math.PI * 0.25), 10, 10)
const vdHigh = calculateVanDeemter(5.0 / (Math.PI * 0.25), 10, 10)

recordTest(
  '低流速(0.5)下HETP应小于高流速(5.0)下HETP',
  'HETP(0.5) < HETP(5.0)',
  true,
  vdLow.HETP < vdHigh.HETP,
  (a, b) => a === b,
)

recordTest(
  '低流速下理论塔板数应大于高流速下塔板数',
  'Plates(0.5) > Plates(5.0)',
  true,
  vdLow.plates > vdHigh.plates,
  (a, b) => a === b,
)

console.log()
console.log('--- 断言 1.2: 流速变化 → 塔板数/峰宽变化关联 ---')

const lowFlow = simResults[0]
const midFlow = simResults[1]
const highFlow = simResults[simResults.length - 1]

recordTest(
  '低流速下理论塔板数 > 中流速下塔板数',
  'Plates(1.0) > Plates(2.0)',
  true,
  lowFlow.plates > midFlow.plates,
  (a, b) => a === b,
)

recordTest(
  '中流速下理论塔板数 > 高流速下塔板数',
  'Plates(2.0) > Plates(5.0)',
  true,
  midFlow.plates > highFlow.plates,
  (a, b) => a === b,
)

for (let p = 0; p < 2; p++) {
  recordTest(
    `Protein ${p + 1}: 高流速保留时间 < 低流速保留时间`,
    `tR(5.0) < tR(1.0)`,
    true,
    highFlow.retentionTimes[p] > 0 &&
    lowFlow.retentionTimes[p] > highFlow.retentionTimes[p],
    (a, b) => a === b,
  )
}

console.log()
console.log('--- 断言 1.3: 流速变化 → 分离度变化关联 ---')

const validResolutions = simResults
  .filter((r) => r.resolution > 0.1)
  .map((r) => ({ flowRate: r.flowRate, resolution: r.resolution }))

console.log(`  有效分离度数据点 (>0.1): ${validResolutions.length}`)
for (const v of validResolutions) {
  console.log(`    流速 ${v.flowRate}: Rs = ${v.resolution.toFixed(3)}`)
}

const lowRes = simResults[0].resolution
const highRes = simResults[simResults.length - 1].resolution

if (lowRes > 0.1 && highRes > 0.1) {
  recordTest(
    '分离度随流速增加而下降',
    'Rs(1.0) > Rs(5.0)',
    true,
    lowRes > highRes,
    (a, b) => a === b,
  )

  const degradation = (lowRes - highRes) / lowRes
  recordTest(
    '分离度下降幅度 > 5%',
    'ΔRs/Rs_low > 0.05',
    0.05,
    degradation,
    greaterThan,
  )
} else if (validResolutions.length >= 2) {
  recordTest(
    '分离度随流速增加而下降 (有效数据点)',
    'resolution decreases with flow rate',
    true,
    validResolutions[0].resolution > validResolutions[validResolutions.length - 1].resolution,
    (a, b) => a === b,
  )

  const degradation = (validResolutions[0].resolution - validResolutions[validResolutions.length - 1].resolution) / validResolutions[0].resolution
  recordTest(
    '分离度下降幅度 > 5%',
    'ΔRs/Rs_low > 0.05',
    0.05,
    degradation,
    greaterThan,
  )
} else {
  recordTest(
    '至少有2个有效分离度数据点 (>0.1)',
    'validResolutions.length >= 2',
    true,
    false,
    (a, b) => a === b,
  )
  recordTest(
    '分离度下降幅度 > 5% (跳过 - 数据不足)',
    'ΔRs/Rs_low > 0.05',
    0.05,
    null,
    (a, b) => a === b,
  )
}

console.log()
console.log('--- 断言 1.4: 峰检测完整性 ---')

for (let p = 0; p < 2; p++) {
  recordTest(
    `Protein ${p + 1}: 低流速下可检测到有效峰 (tR > 0, w > 0)`,
    `tR > 0 && w > 0 at flow 1.0`,
    true,
    lowFlow.retentionTimes[p] > 0 && lowFlow.peakWidths[p] > 0.01,
    (a, b) => a === b,
  )
}

for (let p = 0; p < 2; p++) {
  recordTest(
    `Protein ${p + 1}: 高流速下可检测到有效峰 (tR > 0, w > 0)`,
    `tR > 0 && w > 0 at flow 5.0`,
    true,
    highFlow.retentionTimes[p] > 0 && highFlow.peakWidths[p] > 0.01,
    (a, b) => a === b,
  )
}

console.log()
console.log('--- 断言 1.5: 轴向扩散系数验证 ---')

const vd1 = calculateVanDeemter(0.5 / (Math.PI * 0.25), 10, 10)
const vd2 = calculateVanDeemter(2.0 / (Math.PI * 0.25), 10, 10)
const vd3 = calculateVanDeemter(5.0 / (Math.PI * 0.25), 10, 10)

recordTest(
  '轴向扩散系数随流速增加而增加',
  'axialDispersion(0.5) < axialDispersion(2.0) < axialDispersion(5.0)',
  true,
  vd1.axialDispersion < vd2.axialDispersion &&
  vd2.axialDispersion < vd3.axialDispersion,
  (a, b) => a === b,
)

recordTest(
  '高流速(5.0)轴向扩散是低流速(0.5)的3倍以上',
  'axialDispersion(5.0) / axialDispersion(0.5) > 3',
  3,
  vd3.axialDispersion / vd1.axialDispersion,
  greaterThan,
)

const test1Passed = results.filter((r) => r.passed).length
const test1Total = results.length
const test1Failed = test1Total - test1Passed

console.log(`\n📊 TEST 1 结果: ${test1Passed}/${test1Total} 通过, ${test1Failed} 失败`)

export { results as test1Results, test1Passed, test1Total, test1Failed }
