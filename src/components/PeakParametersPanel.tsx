import { useState, useEffect } from 'react'
import { Activity, TrendingUp, BarChart3, AlertCircle, Calculator } from 'lucide-react'
import { PROTEINS, type SimulationState, type PeakParameters } from '@/lib/simulationEngine'

interface PeakParametersPanelProps {
  simulationState: SimulationState
  isRunning: boolean
}

interface ResolutionCalcResult {
  resolution: number
  peak1Plates: number
  peak2Plates: number
  selectivity: number
  resolutionQuality: string
  recommendations: string[]
}

export default function PeakParametersPanel({ simulationState, isRunning }: PeakParametersPanelProps) {
  const [selectedPeak1, setSelectedPeak1] = useState(0)
  const [selectedPeak2, setSelectedPeak2] = useState(1)
  const [resolutionResult, setResolutionResult] = useState<ResolutionCalcResult | null>(null)
  const [loading, setLoading] = useState(false)

  const calculateResolution = async () => {
    const peak1 = simulationState.peakParameters[selectedPeak1]
    const peak2 = simulationState.peakParameters[selectedPeak2]

    if (!peak1 || !peak2 || peak1.retentionTime === 0 || peak2.retentionTime === 0) {
      return
    }

    setLoading(true)
    try {
      const response = await fetch('/api/chromatography/calculate/resolution', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          peak1: { retentionTime: peak1.retentionTime, peakWidth: peak1.peakWidth },
          peak2: { retentionTime: peak2.retentionTime, peakWidth: peak2.peakWidth },
        }),
      })
      const data = await response.json()
      if (data.success) {
        setResolutionResult(data.data)
      }
    } catch (error) {
      console.error('Failed to calculate resolution:', error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (simulationState.resolution > 0) {
      setResolutionResult({
        resolution: simulationState.resolution,
        peak1Plates: simulationState.peakParameters[selectedPeak1]?.plates || 0,
        peak2Plates: simulationState.peakParameters[selectedPeak2]?.plates || 0,
        selectivity: 1,
        resolutionQuality: getResolutionQuality(simulationState.resolution),
        recommendations: getRecommendations(simulationState.resolution),
      })
    }
  }, [simulationState.resolution, simulationState.peakParameters, selectedPeak1, selectedPeak2])

  const getResolutionQuality = (rs: number): string => {
    if (rs >= 2.0) return 'Excellent'
    if (rs >= 1.5) return 'Baseline'
    if (rs >= 1.0) return 'Good'
    if (rs >= 0.5) return 'Fair'
    return 'Poor'
  }

  const getRecommendations = (rs: number): string[] => {
    const recs: string[] = []
    if (rs < 1.5) {
      recs.push('Increase column length')
      recs.push('Reduce flow rate')
    }
    return recs
  }

  const getQualityColor = (quality: string): string => {
    switch (quality) {
      case 'Excellent': return 'text-green-400'
      case 'Baseline': return 'text-emerald-400'
      case 'Good': return 'text-yellow-400'
      case 'Fair': return 'text-orange-400'
      default: return 'text-red-400'
    }
  }

  const getQualityBg = (quality: string): string => {
    switch (quality) {
      case 'Excellent': return 'bg-green-900/30 border-green-700'
      case 'Baseline': return 'bg-emerald-900/30 border-emerald-700'
      case 'Good': return 'bg-yellow-900/30 border-yellow-700'
      case 'Fair': return 'bg-orange-900/30 border-orange-700'
      default: return 'bg-red-900/30 border-red-700'
    }
  }

  return (
    <div className="bg-slate-900 rounded-lg overflow-hidden border border-slate-700">
      <div className="bg-slate-800 px-4 py-3 border-b border-slate-700">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-white font-semibold flex items-center gap-2">
              <BarChart3 size={18} className="text-cyan-400" />
              Peak Parameters
            </h3>
            <p className="text-slate-400 text-sm">Detailed peak analysis and resolution calculation</p>
          </div>
        </div>
      </div>

      <div className="p-4 space-y-4">
        <div className="grid grid-cols-2 gap-2">
          {PROTEINS.map((protein, index) => {
            const peak = simulationState.peakParameters[index]
            const hasPeak = peak && peak.retentionTime > 0

            return (
              <div
                key={protein.name}
                className={`p-3 rounded-lg border ${hasPeak ? 'bg-slate-800/50 border-slate-600' : 'bg-slate-800/20 border-slate-700/50 opacity-60'}`}
              >
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: protein.color }} />
                  <span className="text-white text-sm font-medium">{protein.name}</span>
                </div>

                <div className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-400">tR</span>
                    <span className="text-white font-mono">{hasPeak ? peak.retentionTime.toFixed(2) : '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Width</span>
                    <span className="text-white font-mono">{hasPeak ? peak.peakWidth.toFixed(2) : '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Plates</span>
                    <span className="text-white font-mono">{hasPeak ? Math.round(peak.plates) : '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Area</span>
                    <span className="text-white font-mono">{hasPeak ? peak.peakArea.toFixed(1) : '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Asymmetry</span>
                    <span className="text-white font-mono">{hasPeak ? peak.asymmetry.toFixed(2) : '-'}</span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        <div className="border-t border-slate-700 pt-4">
          <h4 className="text-white text-sm font-medium mb-3 flex items-center gap-2">
            <Calculator size={16} className="text-violet-400" />
            Resolution Calculator
          </h4>

          <div className="grid grid-cols-2 gap-3 mb-3">
            <div>
              <label className="text-slate-400 text-xs mb-1 block">Peak 1</label>
              <select
                value={selectedPeak1}
                onChange={(e) => setSelectedPeak1(parseInt(e.target.value))}
                className="w-full bg-slate-800 border border-slate-600 rounded px-2 py-1.5 text-white text-sm"
              >
                {PROTEINS.map((p, i) => (
                  <option key={i} value={i}>{p.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-slate-400 text-xs mb-1 block">Peak 2</label>
              <select
                value={selectedPeak2}
                onChange={(e) => setSelectedPeak2(parseInt(e.target.value))}
                className="w-full bg-slate-800 border border-slate-600 rounded px-2 py-1.5 text-white text-sm"
              >
                {PROTEINS.map((p, i) => (
                  <option key={i} value={i}>{p.name}</option>
                ))}
              </select>
            </div>
          </div>

          <button
            onClick={calculateResolution}
            disabled={isRunning || loading}
            className="w-full bg-violet-600 hover:bg-violet-500 disabled:bg-slate-700 disabled:cursor-not-allowed text-white text-sm py-2 rounded-lg transition-colors flex items-center justify-center gap-2"
          >
            {loading ? (
              <Activity size={16} className="animate-spin" />
            ) : (
              <TrendingUp size={16} />
            )}
            Calculate Resolution
          </button>
        </div>

        {resolutionResult && (
          <div className={`p-4 rounded-lg border ${getQualityBg(resolutionResult.resolutionQuality)}`}>
            <div className="flex items-center justify-between mb-3">
              <span className="text-slate-300 text-sm">Resolution Quality</span>
              <span className={`font-bold text-lg ${getQualityColor(resolutionResult.resolutionQuality)}`}>
                {resolutionResult.resolutionQuality}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <span className="text-slate-400 text-xs">Rs</span>
                <div className="text-white font-mono text-lg">{resolutionResult.resolution.toFixed(2)}</div>
              </div>
              <div>
                <span className="text-slate-400 text-xs">Selectivity</span>
                <div className="text-white font-mono text-lg">{resolutionResult.selectivity.toFixed(2)}</div>
              </div>
            </div>

            {resolutionResult.recommendations.length > 0 && (
              <div className="mt-3 pt-3 border-t border-slate-700">
                <div className="flex items-start gap-2">
                  <AlertCircle size={14} className="text-amber-400 mt-0.5 flex-shrink-0" />
                  <div className="text-xs text-slate-400 space-y-1">
                    {resolutionResult.recommendations.map((rec, i) => (
                      <div key={i}>• {rec}</div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="border-t border-slate-700 pt-4">
          <h4 className="text-white text-sm font-medium mb-3">Van Deemter Components</h4>
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Eddy Diffusion (A)</span>
              <span className="text-white font-mono">{(simulationState.peakBroadening?.eddyDiffusion || 0).toFixed(4)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Molecular Diffusion (B/u)</span>
              <span className="text-white font-mono">{(simulationState.peakBroadening?.molecularDiffusion || 0).toFixed(4)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Mass Transfer (C·u)</span>
              <span className="text-white font-mono">{(simulationState.peakBroadening?.massTransferContribution || 0).toFixed(4)}</span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-700">
              <span className="text-slate-300">Total HETP</span>
              <span className="text-cyan-400 font-mono font-bold">{(simulationState.peakBroadening?.totalHETP || 0).toFixed(4)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
