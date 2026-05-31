import { useState, useEffect, useRef } from 'react'
import { GitCompare, Plus, X, ZoomIn, ZoomOut, RotateCcw, Download } from 'lucide-react'
import { PROTEINS } from '@/lib/simulationEngine'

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

interface ChromatogramComparisonProps {
  snapshots: SnapshotData[]
  onClose?: () => void
}

export default function ChromatogramComparison({ snapshots, onClose }: ChromatogramComparisonProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [selectedSnapshots, setSelectedSnapshots] = useState<number[]>([])
  const [zoom, setZoom] = useState(1)
  const [offset, setOffset] = useState(0)

  const colors = [
    '#ef4444', '#3b82f6', '#22c55e', '#f59e0b',
    '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16'
  ]

  const toggleSnapshot = (id: number) => {
    setSelectedSnapshots(prev =>
      prev.includes(id)
        ? prev.filter(s => s !== id)
        : prev.length < 4 ? [...prev, id] : prev
    )
  }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const draw = () => {
      const width = canvas.width
      const height = canvas.height

      ctx.clearRect(0, 0, width, height)

      const bgGradient = ctx.createLinearGradient(0, 0, 0, height)
      bgGradient.addColorStop(0, '#1e293b')
      bgGradient.addColorStop(1, '#0f172a')
      ctx.fillStyle = bgGradient
      ctx.fillRect(0, 0, width, height)

      const chartLeft = 80
      const chartRight = width - 40
      const chartTop = 50
      const chartBottom = height - 80
      const chartWidth = chartRight - chartLeft
      const chartHeight = chartBottom - chartTop

      ctx.strokeStyle = '#334155'
      ctx.lineWidth = 1

      for (let i = 0; i <= 10; i++) {
        const y = chartTop + (chartHeight / 10) * i
        ctx.beginPath()
        ctx.moveTo(chartLeft, y)
        ctx.lineTo(chartRight, y)
        ctx.stroke()

        ctx.fillStyle = '#94a3b8'
        ctx.font = '10px sans-serif'
        ctx.textAlign = 'right'
        const value = (1 - i * 0.1) * zoom
        ctx.fillText(value.toFixed(2), chartLeft - 10, y + 3)
      }

      const maxTime = Math.max(
        ...selectedSnapshots.map(id => {
          const snap = snapshots.find(s => s.id === id)
          return snap?.time || 10
        }),
        10
      )

      const visibleStartTime = offset
      const visibleEndTime = visibleStartTime + maxTime * (1 / zoom)
      const timeRange = visibleEndTime - visibleStartTime

      for (let t = Math.ceil(visibleStartTime); t <= visibleEndTime; t += 2) {
        const normalizedT = (t - visibleStartTime) / timeRange
        const x = chartLeft + normalizedT * chartWidth
        if (x >= chartLeft && x <= chartRight) {
          ctx.beginPath()
          ctx.moveTo(x, chartTop)
          ctx.lineTo(x, chartBottom)
          ctx.strokeStyle = 'rgba(51, 65, 85, 0.5)'
          ctx.stroke()

          ctx.fillStyle = '#94a3b8'
          ctx.font = '10px sans-serif'
          ctx.textAlign = 'center'
          ctx.fillText(t.toString(), x, chartBottom + 20)
        }
      }

      selectedSnapshots.forEach((snapshotId, snapIndex) => {
        const snapshot = snapshots.find(s => s.id === snapshotId)
        if (!snapshot) return

        const color = colors[snapIndex % colors.length]

        PROTEINS.forEach((protein, pIndex) => {
          const peak = snapshot.peakParameters?.[pIndex]
          if (!peak || peak.retentionTime === 0) return

          const normalizedTime = (peak.retentionTime - visibleStartTime) / timeRange
          if (normalizedTime < 0 || normalizedTime > 1) return

          const x = chartLeft + normalizedTime * chartWidth
          const sigma = peak.peakWidth / 2.355
          const amplitude = Math.min(peak.peakHeight * zoom, 1)

          ctx.strokeStyle = color
          ctx.lineWidth = 2
          ctx.beginPath()

          let started = false
          for (let t = visibleStartTime; t <= visibleEndTime; t += 0.1) {
            const nt = (t - visibleStartTime) / timeRange
            const plotX = chartLeft + nt * chartWidth
            const gaussianValue = amplitude * Math.exp(-Math.pow((t - peak.retentionTime) / sigma, 2) / 2)
            const y = chartTop + (1 - gaussianValue) * chartHeight

            if (!started) {
              ctx.moveTo(plotX, y)
              started = true
            } else {
              ctx.lineTo(plotX, y)
            }
          }
          ctx.stroke()

          ctx.fillStyle = `${color}22`
          ctx.beginPath()
          started = false
          let firstX = chartLeft
          for (let t = visibleStartTime; t <= visibleEndTime; t += 0.1) {
            const nt = (t - visibleStartTime) / timeRange
            const plotX = chartLeft + nt * chartWidth
            const gaussianValue = amplitude * Math.exp(-Math.pow((t - peak.retentionTime) / sigma, 2) / 2)
            const y = chartTop + (1 - gaussianValue) * chartHeight

            if (!started) {
              firstX = plotX
              ctx.moveTo(plotX, y)
              started = true
            } else {
              ctx.lineTo(plotX, y)
            }
          }
          if (started) {
            ctx.lineTo(chartLeft + ((visibleEndTime - visibleStartTime) / timeRange) * chartWidth, chartBottom)
            ctx.lineTo(firstX, chartBottom)
            ctx.closePath()
            ctx.fill()
          }
        })
      })

      ctx.strokeStyle = '#f8fafc'
      ctx.lineWidth = 2
      ctx.strokeRect(chartLeft, chartTop, chartWidth, chartHeight)

      ctx.fillStyle = '#f8fafc'
      ctx.font = 'bold 12px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('Time (min)', width / 2, height - 20)

      ctx.save()
      ctx.translate(20, height / 2)
      ctx.rotate(-Math.PI / 2)
      ctx.fillText('Normalized Response', 0, 0)
      ctx.restore()

      ctx.fillStyle = '#f8fafc'
      ctx.font = 'bold 14px sans-serif'
      ctx.textAlign = 'left'
      ctx.fillText('Chromatogram Comparison', chartLeft, 30)

      if (selectedSnapshots.length > 0) {
        const legendX = chartLeft + 10
        const legendY = chartTop + 10

        selectedSnapshots.forEach((snapshotId, idx) => {
          const snapshot = snapshots.find(s => s.id === snapshotId)
          if (!snapshot) return

          const y = legendY + idx * 22
          ctx.fillStyle = colors[idx % colors.length]
          ctx.fillRect(legendX, y, 12, 12)
          ctx.fillStyle = '#cbd5e1'
          ctx.font = '11px sans-serif'
          ctx.fillText(
            `${snapshot.name || `Snapshot ${snapshotId}`} (Rs: ${snapshot.resolution.toFixed(2)})`,
            legendX + 18,
            y + 10
          )
        })
      }
    }

    draw()
  }, [selectedSnapshots, snapshots, zoom, offset])

  const exportImage = () => {
    const canvas = canvasRef.current
    if (!canvas) return

    const link = document.createElement('a')
    link.download = 'chromatogram-comparison.png'
    link.href = canvas.toDataURL('image/png')
    link.click()
  }

  return (
    <div className="bg-slate-900 rounded-lg overflow-hidden border border-slate-700">
      <div className="bg-slate-800 px-4 py-3 border-b border-slate-700">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <GitCompare size={18} className="text-cyan-400" />
            <h3 className="text-white font-semibold">Chromatogram Comparison</h3>
          </div>
          {onClose && (
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-white transition-colors"
            >
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      <div className="p-4">
        <div className="flex flex-wrap gap-2 mb-4">
          {snapshots.map((snapshot) => (
            <button
              key={snapshot.id}
              onClick={() => toggleSnapshot(snapshot.id)}
              className={`px-3 py-1.5 rounded-lg text-sm transition-all flex items-center gap-2 ${
                selectedSnapshots.includes(snapshot.id)
                  ? 'bg-cyan-600 text-white'
                  : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
              }`}
            >
              <Plus size={14} />
              {snapshot.name || `Snapshot ${snapshot.id}`}
            </button>
          ))}
        </div>

        <div className="flex gap-2 mb-4">
          <button
            onClick={() => setZoom(z => Math.min(z * 1.5, 10))}
            className="flex items-center gap-1 px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-white rounded text-sm transition-colors"
          >
            <ZoomIn size={14} /> Zoom In
          </button>
          <button
            onClick={() => setZoom(z => Math.max(z / 1.5, 0.5))}
            className="flex items-center gap-1 px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-white rounded text-sm transition-colors"
          >
            <ZoomOut size={14} /> Zoom Out
          </button>
          <button
            onClick={() => { setZoom(1); setOffset(0) }}
            className="flex items-center gap-1 px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-white rounded text-sm transition-colors"
          >
            <RotateCcw size={14} /> Reset
          </button>
          <button
            onClick={exportImage}
            className="flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-sm transition-colors ml-auto"
          >
            <Download size={14} /> Export PNG
          </button>
        </div>

        <canvas
          ref={canvasRef}
          width={800}
          height={400}
          className="w-full rounded-lg border border-slate-700"
        />

        {selectedSnapshots.length > 1 && (
          <div className="mt-4 p-4 bg-slate-800/50 rounded-lg border border-slate-700">
            <h4 className="text-white text-sm font-medium mb-3">Comparison Metrics</h4>
            <div className="grid grid-cols-4 gap-3">
              {selectedSnapshots.map((snapshotId, idx) => {
                const snapshot = snapshots.find(s => s.id === snapshotId)
                if (!snapshot) return null

                return (
                  <div key={snapshotId} className="text-center">
                    <div
                      className="w-3 h-3 rounded-full mx-auto mb-1"
                      style={{ backgroundColor: colors[idx % colors.length] }}
                    />
                    <div className="text-white text-xs font-medium">
                      {snapshot.name || `Snap ${snapshotId}`}
                    </div>
                    <div className="text-slate-400 text-xs">
                      Rs: {snapshot.resolution.toFixed(2)}
                    </div>
                    <div className="text-slate-400 text-xs">
                      t: {snapshot.time.toFixed(1)} min
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
