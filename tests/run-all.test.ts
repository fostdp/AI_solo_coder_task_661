interface TestResult {
  name: string
  passed: boolean
  assertion: string
  expected: unknown
  actual: unknown
  comparator?: string
}

interface TestSummary {
  name: string
  description: string
  passed: number
  total: number
  failed: number
  results: TestResult[]
}

const allSummaries: TestSummary[] = []

async function runTest1() {
  const mod = await import('./flow_rate_resolution.test.js')
  allSummaries.push({
    name: 'TEST 1: 流速-分离度关联验证',
    description: '验证流速从0.5到5mL/min变化时分离度是否下降',
    passed: mod.test1Passed,
    total: mod.test1Total,
    failed: mod.test1Failed,
    results: mod.test1Results,
  })
}

async function runTest2() {
  const mod = await import('./adsorption_saturation.test.js')
  allSummaries.push({
    name: 'TEST 2: 吸附饱和与峰前伸验证',
    description: '验证蛋白浓度从1到10mg/mL变化时是否出现峰前伸',
    passed: mod.test2Passed,
    total: mod.test2Total,
    failed: mod.test2Failed,
    results: mod.test2Results,
  })
}

async function runTest3() {
  const mod = await import('./snapshot_api.test.js')
  const result = await mod.testPromise
  if (result) {
    allSummaries.push({
      name: 'TEST 3: 后端分离数据与快照API验证',
      description: '验证后端分离数据是否已增加分离度数值',
      passed: result.test3Passed,
      total: result.test3Total,
      failed: result.test3Failed,
      results: result.test3Results,
    })
  }
}

function printSummary() {
  console.log('\n')
  console.log('═══════════════════════════════════════════════════════════════')
  console.log('                    📊 测试总报告')
  console.log('═══════════════════════════════════════════════════════════════')

  let totalPassed = 0
  let totalTests = 0
  let totalFailed = 0

  for (const summary of allSummaries) {
    totalPassed += summary.passed
    totalTests += summary.total
    totalFailed += summary.failed

    console.log(`\n📋 ${summary.name}`)
    console.log(`   ${summary.description}`)
    console.log(`   结果: ${summary.passed}/${summary.total} 通过`)
    if (summary.failed > 0) {
      console.log(`   ❌ 失败用例:`)
      for (const r of summary.results.filter((x) => !x.passed)) {
        console.log(`      • ${r.name}`)
        console.log(`        断言: ${r.assertion}`)
        console.log(`        期望值: ${JSON.stringify(r.expected)}`)
        console.log(`        实际值: ${JSON.stringify(r.actual)}`)
      }
    } else {
      console.log(`   ✅ 全部通过`)
    }
  }

  console.log('\n')
  console.log('═══════════════════════════════════════════════════════════════')
  console.log(`              总计: ${totalPassed}/${totalTests} 通过, ${totalFailed} 失败`)
  console.log(
    `              通过率: ${totalTests > 0 ? ((totalPassed / totalTests) * 100).toFixed(1) : 'N/A'}%`,
  )
  console.log('═══════════════════════════════════════════════════════════════')

  const failedTests = allSummaries.filter((s) => s.failed > 0)
  if (failedTests.length > 0) {
    console.log('\n\n')
    console.log('═══════════════════════════════════════════════════════════════')
    console.log('                    🚨 失败用例明细')
    console.log('═══════════════════════════════════════════════════════════════')

    for (const summary of failedTests) {
      console.log(`\n🔴 ${summary.name}`)
      for (const r of summary.results.filter((x) => !x.passed)) {
        console.log(`\n   测试: ${r.name}`)
        console.log(`   断言: ${r.assertion}`)
        console.log(`   期望: ${JSON.stringify(r.expected)}`)
        console.log(`   实际: ${JSON.stringify(r.actual)}`)
      }
    }

    process.exitCode = 1
  } else {
    console.log('\n🎉 所有测试通过！')
    process.exitCode = 0
  }
}

async function main() {
  try {
    await runTest1()
    await runTest2()
    await runTest3()
    printSummary()
  } catch (e) {
    console.error('\n❌ 测试执行出错:', (e as Error).message)
    console.error((e as Error).stack)
    process.exitCode = 1
  }
}

main()
