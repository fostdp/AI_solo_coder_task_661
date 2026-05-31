import { useState, useEffect, useRef, useCallback } from 'react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import ColumnCanvas from '@/components/ColumnCanvas'
import ControlPanel from '@/components/ControlPanel'
import BreakthroughChart from '@/components/BreakthroughChart'
import HistoryPanel from '@/components/HistoryPanel'
import PeakParametersPanel from '@/components/PeakParametersPanel'
import ChromatogramComparison from '@/components/ChromatogramComparison'
import ScaleUpPanel from '@/components/ScaleUpPanel'
import {
  createInitialState,
  simulationStep,
  getDefaultParams,
  type SimulationParams,
  type SimulationState,
} from '@/lib/simulationEngine'

interface SnapshotData {
  id: number
  time: number
  breakthroughData: number[]
  peakParameters: Array<{
    retentionTime: number
    peakWidth: number
    peakHeight: number
  }>
  resolution: number
  name?: string
}

export default function Home() {
  const [params, setParams] = useState<SimulationParams>(getDefaultParams())
  const [simulationState, setSimulationState] = useState<SimulationState>(createInitialState())
  const [isRunning, setIsRunning] = useState(false)
  const [savedParamsId, setSavedParamsId] = useState<number | null>(null)
  const [activeTab, setActiveTab] = useState('simulation')
  const [snapshots, setSnapshots] = useState<SnapshotData[]>([])
  const animationRef = useRef<number>(0)
  const lastTimeRef = useRef<number>(0)

  const runSimulation = useCallback(
    (timestamp: number) => {
      if (!isRunning) return

      const deltaTime = timestamp - lastTimeRef.current
      if (deltaTime > 16) {
        lastTimeRef.current = timestamp

        setSimulationState((prevState) => {
          const timeStep = 0.02
          let newState = prevState
          for (let i = 0; i < 5; i++) {
            newState = simulationStep(params, newState, timeStep)
          }
          return newState
        })
      }

      animationRef.current = requestAnimationFrame(runSimulation)
    },
    [isRunning, params],
  )

  useEffect(() => {
    if (isRunning) {
      lastTimeRef.current = performance.now()
      animationRef.current = requestAnimationFrame(runSimulation)
    } else {
      cancelAnimationFrame(animationRef.current)
    }

    return () => {
      cancelAnimationFrame(animationRef.current)
    }
  }, [isRunning, runSimulation])

  const handleReset = () => {
    setIsRunning(false)
    setSimulationState(createInitialState())
  }

  const handleSaveParams = async () => {
    try {
      const response = await fetch('/api/chromatography/params', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(params),
      })
      const data = await response.json()
      if (data.success) {
        setSavedParamsId(data.data.id)
      }
    } catch (error) {
      console.error('Failed to save params:', error)
    }
  }

  const handleSaveSnapshot = async () => {
    if (!savedParamsId) return

    try {
      const response = await fetch('/api/chromatography/snapshot', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          params_id: savedParamsId,
          time: simulationState.time,
          concentrationData: simulationState.concentrations,
          resolution: simulationState.resolution,
          breakthroughData: simulationState.breakthrough,
          peakParameters: simulationState.peakParameters,
          overloadFactor: simulationState.overloadFactor,
          theoreticalPlates: simulationState.theoreticalPlates,
          HETP: simulationState.HETP,
          peakBroadening: simulationState.peakBroadening,
        }),
      })
      const data = await response.json()
      if (data.success) {
        console.log('Snapshot saved:', data.data.id)
        const newSnapshot: SnapshotData = {
          id: data.data.id,
          time: simulationState.time,
          breakthroughData: simulationState.breakthrough,
          peakParameters: simulationState.peakParameters,
          resolution: simulationState.resolution,
          name: `Snapshot ${snapshots.length + 1}`,
        }
        setSnapshots((prev) => [...prev, newSnapshot])
      }
    } catch (error) {
      console.error('Failed to save snapshot:', error)
    }
  }

  const handleLoadParams = (loadedParams: SimulationParams) => {
    setParams(loadedParams)
    handleReset()
  }

  const getOverloadStatus = () => {
    const factor = simulationState.overloadFactor
    if (factor < 0.3) return { text: 'Normal', color: 'text-green-400', bg: 'bg-green-900/30', border: 'border-green-700' }
    if (factor < 0.6) return { text: 'Moderate', color: 'text-yellow-400', bg: 'bg-yellow-900/30', border: 'border-yellow-700' }
    return { text: 'Overloaded!', color: 'text-red-400', bg: 'bg-red-900/30', border: 'border-red-700' }
  }

  const overloadStatus = getOverloadStatus()

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <header className="bg-slate-900 border-b border-slate-800 px-6 py-4">
        <div className="max-w-[2000px] mx-auto">
          <h1 className="text-2xl font-bold bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent">
            Protein Chromatography Simulator
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            Interactive simulation of protein separation using ion-exchange chromatography
          </p>
        </div>
      </header>

      <main className="max-w-[2000px] mx-auto p-6">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="mb-6 bg-slate-800 p-1">
            <TabsTrigger value="simulation">Simulation</TabsTrigger>
            <TabsTrigger value="peak-analysis">Peak Analysis</TabsTrigger>
            <TabsTrigger value="comparison">Chromatogram Compare</TabsTrigger>
            <TabsTrigger value="scale-up">Scale-Up</TabsTrigger>
          </TabsList>

          <TabsContent value="simulation" className="mt-0">
            <div className="grid grid-cols-12 gap-6">
              <div className="col-span-3">
                <ControlPanel
                  params={params}
                  setParams={setParams}
                  isRunning={isRunning}
                  setIsRunning={setIsRunning}
                  onReset={handleReset}
                  onSave={handleSaveParams}
                  onSaveSnapshot={handleSaveSnapshot}
                  simulationTime={simulationState.time}
                  currentGradient={simulationState.currentGradient}
                  resolution={simulationState.resolution}
                  savedParamsId={savedParamsId}
                  overloadFactor={simulationState.overloadFactor}
                  theoreticalPlates={simulationState.theoreticalPlates}
                  HETP={simulationState.HETP}
                />
              </div>

              <div className="col-span-6 space-y-6">
                <div className="grid grid-cols-3 gap-4">
                  <div className="bg-gradient-to-br from-cyan-900/40 to-cyan-800/20 rounded-lg p-4 border border-cyan-800/50">
                    <div className="text-cyan-400 text-xs font-medium uppercase tracking-wide">Theoretical Plates</div>
                    <div className="text-2xl font-bold text-white mt-1">{simulationState.theoreticalPlates.toFixed(0)}</div>
                    <div className="text-cyan-300/60 text-xs">N = L/HETP</div>
                  </div>
                  <div className="bg-gradient-to-br from-violet-900/40 to-violet-800/20 rounded-lg p-4 border border-violet-800/50">
                    <div className="text-violet-400 text-xs font-medium uppercase tracking-wide">HETP</div>
                    <div className="text-2xl font-bold text-white mt-1">{(simulationState.HETP * 10).toFixed(3)}</div>
                    <div className="text-violet-300/60 text-xs">mm</div>
                  </div>
                  <div className={`rounded-lg p-4 border ${overloadStatus.bg} ${overloadStatus.border}`}>
                    <div className={`text-xs font-medium uppercase tracking-wide ${overloadStatus.color}`}>Column Load</div>
                    <div className="text-2xl font-bold text-white mt-1">{(simulationState.overloadFactor * 100).toFixed(0)}%</div>
                    <div className={`text-xs ${overloadStatus.color}`}>{overloadStatus.text}</div>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-4">
                  <div className="bg-gradient-to-br from-red-900/40 to-red-800/20 rounded-lg p-4 border border-red-800/50">
                    <div className="text-red-400 text-xs font-medium uppercase tracking-wide">Protein A</div>
                    <div className="text-2xl font-bold text-white mt-1">{(simulationState.breakthrough[0] * 100).toFixed(1)}%</div>
                    <div className="text-red-300/60 text-xs">tR: {simulationState.peakParameters[0]?.retentionTime.toFixed(1) || '-'} min</div>
                  </div>
                  <div className="bg-gradient-to-br from-blue-900/40 to-blue-800/20 rounded-lg p-4 border border-blue-800/50">
                    <div className="text-blue-400 text-xs font-medium uppercase tracking-wide">Protein B</div>
                    <div className="text-2xl font-bold text-white mt-1">{(simulationState.breakthrough[1] * 100).toFixed(1)}%</div>
                    <div className="text-blue-300/60 text-xs">tR: {simulationState.peakParameters[1]?.retentionTime.toFixed(1) || '-'} min</div>
                  </div>
                  <div className="bg-gradient-to-br from-green-900/40 to-green-800/20 rounded-lg p-4 border border-green-800/50">
                    <div className="text-green-400 text-xs font-medium uppercase tracking-wide">Protein C</div>
                    <div className="text-2xl font-bold text-white mt-1">{(simulationState.breakthrough[2] * 100).toFixed(1)}%</div>
                    <div className="text-green-300/60 text-xs">tR: {simulationState.peakParameters[2]?.retentionTime.toFixed(1) || '-'} min</div>
                  </div>
                  <div className="bg-gradient-to-br from-amber-900/40 to-amber-800/20 rounded-lg p-4 border border-amber-800/50">
                    <div className="text-amber-400 text-xs font-medium uppercase tracking-wide">Protein D</div>
                    <div className="text-2xl font-bold text-white mt-1">{(simulationState.breakthrough[3] * 100).toFixed(1)}%</div>
                    <div className="text-amber-300/60 text-xs">tR: {simulationState.peakParameters[3]?.retentionTime.toFixed(1) || '-'} min</div>
                  </div>
                </div>

                <ColumnCanvas
                  simulationState={simulationState}
                  params={params}
                  isRunning={isRunning}
                />

                <BreakthroughChart
                  simulationState={simulationState}
                  params={params}
                  showPeakMarkers={true}
                />
              </div>

              <div className="col-span-3">
                <HistoryPanel
                  onLoadParams={handleLoadParams}
                  isRunning={isRunning}
                />
              </div>
            </div>

            <div className="mt-6 bg-slate-900 rounded-lg border border-slate-800 p-5">
              <h3 className="text-lg font-semibold text-white mb-3">Simulation Model Details</h3>
              <div className="grid grid-cols-4 gap-6 text-sm">
                <div>
                  <h4 className="text-cyan-400 font-medium mb-2">Van Deemter Equation</h4>
                  <ul className="space-y-1 text-slate-400">
                    <li>• H = A + B/u + C·u</li>
                    <li>• A: Eddy diffusion (2λ·dp)</li>
                    <li>• B: Molecular diffusion</li>
                    <li>• C: Mass transfer resistance</li>
                  </ul>
                </div>
                <div>
                  <h4 className="text-emerald-400 font-medium mb-2">Adsorption Isotherm</h4>
                  <ul className="space-y-1 text-slate-400">
                    <li>• Langmuir model (non-linear)</li>
                    <li>• Qmax = 0.3 (reduced capacity)</li>
                    <li>• Gradient-dependent KD</li>
                    <li>• Overload factor tracked</li>
                  </ul>
                </div>
                <div>
                  <h4 className="text-purple-400 font-medium mb-2">Peak Parameters</h4>
                  <ul className="space-y-1 text-slate-400">
                    <li>• Retention time (tR)</li>
                    <li>• Peak width at 50% height</li>
                    <li>• Peak asymmetry factor</li>
                    <li>• Theoretical plates (N)</li>
                  </ul>
                </div>
                <div>
                  <h4 className="text-amber-400 font-medium mb-2">Separation Metrics</h4>
                  <ul className="space-y-1 text-slate-400">
                    <li>• Resolution (Rs) = 2Δt/(w1+w2)</li>
                    <li>• Rs ≥ 1.5 = Baseline</li>
                    <li>• Peak area integration</li>
                    <li>• Snapshots with full data</li>
                  </ul>
                </div>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="peak-analysis" className="mt-0">
            <div className="grid grid-cols-12 gap-6">
              <div className="col-span-8">
                <BreakthroughChart
                  simulationState={simulationState}
                  params={params}
                  showPeakMarkers={true}
                />
              </div>
              <div className="col-span-4">
                <PeakParametersPanel
                  simulationState={simulationState}
                  isRunning={isRunning}
                />
              </div>
            </div>
          </TabsContent>

          <TabsContent value="comparison" className="mt-0">
            <div className="grid grid-cols-1 gap-6">
              <ChromatogramComparison
                snapshots={snapshots.length > 0 ? snapshots : [
                  { id: 1, time: 5, breakthroughData: [0.5, 0.3, 0.1, 0], peakParameters: [{ retentionTime: 3, peakWidth: 0.5, peakHeight: 0.8 }, { retentionTime: 5, peakWidth: 0.6, peakHeight: 0.7 }, { retentionTime: 7, peakWidth: 0.7, peakHeight: 0.5 }, { retentionTime: 0, peakWidth: 0, peakHeight: 0 }], resolution: 1.2, name: 'Run 1' },
                  { id: 2, time: 8, breakthroughData: [0.6, 0.4, 0.2, 0.1], peakParameters: [{ retentionTime: 4, peakWidth: 0.4, peakHeight: 0.9 }, { retentionTime: 6, peakWidth: 0.5, peakHeight: 0.8 }, { retentionTime: 9, peakWidth: 0.6, peakHeight: 0.6 }, { retentionTime: 11, peakWidth: 0.8, peakHeight: 0.4 }], resolution: 1.8, name: 'Run 2' },
                ]}
              />
              <div className="bg-slate-900 rounded-lg border border-slate-700 p-4">
                <p className="text-slate-400 text-sm">
                  💡 <span className="text-white">Tip:</span> Save snapshots during simulation using the "Save Snapshot" button in the control panel.
                  Saved snapshots will appear here for comparison. Use the buttons above to select which chromatograms to overlay.
                </p>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="scale-up" className="mt-0">
            <div className="grid grid-cols-12 gap-6">
              <div className="col-span-6">
                <ScaleUpPanel />
              </div>
              <div className="col-span-6 space-y-6">
                <div className="bg-slate-900 rounded-lg border border-slate-700 p-5">
                  <h3 className="text-white font-semibold mb-4">Scale-Up Principles</h3>
                  <div className="space-y-4 text-sm">
                    <div className="bg-slate-800/50 p-3 rounded-lg">
                      <h4 className="text-cyan-400 font-medium mb-2">Linear Velocity Scaling</h4>
                      <p className="text-slate-400">
                        Maintain constant linear velocity (cm/min) when scaling up. This ensures similar
                        mass transfer kinetics and resolution.
                      </p>
                    </div>
                    <div className="bg-slate-800/50 p-3 rounded-lg">
                      <h4 className="text-emerald-400 font-medium mb-2">Sample Load Scaling</h4>
                      <p className="text-slate-400">
                        Scale sample load proportionally to column volume. For preparative chromatography,
                        consider reducing load to maintain resolution.
                      </p>
                    </div>
                    <div className="bg-slate-800/50 p-3 rounded-lg">
                      <h4 className="text-amber-400 font-medium mb-2">Resolution Prediction</h4>
                      <p className="text-slate-400">
                        Resolution scales with the square root of column length.
                        Doubling column length increases resolution by ~40%.
                      </p>
                    </div>
                    <div className="bg-slate-800/50 p-3 rounded-lg">
                      <h4 className="text-violet-400 font-medium mb-2">Key Considerations</h4>
                      <ul className="text-slate-400 space-y-1">
                        <li>• Verify packing quality at larger scale</li>
                        <li>• Check pressure drop constraints</li>
                        <li>• Validate with pilot scale runs</li>
                        <li>• Monitor for wall effects</li>
                      </ul>
                    </div>
                  </div>
                </div>

                <div className="bg-slate-900 rounded-lg border border-slate-700 p-5">
                  <h3 className="text-white font-semibold mb-4">Scale-Up Checklist</h3>
                  <div className="space-y-3 text-sm">
                    <div className="flex items-center gap-3">
                      <div className="w-5 h-5 rounded bg-emerald-600 flex items-center justify-center text-white text-xs">✓</div>
                      <span className="text-slate-300">Linear velocity calculated</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="w-5 h-5 rounded bg-emerald-600 flex items-center justify-center text-white text-xs">✓</div>
                      <span className="text-slate-300">Flow rate scaled</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="w-5 h-5 rounded bg-emerald-600 flex items-center justify-center text-white text-xs">✓</div>
                      <span className="text-slate-300">Sample load calculated</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="w-5 h-5 rounded bg-amber-600 flex items-center justify-center text-white text-xs">!</div>
                      <span className="text-slate-300">Verify pressure limits at scale</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="w-5 h-5 rounded bg-amber-600 flex items-center justify-center text-white text-xs">!</div>
                      <span className="text-slate-300">Validate packing efficiency</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="w-5 h-5 rounded bg-slate-600 flex items-center justify-center text-white text-xs">-</div>
                      <span className="text-slate-400">Run pilot scale validation</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  )
}
