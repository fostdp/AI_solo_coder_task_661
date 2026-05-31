import { Play, Pause, RotateCcw, Save, Download } from 'lucide-react'
import { type SimulationParams } from '@/lib/simulationEngine'

interface ControlPanelProps {
  params: SimulationParams
  setParams: (params: SimulationParams) => void
  isRunning: boolean
  setIsRunning: (running: boolean) => void
  onReset: () => void
  onSave: () => void
  onSaveSnapshot: () => void
  simulationTime: number
  currentGradient: number
  resolution: number
  savedParamsId: number | null
  overloadFactor: number
  theoreticalPlates: number
  HETP: number
}

export default function ControlPanel({
  params,
  setParams,
  isRunning,
  setIsRunning,
  onReset,
  onSave,
  onSaveSnapshot,
  simulationTime,
  currentGradient,
  resolution,
  savedParamsId,
  overloadFactor,
  theoreticalPlates,
  HETP,
}: ControlPanelProps) {
  const handleParamChange = (key: keyof SimulationParams, value: number) => {
    setParams({
      ...params,
      [key]: value,
    })
  }

  const sliderConfigs = [
    {
      key: 'flowRate' as const,
      label: 'Flow Rate',
      unit: 'mL/min',
      min: 0.1,
      max: 5.0,
      step: 0.1,
      description: 'Mobile phase flow velocity',
    },
    {
      key: 'gradientStart' as const,
      label: 'Gradient Start',
      unit: 'M',
      min: 0.0,
      max: 0.5,
      step: 0.01,
      description: 'Initial eluent concentration',
    },
    {
      key: 'gradientEnd' as const,
      label: 'Gradient End',
      unit: 'M',
      min: 0.5,
      max: 2.0,
      step: 0.01,
      description: 'Final eluent concentration',
    },
    {
      key: 'gradientDuration' as const,
      label: 'Gradient Duration',
      unit: 'min',
      min: 5,
      max: 30,
      step: 1,
      description: 'Time to complete gradient',
    },
    {
      key: 'columnLength' as const,
      label: 'Column Length',
      unit: 'cm',
      min: 5,
      max: 30,
      step: 1,
      description: 'Length of chromatography column',
    },
    {
      key: 'particleSize' as const,
      label: 'Particle Size',
      unit: 'μm',
      min: 5,
      max: 50,
      step: 1,
      description: 'Resin particle diameter',
    },
  ]

  return (
    <div className="bg-slate-800 rounded-lg border border-slate-700 overflow-hidden">
      <div className="bg-slate-700 px-4 py-3 border-b border-slate-600">
        <h3 className="text-white font-semibold text-lg">Simulation Controls</h3>
        <p className="text-slate-400 text-sm">Adjust parameters and run the separation</p>
      </div>

      <div className="p-4 space-y-6">
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-slate-900 rounded-lg p-3 text-center">
            <div className="text-slate-400 text-xs uppercase tracking-wide">Time</div>
            <div className="text-2xl font-bold text-white">{simulationTime.toFixed(1)}</div>
            <div className="text-slate-500 text-xs">minutes</div>
          </div>
          <div className="bg-slate-900 rounded-lg p-3 text-center">
            <div className="text-slate-400 text-xs uppercase tracking-wide">Gradient</div>
            <div className="text-2xl font-bold text-cyan-400">{currentGradient.toFixed(2)}</div>
            <div className="text-slate-500 text-xs">Molar</div>
          </div>
          <div className="bg-slate-900 rounded-lg p-3 text-center">
            <div className="text-slate-400 text-xs uppercase tracking-wide">Resolution</div>
            <div className={`text-2xl font-bold ${resolution >= 1.5 ? 'text-green-400' : resolution >= 1.0 ? 'text-yellow-400' : 'text-red-400'}`}>
              {resolution.toFixed(2)}
            </div>
            <div className="text-slate-500 text-xs">Rs</div>
          </div>
        </div>

        {resolution > 0 && (
          <div className={`text-sm p-3 rounded-lg ${resolution >= 1.5 ? 'bg-green-900/30 text-green-300 border border-green-700' : resolution >= 1.0 ? 'bg-yellow-900/30 text-yellow-300 border border-yellow-700' : 'bg-red-900/30 text-red-300 border border-red-700'}`}>
            {resolution >= 1.5 ? '✓ Good separation achieved!' : resolution >= 1.0 ? '⚠ Moderate separation - optimize parameters' : '✗ Poor separation - adjust gradient or flow rate'}
          </div>
        )}

        <div className="flex gap-2">
          <button
            onClick={() => setIsRunning(!isRunning)}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg font-medium transition-all ${
              isRunning
                ? 'bg-amber-600 hover:bg-amber-700 text-white'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
            }`}
          >
            {isRunning ? <Pause size={18} /> : <Play size={18} />}
            {isRunning ? 'Pause' : 'Start'}
          </button>
          <button
            onClick={onReset}
            className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg font-medium bg-slate-600 hover:bg-slate-500 text-white transition-all"
          >
            <RotateCcw size={18} />
            Reset
          </button>
        </div>

        <div className="space-y-4 pt-2">
          <h4 className="text-slate-300 font-medium text-sm uppercase tracking-wide">Parameters</h4>
          
          {sliderConfigs.map((config) => (
            <div key={config.key} className="space-y-1.5">
              <div className="flex justify-between items-center">
                <label className="text-slate-300 text-sm font-medium">{config.label}</label>
                <span className="text-cyan-400 font-mono text-sm">
                  {params[config.key].toFixed(config.step < 0.1 ? 2 : 1)} {config.unit}
                </span>
              </div>
              <input
                type="range"
                min={config.min}
                max={config.max}
                step={config.step}
                value={params[config.key]}
                onChange={(e) => handleParamChange(config.key, parseFloat(e.target.value))}
                className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-cyan-500"
                disabled={isRunning}
              />
              <p className="text-slate-500 text-xs">{config.description}</p>
            </div>
          ))}
        </div>

        <div className="flex gap-2 pt-2">
          <button
            onClick={onSave}
            className="flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-lg font-medium bg-blue-600 hover:bg-blue-700 text-white text-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            disabled={isRunning}
          >
            <Save size={16} />
            Save Params
          </button>
          <button
            onClick={onSaveSnapshot}
            className="flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-lg font-medium bg-purple-600 hover:bg-purple-700 text-white text-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            disabled={!savedParamsId || simulationTime < 0.1}
          >
            <Download size={16} />
            Save Snapshot
          </button>
        </div>

        {savedParamsId && (
          <div className="text-center text-slate-400 text-xs">
            Parameters ID: <span className="text-cyan-400 font-mono">#{savedParamsId}</span>
          </div>
        )}
      </div>
    </div>
  )
}
