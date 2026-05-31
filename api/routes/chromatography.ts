import express, { type Request, type Response } from 'express'
import {
  saveParams,
  getParamsById,
  getAllParams,
  saveSnapshot,
  getSnapshotsByParamsId,
  deleteParams,
  PROTEINS,
  type SimulationParams,
} from '../db.js'

const router = express.Router()

router.get('/proteins', (req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    data: PROTEINS,
  })
})

router.post('/params', (req: Request, res: Response) => {
  try {
    const { flowRate, gradientStart, gradientEnd, gradientDuration, columnLength, particleSize } = req.body

    if (
      flowRate === undefined ||
      gradientStart === undefined ||
      gradientEnd === undefined ||
      gradientDuration === undefined ||
      columnLength === undefined ||
      particleSize === undefined
    ) {
      res.status(400).json({
        success: false,
        error: 'Missing required parameters',
      })
      return
    }

    const id = saveParams({
      flowRate,
      gradientStart,
      gradientEnd,
      gradientDuration,
      columnLength,
      particleSize,
    })

    res.status(201).json({
      success: true,
      data: { id },
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to save parameters',
    })
  }
})

router.get('/params', (req: Request, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string) || 20
    const params = getAllParams(limit)

    res.status(200).json({
      success: true,
      data: params,
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to fetch parameters',
    })
  }
})

router.get('/params/:id', (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id)
    const params = getParamsById(id)

    if (!params) {
      res.status(404).json({
        success: false,
        error: 'Parameters not found',
      })
      return
    }

    res.status(200).json({
      success: true,
      data: params,
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to fetch parameters',
    })
  }
})

router.delete('/params/:id', (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id)
    deleteParams(id)

    res.status(200).json({
      success: true,
      message: 'Parameters and associated snapshots deleted',
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to delete parameters',
    })
  }
})

router.post('/snapshot', (req: Request, res: Response) => {
  try {
    const { params_id, time, concentrationData, resolution, breakthroughData, peakParameters, overloadFactor, theoreticalPlates, HETP, peakBroadening } = req.body

    if (
      params_id === undefined ||
      time === undefined ||
      concentrationData === undefined ||
      resolution === undefined ||
      breakthroughData === undefined
    ) {
      res.status(400).json({
        success: false,
        error: 'Missing required parameters',
      })
      return
    }

    const id = saveSnapshot({
      params_id,
      time,
      concentrationData: JSON.stringify(concentrationData),
      resolution,
      breakthroughData: JSON.stringify(breakthroughData),
      peakParameters: JSON.stringify(peakParameters || []),
      overloadFactor: overloadFactor || 0,
      theoreticalPlates: theoreticalPlates || 0,
      HETP: HETP || 0,
      peakBroadening: JSON.stringify(peakBroadening || {}),
    })

    res.status(201).json({
      success: true,
      data: { id },
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to save snapshot',
    })
  }
})

router.get('/snapshot/params/:paramsId', (req: Request, res: Response) => {
  try {
    const paramsId = parseInt(req.params.paramsId)
    const snapshots = getSnapshotsByParamsId(paramsId)

    const parsedSnapshots = snapshots.map((s) => ({
      ...s,
      concentrationData: JSON.parse(s.concentrationData),
      breakthroughData: JSON.parse(s.breakthroughData),
      peakParameters: s.peakParameters ? JSON.parse(s.peakParameters) : [],
      peakBroadening: s.peakBroadening ? JSON.parse(s.peakBroadening) : {},
    }))

    res.status(200).json({
      success: true,
      data: parsedSnapshots,
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to fetch snapshots',
    })
  }
})

router.post('/simulate/step', (req: Request, res: Response) => {
  try {
    const { params, currentState, timeStep } = req.body

    const result = simulateStep(params, currentState, timeStep)

    res.status(200).json({
      success: true,
      data: result,
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to perform simulation step',
    })
  }
})

function simulateStep(
  params: SimulationParams,
  currentState: {
    concentrations: number[][]
    boundConcentrations: number[][]
    time: number
  },
  timeStep: number,
) {
  const numProteins = PROTEINS.length
  const numGridPoints = 50

  let { concentrations, boundConcentrations, time } = currentState

  if (!concentrations || !boundConcentrations) {
    concentrations = Array(numProteins)
      .fill(null)
      .map(() => Array(numGridPoints).fill(0))
    boundConcentrations = Array(numProteins)
      .fill(null)
      .map(() => Array(numGridPoints).fill(0))

    for (let p = 0; p < numProteins; p++) {
      concentrations[p][0] = 1.0
    }
    time = 0
  }

  const newConcentrations = concentrations.map((row) => [...row])
  const newBoundConcentrations = boundConcentrations.map((row) => [...row])

  const linearVelocity = params.flowRate / (Math.PI * Math.pow(0.5, 2))
  const axialDispersion = 0.001 * linearVelocity * params.columnLength
  const massTransferCoeff = 0.1 * Math.pow(linearVelocity, 0.5) / Math.pow(params.particleSize, 0.5)

  const currentGradient =
    params.gradientStart +
    ((params.gradientEnd - params.gradientStart) * Math.min(time, params.gradientDuration)) /
      params.gradientDuration

  const dx = params.columnLength / numGridPoints
  const dt = Math.min(timeStep, dx / linearVelocity)

  for (let p = 0; p < numProteins; p++) {
    const kA = PROTEINS[p].kA
    const KD = Math.exp(2.3 * (currentGradient - kA))

    for (let i = 0; i < numGridPoints; i++) {
      const qMax = 1.0
      const c = concentrations[p][i]
      const q = boundConcentrations[p][i]

      const qStar = (qMax * KD * c) / (1 + KD * c)

      const adsorptionRate = massTransferCoeff * (qStar - q)

      newBoundConcentrations[p][i] = q + adsorptionRate * dt

      if (i > 0 && i < numGridPoints - 1) {
        const dCdx = (concentrations[p][i + 1] - concentrations[p][i - 1]) / (2 * dx)
        const d2Cdx2 =
          (concentrations[p][i + 1] - 2 * concentrations[p][i] + concentrations[p][i - 1]) / (dx * dx)

        const porosity = 0.4
        const dCdt =
          -linearVelocity * dCdx + axialDispersion * d2Cdx2 - ((1 - porosity) / porosity) * adsorptionRate

        newConcentrations[p][i] = Math.max(0, c + dCdt * dt)
      } else if (i === 0) {
        const inletConc = time < 1.0 ? 1.0 : 0.0
        const dCdx = (concentrations[p][i + 1] - concentrations[p][i]) / dx
        const d2Cdx2 = (concentrations[p][i + 1] - 2 * concentrations[p][i] + inletConc) / (dx * dx)

        const porosity = 0.4
        const dCdt =
          -linearVelocity * dCdx + axialDispersion * d2Cdx2 - ((1 - porosity) / porosity) * adsorptionRate

        newConcentrations[p][i] = Math.max(0, inletConc + dCdt * dt)
      } else {
        const dCdx = (concentrations[p][i] - concentrations[p][i - 1]) / dx
        const d2Cdx2 =
          (concentrations[p][i] - 2 * concentrations[p][i] + concentrations[p][i - 1]) / (dx * dx)

        const porosity = 0.4
        const dCdt =
          -linearVelocity * dCdx + axialDispersion * d2Cdx2 - ((1 - porosity) / porosity) * adsorptionRate

        newConcentrations[p][i] = Math.max(0, c + dCdt * dt)
      }
    }
  }

  const breakthrough = newConcentrations.map((row) => row[numGridPoints - 1])

  let resolution = 0
  if (breakthrough[0] > 0.1 && breakthrough[1] > 0.1) {
    const t1 = findPeakTime(breakthrough[0], time)
    const t2 = findPeakTime(breakthrough[1], time)
    const w1 = estimatePeakWidth(breakthrough[0])
    const w2 = estimatePeakWidth(breakthrough[1])
    resolution = (2 * Math.abs(t2 - t1)) / (w1 + w2)
  }

  return {
    concentrations: newConcentrations,
    boundConcentrations: newBoundConcentrations,
    breakthrough,
    resolution,
    time: time + dt,
    currentGradient,
  }
}

function findPeakTime(currentConc: number, currentTime: number): number {
  return currentTime
}

function estimatePeakWidth(peakValue: number): number {
  return Math.max(0.1, 0.5 / Math.max(peakValue, 0.01))
}

interface ScaleUpRequest {
  smallColumnDiameter: number
  largeColumnDiameter: number
  smallColumnLength: number
  largeColumnLength: number
  smallFlowRate: number
  targetResolution: number
  smallSampleLoad: number
}

interface ScaleUpResult {
  linearVelocity: number
  largeFlowRate: number
  largeSampleLoad: number
  scaleFactor: number
  expectedResolution: number
  expectedPlateCount: number
  volumeScaleFactor: number
  residenceTime: number
  warnings: string[]
}

router.post('/scaleup', (req: Request, res: Response) => {
  try {
    const {
      smallColumnDiameter,
      largeColumnDiameter,
      smallColumnLength,
      largeColumnLength,
      smallFlowRate,
      targetResolution,
      smallSampleLoad,
    } = req.body as ScaleUpRequest

    const smallCrossSection = Math.PI * Math.pow(smallColumnDiameter / 2, 2)
    const largeCrossSection = Math.PI * Math.pow(largeColumnDiameter / 2, 2)

    const linearVelocity = smallFlowRate / smallCrossSection
    const largeFlowRate = linearVelocity * largeCrossSection

    const volumeScaleFactor = (largeCrossSection * largeColumnLength) / (smallCrossSection * smallColumnLength)

    const largeSampleLoad = smallSampleLoad * volumeScaleFactor

    const scaleFactor = largeCrossSection / smallCrossSection

    const lengthRatio = largeColumnLength / smallColumnLength

    const expectedPlateCount = 500 * lengthRatio
    const expectedResolution = targetResolution * Math.sqrt(lengthRatio)

    const residenceTime = largeColumnLength / linearVelocity

    const warnings: string[] = []

    if (largeColumnDiameter / smallColumnDiameter > 10) {
      warnings.push('Scale factor > 10x: Consider multi-column approach recommended')
    }
    if (largeColumnLength !== smallColumnLength) {
      warnings.push('Column length changed: Verify packing quality')
    }
    if (residenceTime < 2) {
      warnings.push('Short residence time: May reduce resolution')
    }

    const result: ScaleUpResult = {
      linearVelocity,
      largeFlowRate,
      largeSampleLoad,
      scaleFactor,
      volumeScaleFactor,
      expectedResolution,
      expectedPlateCount,
      residenceTime,
      warnings,
    }

    res.status(200).json({
      success: true,
      data: result,
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to calculate scale-up parameters',
    })
  }
})

interface ResolutionRequest {
  peak1: {
    retentionTime: number
    peakWidth: number
  }
  peak2: {
    retentionTime: number
    peakWidth: number
  }
}

interface ResolutionResult {
  resolution: number
  peak1Plates: number
  peak2Plates: number
  selectivity: number
  resolutionQuality: string
  recommendations: string[]
}

router.post('/calculate/resolution', (req: Request, res: Response) => {
  try {
    const { peak1, peak2 } = req.body as ResolutionRequest

    const deltaT = Math.abs(peak2.retentionTime - peak1.retentionTime)
    const avgWidth = (peak1.peakWidth + peak2.peakWidth) / 2
    const resolution = avgWidth > 0 ? (2 * deltaT) / avgWidth : 0

    const peak1Plates = peak1.peakWidth > 0 ? 5.54 * Math.pow(peak1.retentionTime / peak1.peakWidth, 2) : 0
    const peak2Plates = peak2.peakWidth > 0 ? 5.54 * Math.pow(peak2.retentionTime / peak2.peakWidth, 2) : 0

    const avgRetention = (peak1.retentionTime + peak2.retentionTime) / 2
    const selectivity = peak1.retentionTime > 0 ? peak2.retentionTime / peak1.retentionTime : 1

    let resolutionQuality = 'Poor'
    if (resolution >= 2.0) {
      resolutionQuality = 'Excellent'
    } else if (resolution >= 1.5) {
      resolutionQuality = 'Baseline'
    } else if (resolution >= 1.0) {
      resolutionQuality = 'Good'
    } else if (resolution >= 0.5) {
      resolutionQuality = 'Fair'
    }

    const recommendations: string[] = []

    if (resolution < 1.5) {
      recommendations.push('Increase column length for better separation')
      recommendations.push('Reduce flow rate to improve resolution')
    }
    if (peak1Plates < 1000 || peak2Plates < 1000) {
      recommendations.push('Low plate count: Check column packing')
    }
    if (selectivity < 1.05) {
      recommendations.push('Low selectivity: Consider changing gradient profile')
    }

    const result: ResolutionResult = {
      resolution,
      peak1Plates,
      peak2Plates,
      selectivity,
      resolutionQuality,
      recommendations,
    }

    res.status(200).json({
      success: true,
      data: result,
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to calculate resolution',
    })
  }
})

export default router
