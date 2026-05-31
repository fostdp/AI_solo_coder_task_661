import { useState } from 'react'
import { ArrowUpRight, AlertTriangle, CheckCircle, FlaskConical, Gauge, Droplets, Scale } from 'lucide-react'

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

export default function ScaleUpPanel() {
  const [smallColumnDiameter, setSmallColumnDiameter] = useState(1.0)
  const [largeColumnDiameter, setLargeColumnDiameter] = useState(5.0)
  const [smallColumnLength, setSmallColumnLength] = useState(10)
  const [largeColumnLength, setLargeColumnLength] = useState(15)
  const [smallFlowRate, setSmallFlowRate] = useState(1.0)
  const [targetResolution, setTargetResolution] = useState(1.5)
  const [smallSampleLoad, setSmallSampleLoad] = useState(100)

  const [result, setResult] = useState<ScaleUpResult | null>(null)
  const [loading, setLoading] = useState(false)

  const calculateScaleUp = async () => {
    setLoading(true)
    try {
      const response = await fetch('/api/chromatography/scaleup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          smallColumnDiameter,
          largeColumnDiameter,
          smallColumnLength,
          largeColumnLength,
          smallFlowRate,
          targetResolution,
          smallSampleLoad,
        }),
      })
      const data = await response.json()
      if (data.success) {
        setResult(data.data)
      }
    } catch (error) {
      console.error('Failed to calculate scale-up:', error)
    } finally {
      setLoading(false)
    }
  }

  const getWarningLevel = (warnings: string[]): 'low' | 'medium' | 'high' => {
    if (warnings.length === 0) return 'low'
    if (warnings.length >= 2) return 'high'
    return 'medium'
  }

  return (
    <div className="bg-slate-900 rounded-lg overflow-hidden border border-slate-700">
      <div className="bg-slate-800 px-4 py-3 border-b border-slate-700">
        <div className="flex items-center gap-2">
          <ArrowUpRight size={18} className="text-emerald-400" />
          <h3 className="text-white font-semibold">Process Scale-Up Calculator</h3>
        </div>
        <p className="text-slate-400 text-sm mt-1">
          Calculate optimal scale-up parameters while maintaining linear velocity
        </p>
      </div>

      <div className="p-4 space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-medium text-white mb-2">
              <FlaskConical size={16} className="text-blue-400" />
              Small-Scale Column
            </div>

            <div>
              <label className="text-slate-400 text-xs mb-1 block">Diameter (cm)</label>
              <input
                type="number"
                value={smallColumnDiameter}
                onChange={(e) => setSmallColumnDiameter(parseFloat(e.target.value) || 0)}
                step="0.1"
                min="0.1"
                className="w-full bg-slate-800 border border-slate-600 rounded px-3 py-2 text-white text-sm"
              />
            </div>

            <div>
              <label className="text-slate-400 text-xs mb-1 block">Length (cm)</label>
              <input
                type="number"
                value={smallColumnLength}
                onChange={(e) => setSmallColumnLength(parseFloat(e.target.value) || 0)}
                step="1"
                min="1"
                className="w-full bg-slate-800 border border-slate-600 rounded px-3 py-2 text-white text-sm"
              />
            </div>

            <div>
              <label className="text-slate-400 text-xs mb-1 block">Flow Rate (mL/min)</label>
              <input
                type="number"
                value={smallFlowRate}
                onChange={(e) => setSmallFlowRate(parseFloat(e.target.value) || 0)}
                step="0.1"
                min="0.1"
                className="w-full bg-slate-800 border border-slate-600 rounded px-3 py-2 text-white text-sm"
              />
            </div>

            <div>
              <label className="text-slate-400 text-xs mb-1 block">Sample Load (mg)</label>
              <input
                type="number"
                value={smallSampleLoad}
                onChange={(e) => setSmallSampleLoad(parseFloat(e.target.value) || 0)}
                step="10"
                min="1"
                className="w-full bg-slate-800 border border-slate-600 rounded px-3 py-2 text-white text-sm"
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-medium text-white mb-2">
              <Scale size={16} className="text-emerald-400" />
              Large-Scale Column
            </div>

            <div>
              <label className="text-slate-400 text-xs mb-1 block">Diameter (cm)</label>
              <input
                type="number"
                value={largeColumnDiameter}
                onChange={(e) => setLargeColumnDiameter(parseFloat(e.target.value) || 0)}
                step="0.5"
                min="0.1"
                className="w-full bg-slate-800 border border-slate-600 rounded px-3 py-2 text-white text-sm"
              />
            </div>

            <div>
              <label className="text-slate-400 text-xs mb-1 block">Length (cm)</label>
              <input
                type="number"
                value={largeColumnLength}
                onChange={(e) => setLargeColumnLength(parseFloat(e.target.value) || 0)}
                step="1"
                min="1"
                className="w-full bg-slate-800 border border-slate-600 rounded px-3 py-2 text-white text-sm"
              />
            </div>

            <div>
              <label className="text-slate-400 text-xs mb-1 block">Target Resolution</label>
              <input
                type="number"
                value={targetResolution}
                onChange={(e) => setTargetResolution(parseFloat(e.target.value) || 0)}
                step="0.1"
                min="0.1"
                max="5"
                className="w-full bg-slate-800 border border-slate-600 rounded px-3 py-2 text-white text-sm"
              />
            </div>
          </div>
        </div>

        <button
          onClick={calculateScaleUp}
          disabled={loading}
          className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 disabled:cursor-not-allowed text-white py-2.5 rounded-lg transition-colors font-medium flex items-center justify-center gap-2"
        >
          {loading ? (
            <span className="animate-pulse">Calculating...</span>
          ) : (
            <>
              <Gauge size={16} />
              Calculate Scale-Up
            </>
          )}
        </button>

        {result && (
          <div className="mt-4 pt-4 border-t border-slate-700">
            <div className="grid grid-cols-3 gap-3 mb-4">
              <div className="bg-slate-800/50 p-3 rounded-lg border border-slate-700">
                <div className="text-slate-400 text-xs mb-1">Linear Velocity</div>
                <div className="text-white font-mono text-lg">{result.linearVelocity.toFixed(2)}</div>
                <div className="text-slate-500 text-xs">cm/min</div>
              </div>
              <div className="bg-slate-800/50 p-3 rounded-lg border border-slate-700">
                <div className="text-slate-400 text-xs mb-1">Scale Factor</div>
                <div className="text-emerald-400 font-mono text-lg">{result.scaleFactor.toFixed(1)}x</div>
                <div className="text-slate-500 text-xs">cross-section</div>
              </div>
              <div className="bg-slate-800/50 p-3 rounded-lg border border-slate-700">
                <div className="text-slate-400 text-xs mb-1">Volume Scale</div>
                <div className="text-cyan-400 font-mono text-lg">{result.volumeScaleFactor.toFixed(1)}x</div>
                <div className="text-slate-500 text-xs">column volume</div>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-3">
              <div className="bg-gradient-to-br from-blue-900/30 to-blue-800/20 p-3 rounded-lg border border-blue-700/50">
                <div className="text-blue-400 text-xs mb-1 flex items-center gap-1">
                  <Droplets size={12} />
                  Flow Rate
                </div>
                <div className="text-white font-mono text-xl">{result.largeFlowRate.toFixed(1)}</div>
                <div className="text-blue-300/60 text-xs">mL/min</div>
              </div>

              <div className="bg-gradient-to-br from-violet-900/30 to-violet-800/20 p-3 rounded-lg border border-violet-700/50">
                <div className="text-violet-400 text-xs mb-1">Sample Load</div>
                <div className="text-white font-mono text-xl">{result.largeSampleLoad.toFixed(0)}</div>
                <div className="text-violet-300/60 text-xs">mg</div>
              </div>

              <div className="bg-gradient-to-br from-amber-900/30 to-amber-800/20 p-3 rounded-lg border border-amber-700/50">
                <div className="text-amber-400 text-xs mb-1">Residence Time</div>
                <div className="text-white font-mono text-xl">{result.residenceTime.toFixed(1)}</div>
                <div className="text-amber-300/60 text-xs">min</div>
              </div>

              <div className="bg-gradient-to-br from-emerald-900/30 to-emerald-800/20 p-3 rounded-lg border border-emerald-700/50">
                <div className="text-emerald-400 text-xs mb-1">Expected Rs</div>
                <div className="text-white font-mono text-xl">{result.expectedResolution.toFixed(2)}</div>
                <div className="text-emerald-300/60 text-xs">resolution</div>
              </div>
            </div>

            {result.warnings.length > 0 && (
              <div className={`mt-4 p-3 rounded-lg border ${
                getWarningLevel(result.warnings) === 'high'
                  ? 'bg-red-900/30 border-red-700'
                  : getWarningLevel(result.warnings) === 'medium'
                    ? 'bg-amber-900/30 border-amber-700'
                    : 'bg-blue-900/30 border-blue-700'
              }`}>
                <div className="flex items-center gap-2 mb-2">
                  {getWarningLevel(result.warnings) === 'low' ? (
                    <CheckCircle size={16} className="text-blue-400" />
                  ) : (
                    <AlertTriangle size={16} className={getWarningLevel(result.warnings) === 'high' ? 'text-red-400' : 'text-amber-400'} />
                  )}
                  <span className={`text-sm font-medium ${
                    getWarningLevel(result.warnings) === 'high'
                      ? 'text-red-400'
                      : getWarningLevel(result.warnings) === 'medium'
                        ? 'text-amber-400'
                        : 'text-blue-400'
                  }`}>
                    {result.warnings.length} Consideration{result.warnings.length > 1 ? 's' : ''}
                  </span>
                </div>
                <ul className="space-y-1">
                  {result.warnings.map((warning, i) => (
                    <li key={i} className="text-slate-300 text-xs flex items-start gap-2">
                      <span className="text-slate-500">•</span>
                      {warning}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
