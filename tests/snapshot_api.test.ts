import http from 'node:http'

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

function httpRequest(
  options: http.RequestOptions,
  body?: unknown,
): Promise<{ statusCode: number; data: unknown }> {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = ''
      res.on('data', (chunk) => (data += chunk))
      res.on('end', () => {
        try {
          const parsed = data ? JSON.parse(data) : {}
          resolve({ statusCode: res.statusCode || 0, data: parsed })
        } catch (e) {
          reject(e)
        }
      })
    })
    req.on('error', reject)
    if (body) {
      req.write(JSON.stringify(body))
    }
    req.end()
  })
}

const baseOptions: http.RequestOptions = {
  hostname: 'localhost',
  port: 3001,
  headers: {
    'Content-Type': 'application/json',
  },
}

interface PeakParameters {
  retentionTime: number
  peakHeight: number
  peakWidth: number
  peakArea: number
  asymmetry: number
  plates: number
}

console.log('\n═══════════════════════════════════════════════════════════════')
console.log('TEST 3: 后端分离数据与快照API验证')
console.log('  假设: 快照存储包含分离度数值和完整峰参数')
console.log('═══════════════════════════════════════════════════════════════\n')

const testParams = {
  flowRate: 1.0,
  gradientStart: 0.1,
  gradientEnd: 1.0,
  gradientDuration: 10,
  columnLength: 10,
  particleSize: 10,
}

const testPeakParameters: PeakParameters[] = [
  { retentionTime: 2.5, peakHeight: 0.85, peakWidth: 0.42, peakArea: 1.25, asymmetry: 0.92, plates: 196 },
  { retentionTime: 3.8, peakHeight: 0.91, peakWidth: 0.48, peakArea: 1.42, asymmetry: 0.95, plates: 174 },
  { retentionTime: 5.2, peakHeight: 0.78, peakWidth: 0.55, peakArea: 1.18, asymmetry: 0.98, plates: 149 },
  { retentionTime: 6.8, peakHeight: 0.62, peakWidth: 0.63, peakArea: 0.95, asymmetry: 1.02, plates: 129 },
]

const testResolution = 1.87
const testOverloadFactor = 0.35
const testTheoreticalPlates = 450
const testHETP = 0.022

async function runTests() {
  console.log('--- 前置检查: API服务可用性 ---')

  try {
    const healthCheck = await httpRequest({
      ...baseOptions,
      path: '/api/chromatography/proteins',
      method: 'GET',
    })

    recordTest(
      'API服务可访问 /api/chromatography/proteins',
      'statusCode === 200',
      200,
      healthCheck.statusCode,
      (a, b) => Number(a) === Number(b),
    )

    if (healthCheck.statusCode !== 200) {
      console.error('\n  ⚠️  API服务未启动，跳过后续测试')
      return
    }
  } catch (e) {
    console.error(`  ❌ FAIL: 无法连接到API服务: ${(e as Error).message}`)
    console.error('\n  ⚠️  请确保后端服务器在端口3001上运行: npm run server:dev')
    return
  }

  console.log()
  console.log('--- 断言 3.1: 保存参数接口 ---')

  let paramsId: number
  try {
    const saveParamsResp = await httpRequest(
      {
        ...baseOptions,
        path: '/api/chromatography/params',
        method: 'POST',
      },
      testParams,
    )

    recordTest(
      'POST /params 返回201状态码',
      'statusCode === 201',
      201,
      saveParamsResp.statusCode,
      (a, b) => Number(a) === Number(b),
    )

    const data = saveParamsResp.data as { success: boolean; data?: { id: number } }
    recordTest(
      'POST /params 返回success:true',
      'response.success === true',
      true,
      data.success,
      (a, b) => a === b,
    )

    recordTest(
      'POST /params 返回参数ID',
      'response.data.id > 0',
      true,
      data.data && data.data.id > 0,
      (a, b) => a === b,
    )

    paramsId = data.data!.id
  } catch (e) {
    console.error(`  ❌ ERROR: ${(e as Error).message}`)
    return
  }

  console.log()
  console.log('--- 断言 3.2: 保存快照接口 (含新增字段) ---')

  let snapshotId: number
  const testConcentrationData = Array(4).fill(null).map(() => Array(50).fill(0))
  const testBreakthroughData = [0.1, 0.05, 0.02, 0.01]

  try {
    const saveSnapshotResp = await httpRequest(
      {
        ...baseOptions,
        path: '/api/chromatography/snapshot',
        method: 'POST',
      },
      {
        params_id: paramsId,
        time: 5.5,
        concentrationData: testConcentrationData,
        resolution: testResolution,
        breakthroughData: testBreakthroughData,
        peakParameters: testPeakParameters,
        overloadFactor: testOverloadFactor,
        theoreticalPlates: testTheoreticalPlates,
        HETP: testHETP,
      },
    )

    recordTest(
      'POST /snapshot 返回201状态码',
      'statusCode === 201',
      201,
      saveSnapshotResp.statusCode,
      (a, b) => Number(a) === Number(b),
    )

    const data = saveSnapshotResp.data as { success: boolean; data?: { id: number } }
    recordTest(
      'POST /snapshot 返回success:true',
      'response.success === true',
      true,
      data.success,
      (a, b) => a === b,
    )

    recordTest(
      'POST /snapshot 返回快照ID',
      'response.data.id > 0',
      true,
      data.data && data.data.id > 0,
      (a, b) => a === b,
    )

    snapshotId = data.data!.id
  } catch (e) {
    console.error(`  ❌ ERROR: ${(e as Error).message}`)
    return
  }

  console.log()
  console.log('--- 断言 3.3: 读取快照接口 (含分离度和峰参数) ---')

  try {
    const getSnapshotsResp = await httpRequest({
      ...baseOptions,
      path: `/api/chromatography/snapshot/params/${paramsId}`,
      method: 'GET',
    })

    recordTest(
      'GET /snapshot/params/:id 返回200状态码',
      'statusCode === 200',
      200,
      getSnapshotsResp.statusCode,
      (a, b) => Number(a) === Number(b),
    )

    const data = getSnapshotsResp.data as {
      success: boolean
      data: Array<{
        id: number
        resolution: number
        peakParameters: PeakParameters[]
        overloadFactor: number
        theoreticalPlates: number
        HETP: number
        time: number
      }>
    }

    recordTest(
      'GET /snapshot/params/:id 返回success:true',
      'response.success === true',
      true,
      data.success,
      (a, b) => a === b,
    )

    recordTest(
      'GET /snapshot/params/:id 返回至少1条快照',
      'response.data.length >= 1',
      true,
      data.data.length >= 1,
      (a, b) => a === b,
    )

    const snapshot = data.data.find((s) => s.id === snapshotId)

    recordTest(
      '快照包含分离度(resolution)字段',
      'snapshot.resolution !== undefined',
      true,
      snapshot && snapshot.resolution !== undefined,
      (a, b) => a === b,
    )

    recordTest(
      '分离度数值正确存储和读取',
      'snapshot.resolution === 1.87',
      testResolution,
      snapshot?.resolution,
      (a, b) => Math.abs(Number(a) - Number(b)) < 0.001,
    )

    recordTest(
      '快照包含峰参数(peakParameters)字段',
      'snapshot.peakParameters !== undefined',
      true,
      snapshot && snapshot.peakParameters !== undefined,
      (a, b) => a === b,
    )

    recordTest(
      '峰参数数组包含4个蛋白的参数',
      'peakParameters.length === 4',
      4,
      snapshot?.peakParameters.length,
      (a, b) => Number(a) === Number(b),
    )

    if (snapshot?.peakParameters) {
      for (let i = 0; i < 2; i++) {
        recordTest(
          `Protein ${i + 1}: 保留时间正确存储`,
          `peakParameters[${i}].retentionTime === ${testPeakParameters[i].retentionTime}`,
          testPeakParameters[i].retentionTime,
          snapshot.peakParameters[i].retentionTime,
          (a, b) => Math.abs(Number(a) - Number(b)) < 0.001,
        )

        recordTest(
          `Protein ${i + 1}: 峰宽正确存储`,
          `peakParameters[${i}].peakWidth === ${testPeakParameters[i].peakWidth}`,
          testPeakParameters[i].peakWidth,
          snapshot.peakParameters[i].peakWidth,
          (a, b) => Math.abs(Number(a) - Number(b)) < 0.001,
        )
      }
    }

    recordTest(
      '快照包含过载因子(overloadFactor)字段',
      'snapshot.overloadFactor === 0.35',
      testOverloadFactor,
      snapshot?.overloadFactor,
      (a, b) => Math.abs(Number(a) - Number(b)) < 0.001,
    )

    recordTest(
      '快照包含理论塔板数(theoreticalPlates)字段',
      'snapshot.theoreticalPlates === 450',
      testTheoreticalPlates,
      snapshot?.theoreticalPlates,
      (a, b) => Math.abs(Number(a) - Number(b)) < 0.001,
    )

    recordTest(
      '快照包含HETP字段',
      'snapshot.HETP === 0.022',
      testHETP,
      snapshot?.HETP,
      (a, b) => Math.abs(Number(a) - Number(b)) < 0.001,
    )
  } catch (e) {
    console.error(`  ❌ ERROR: ${(e as Error).message}`)
  }

  console.log()
  console.log('--- 断言 3.4: 分离度可用于质量评估 ---')

  try {
    const getSnapshotsResp = await httpRequest({
      ...baseOptions,
      path: `/api/chromatography/snapshot/params/${paramsId}`,
      method: 'GET',
    })

    const data = getSnapshotsResp.data as {
      success: boolean
      data: Array<{
        resolution: number
        peakParameters: PeakParameters[]
        overloadFactor: number
      }>
    }

    if (data.data.length > 0) {
      const snapshot = data.data[data.data.length - 1]

      const qualityMetrics = {
        resolution: snapshot.resolution,
        overloadFactor: snapshot.overloadFactor,
        peakCount: snapshot.peakParameters.filter((p) => p.retentionTime > 0).length,
        averagePeakWidth: snapshot.peakParameters.filter((p) => p.peakWidth > 0)
          .reduce((sum, p) => sum + p.peakWidth, 0) /
          Math.max(1, snapshot.peakParameters.filter((p) => p.peakWidth > 0).length),
      }

      recordTest(
        '可从快照提取分离度进行质量分级 (Rs >= 1.5 = 基线分离)',
        'resolution >= 1.5 → Baseline',
        'Baseline',
        qualityMetrics.resolution >= 1.5 ? 'Baseline' : qualityMetrics.resolution >= 1.0 ? 'Good' : 'Poor',
        (a, b) => a === b,
      )

      recordTest(
        '可从快照提取过载因子进行负载评估',
        'overloadFactor < 0.6 → Acceptable',
        'Acceptable',
        qualityMetrics.overloadFactor < 0.6 ? 'Acceptable' : 'Overloaded',
        (a, b) => a === b,
      )

      recordTest(
        '可从快照提取峰参数进行峰形分析',
        'avgPeakWidth > 0 → Peaks analyzable',
        true,
        qualityMetrics.averagePeakWidth > 0,
        (a, b) => a === b,
      )
    }
  } catch (e) {
    console.error(`  ❌ ERROR: ${(e as Error).message}`)
  }

  const test3Passed = results.filter((r) => r.passed).length
  const test3Total = results.length
  const test3Failed = test3Total - test3Passed

  console.log(`\n📊 TEST 3 结果: ${test3Passed}/${test3Total} 通过, ${test3Failed} 失败`)

  return { test3Results: results, test3Passed, test3Total, test3Failed }
}

const testPromise = runTests()

export { testPromise }
