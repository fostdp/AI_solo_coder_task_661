import { useState, useEffect } from 'react'
import { Trash2, Clock, Droplets, Ruler, Play } from 'lucide-react'

interface SavedParams {
  id: number
  flowRate: number
  gradientStart: number
  gradientEnd: number
  gradientDuration: number
  columnLength: number
  particleSize: number
  created_at?: string
  createdAt?: string
}

interface PeakParameters {
  retentionTime: number
  peakHeight: number
  peakWidth: number
  peakArea: number
  asymmetry: number
  plates: number
}

interface Snapshot {
  id: number
  params_id: number
  time: number
  concentrationData: number[][]
  breakthroughData: number[]
  resolution: number
  peakParameters: PeakParameters[]
  overloadFactor: number
  theoreticalPlates: number
  HETP: number
  created_at?: string
}

interface SimulationParams {
  flowRate: number
  gradientStart: number
  gradientEnd: number
  gradientDuration: number
  columnLength: number
  particleSize: number
}

interface HistoryPanelProps {
  onLoadParams: (params: SimulationParams) => void
  isRunning: boolean
}

export default function HistoryPanel({ onLoadParams, isRunning }: HistoryPanelProps) {
  const [paramsList, setParamsList] = useState<SavedParams[]>([])
  const [selectedParamsId, setSelectedParamsId] = useState<number | null>(null)
  const [snapshots, setSnapshots] = useState<Snapshot[]>([])
  const [loading, setLoading] = useState(true)

  const fetchParams = async () => {
    try {
      const response = await fetch('/api/chromatography/params?limit=20')
      const data = await response.json()
      if (data.success) {
        setParamsList(data.data)
      }
    } catch (error) {
      console.error('Failed to fetch params:', error)
    } finally {
      setLoading(false)
    }
  }

  const fetchSnapshots = async (paramsId: number) => {
    try {
      const response = await fetch(`/api/chromatography/snapshot/params/${paramsId}`)
      const data = await response.json()
      if (data.success) {
        setSnapshots(data.data)
      }
    } catch (error) {
      console.error('Failed to fetch snapshots:', error)
    }
  }

  useEffect(() => {
    fetchParams()
    const interval = setInterval(fetchParams, 5000)
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    if (selectedParamsId) {
      fetchSnapshots(selectedParamsId)
    } else {
      setSnapshots([])
    }
  }, [selectedParamsId])

  const handleDeleteParams = async (id: number) => {
    if (!confirm('Delete these parameters and all associated snapshots?')) return

    try {
      await fetch(`/api/chromatography/params/${id}`, { method: 'DELETE' })
      setParamsList(paramsList.filter((p) => p.id !== id))
      if (selectedParamsId === id) {
        setSelectedParamsId(null)
      }
    } catch (error) {
      console.error('Failed to delete params:', error)
    }
  }

  const handleLoadParams = (params: SavedParams) => {
    onLoadParams({
      flowRate: params.flowRate,
      gradientStart: params.gradientStart,
      gradientEnd: params.gradientEnd,
      gradientDuration: params.gradientDuration,
      columnLength: params.columnLength,
      particleSize: params.particleSize,
    })
  }

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return 'N/A'
    return new Date(dateStr).toLocaleString()
  }

  return (
    <div className="bg-slate-800 rounded-lg border border-slate-700 overflow-hidden h-full flex flex-col">
      <div className="bg-slate-700 px-4 py-3 border-b border-slate-600">
        <h3 className="text-white font-semibold text-lg">Simulation History</h3>
        <p className="text-slate-400 text-sm">Saved parameters and snapshots</p>
      </div>

      <div className="p-4 flex-1 overflow-y-auto">
        {loading ? (
          <div className="text-center text-slate-400 py-8">Loading...</div>
        ) : paramsList.length === 0 ? (
          <div className="text-center text-slate-400 py-8">
            <Clock className="mx-auto mb-2 opacity-50" size={32} />
            <p>No saved parameters yet</p>
            <p className="text-sm mt-1">Run a simulation and save to see history</p>
          </div>
        ) : (
          <div className="space-y-3">
            {paramsList.map((params) => (
              <div
                key={params.id}
                className={`bg-slate-900 rounded-lg p-3 border transition-all cursor-pointer ${
                  selectedParamsId === params.id
                    ? 'border-cyan-500 ring-1 ring-cyan-500'
                    : 'border-slate-700 hover:border-slate-600'
                }`}
                onClick={() => setSelectedParamsId(selectedParamsId === params.id ? null : params.id)}
              >
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <span className="text-cyan-400 font-mono font-bold">#{params.id}</span>
                    <span className="text-slate-500 text-xs ml-2">{formatDate(params.created_at)}</span>
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        handleLoadParams(params)
                      }}
                      className="p-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white transition-colors disabled:opacity-50"
                      disabled={isRunning}
                      title="Load parameters"
                    >
                      <Play size={14} />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        handleDeleteParams(params.id)
                      }}
                      className="p-1.5 rounded bg-red-600 hover:bg-red-500 text-white transition-colors"
                      title="Delete"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="flex items-center gap-1 text-slate-400">
                    <Droplets size={12} className="text-cyan-400" />
                    Flow: {params.flowRate.toFixed(1)}
                  </div>
                  <div className="flex items-center gap-1 text-slate-400">
                    <Ruler size={12} className="text-amber-400" />
                    Length: {params.columnLength}cm
                  </div>
                  <div className="text-slate-400">
                    Gradient: {params.gradientStart.toFixed(2)}-{params.gradientEnd.toFixed(2)}M
                  </div>
                </div>

                {selectedParamsId === params.id && snapshots.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-slate-700">
                    <div className="text-slate-300 text-xs font-medium mb-2">
                      Snapshots ({snapshots.length})
                    </div>
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                      {snapshots.map((snap) => (
                        <div
                          key={snap.id}
                          className="text-xs bg-slate-800 p-2 rounded"
                        >
                          <div className="flex justify-between items-center mb-1">
                            <span className="text-slate-400 font-medium">
                              t = {snap.time.toFixed(1)} min
                            </span>
                            <span
                              className={`font-bold ${
                                snap.resolution >= 1.5
                                  ? 'text-green-400'
                                  : snap.resolution >= 1.0
                                    ? 'text-yellow-400'
                                    : 'text-red-400'
                              }`}
                            >
                              Rs: {snap.resolution.toFixed(2)}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-1 text-slate-500">
                            <div>Plates: {Math.round(snap.theoreticalPlates || 0)}
                            </div>
                            <div>Load: {((snap.overloadFactor || 0) * 100).toFixed(0)}%
                            </div>
                          </div>
                          {snap.peakParameters && snap.peakParameters.length > 0 && snap.peakParameters[0]?.retentionTime > 0 && (
                            <div className="mt-1 pt-1 border-t border-slate-700 text-slate-500">
                              {snap.peakParameters.slice(0, 2).filter(p => p.retentionTime > 0).map((peak, idx) => (
                                <span key={idx} className="block">
                                  P{idx + 1}: tR={peak.retentionTime.toFixed(1)}min, w={peak.peakWidth.toFixed(2)}min
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
