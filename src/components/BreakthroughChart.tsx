import { useEffect, useRef, useState, useCallback } from 'react'
import { Download, ZoomIn, ZoomOut, RotateCcw, Eye, EyeOff } from 'lucide-react'
import { PROTEINS, type SimulationState, type SimulationParams, type PeakParameters } from '@/lib/simulationEngine'

interface BreakthroughChartProps {
  simulationState: SimulationState
  params: SimulationParams
  showPeakMarkers?: boolean
}

export default function BreakthroughChart({
  simulationState,
  params,
  showPeakMarkers = true,
}: BreakthroughChartProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const animationRef = useRef<number>(0)
  const [zoom, setZoom] = useState(1)
  const [offset, setOffset] = useState(0)
  const [hoveredPoint, setHoveredPoint] = useState<{ time: number; values: number[] } | null>(null)
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 })
  const [visibleProteins, setVisibleProteins] = useState<Set<number>>(new Set([0, 1, 2, 3]))

  const toggleProtein = (index: number) => {
    setVisibleProteins(prev => {
      const newSet = new Set(prev)
      if (newSet.has(index)) {
        newSet.delete(index)
      } else {
        newSet.add(index)
      }
      return newSet
    })
  }

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current
      if (!canvas) return

      const rect = canvas.getBoundingClientRect()
      const scaleX = canvas.width / rect.width
      const scaleY = canvas.height / rect.height
      const x = (e.clientX - rect.left) * scaleX
      const y = (e.clientY - rect.top) * scaleY

      setMousePos({ x, y })

      const chartLeft = 60
      const chartRight = canvas.width - 30
      const chartTop = 40
      const chartBottom = canvas.height - 60

      if (x >= chartLeft && x <= chartRight && y >= chartTop && y <= chartBottom) {
        const maxTime = Math.max(params.gradientDuration * 1.5, simulationState.time + 2, 10)
        const visibleStartTime = offset
        const visibleEndTime = visibleStartTime + maxTime * (1 / zoom)
        const timeRange = visibleEndTime - visibleStartTime

        const normalizedX = (x - chartLeft) / (chartRight - chartLeft)
        const hoverTime = visibleStartTime + normalizedX * timeRange

        const history = simulationState.breakthroughHistory
        if (history.length > 0) {
          let closestPoint = history[0]
          let minDiff = Math.abs(history[0].time - hoverTime)

          for (const point of history) {
            const diff = Math.abs(point.time - hoverTime)
            if (diff < minDiff) {
              minDiff = diff
              closestPoint = point
            }
          }

          if (minDiff < 0.5) {
            setHoveredPoint(closestPoint)
          } else {
            setHoveredPoint(null)
          }
        }
      } else {
        setHoveredPoint(null)
      }
    },
    [simulationState.breakthroughHistory, params.gradientDuration, simulationState.time, zoom, offset]
  )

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

      const chartLeft = 60
      const chartRight = width - 30
      const chartTop = 40
      const chartBottom = height - 60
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

      const maxTime = Math.max(params.gradientDuration * 1.5, simulationState.time + 2, 10)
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

      const gradientY0 = chartTop + (1 - params.gradientStart / 2) * chartHeight
      const gradientY1 = chartTop + (1 - Math.min(params.gradientEnd, 2) / 2) * chartHeight
      const gradientX1 = chartLeft + Math.min(params.gradientDuration / timeRange, 1) * chartWidth

      ctx.strokeStyle = 'rgba(14, 165, 233, 0.5)'
      ctx.lineWidth = 2
      ctx.setLineDash([5, 5])
      ctx.beginPath()
      ctx.moveTo(chartLeft, gradientY0)
      ctx.lineTo(gradientX1, gradientY1)
      ctx.lineTo(chartRight, gradientY1)
      ctx.stroke()
      ctx.setLineDash([])

      ctx.fillStyle = '#0ea5e9'
      ctx.font = '10px sans-serif'
      ctx.textAlign = 'left'
      ctx.fillText('Eluent Gradient', gradientX1 + 5, gradientY1 - 5)

      const history = simulationState.breakthroughHistory

      PROTEINS.forEach((protein, pIndex) => {
        if (!visibleProteins.has(pIndex) || history.length < 2) return

        ctx.strokeStyle = protein.color
        ctx.lineWidth = 2
        ctx.beginPath()

        let started = false
        for (let i = 0; i < history.length; i++) {
          const point = history[i]
          const normalizedTime = (point.time - visibleStartTime) / timeRange
          if (normalizedTime < 0 || normalizedTime > 1) continue

          const x = chartLeft + normalizedTime * chartWidth
          const y = chartTop + (1 - Math.min(point.values[pIndex] * zoom, 1)) * chartHeight

          if (!started) {
            ctx.moveTo(x, y)
            started = true
          } else {
            ctx.lineTo(x, y)
          }
        }
        ctx.stroke()

        ctx.fillStyle = `${protein.color}33`
        ctx.beginPath()
        started = false
        let firstX = chartLeft
        for (let i = 0; i < history.length; i++) {
          const point = history[i]
          const normalizedTime = (point.time - visibleStartTime) / timeRange
          if (normalizedTime < 0 || normalizedTime > 1) continue

          const x = chartLeft + normalizedTime * chartWidth
          const y = chartTop + (1 - Math.min(point.values[pIndex] * zoom, 1)) * chartHeight

          if (!started) {
            firstX = x
            ctx.moveTo(x, y)
            started = true
          } else {
            ctx.lineTo(x, y)
          }
        }
        if (started) {
          ctx.lineTo(firstX + ((history[history.length - 1].time - visibleStartTime) / timeRange) * chartWidth, chartBottom)
          ctx.lineTo(firstX, chartBottom)
          ctx.closePath()
          ctx.fill()
        }

        if (showPeakMarkers && simulationState.peakParameters[pIndex]) {
          const peak = simulationState.peakParameters[pIndex]
          if (peak.retentionTime > 0) {
            const normalizedPeakTime = (peak.retentionTime - visibleStartTime) / timeRange
            if (normalizedPeakTime >= 0 && normalizedPeakTime <= 1) {
              const peakX = chartLeft + normalizedPeakTime * chartWidth
              const peakY = chartTop + (1 - Math.min(peak.peakHeight * zoom, 1)) * chartHeight

              ctx.fillStyle = protein.color
              ctx.beginPath()
              ctx.arc(peakX, peakY, 6, 0, Math.PI * 2)
              ctx.fill()

              ctx.strokeStyle = '#fff'
              ctx.lineWidth = 2
              ctx.stroke()

              ctx.fillStyle = protein.color
              ctx.font = 'bold 10px sans-serif'
              ctx.textAlign = 'center'
              ctx.fillText(`tR: ${peak.retentionTime.toFixed(1)}`, peakX, peakY - 12)
            }
          }
        }

        const lastValue = history.length > 0 ? history[history.length - 1].values[pIndex] : 0
        if (lastValue > 0.01) {
          const normalizedLastTime = (history[history.length - 1].time - visibleStartTime) / timeRange
          if (normalizedLastTime >= 0 && normalizedLastTime <= 1) {
            const lastX = chartLeft + normalizedLastTime * chartWidth
            const lastY = chartTop + (1 - Math.min(lastValue * zoom, 1)) * chartHeight

            ctx.fillStyle = protein.color
            ctx.beginPath()
            ctx.arc(lastX, lastY, 5, 0, Math.PI * 2)
            ctx.fill()

            ctx.strokeStyle = '#fff'
            ctx.lineWidth = 1.5
            ctx.stroke()
          }
        }
      })

      if (hoveredPoint) {
        const normalizedHoverTime = (hoveredPoint.time - visibleStartTime) / timeRange
        const hoverX = chartLeft + normalizedHoverTime * chartWidth

        ctx.strokeStyle = 'rgba(248, 250, 252, 0.5)'
        ctx.lineWidth = 1
        ctx.setLineDash([3, 3])
        ctx.beginPath()
        ctx.moveTo(hoverX, chartTop)
        ctx.lineTo(hoverX, chartBottom)
        ctx.stroke()
        ctx.setLineDash([])

        let tooltipY = chartTop + 10
        PROTEINS.forEach((protein, pIndex) => {
          if (!visibleProteins.has(pIndex)) return
          const value = hoveredPoint.values[pIndex]
          if (value <= 0.001) return

          ctx.fillStyle = protein.color
          ctx.fillRect(hoverX + 10, tooltipY, 8, 8)
          ctx.fillStyle = '#fff'
          ctx.font = '11px sans-serif'
          ctx.textAlign = 'left'
          ctx.fillText(`${protein.name}: ${(value * 100).toFixed(1)}%`, hoverX + 22, tooltipY + 8)
          tooltipY += 18
        })

        ctx.fillStyle = '#94a3b8'
        ctx.font = '11px sans-serif'
        ctx.fillText(`t: ${hoveredPoint.time.toFixed(2)} min`, hoverX + 10, tooltipY + 15)
      }

      ctx.strokeStyle = '#f8fafc'
      ctx.lineWidth = 2
      ctx.strokeRect(chartLeft, chartTop, chartWidth, chartHeight)

      ctx.fillStyle = '#f8fafc'
      ctx.font = 'bold 12px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('Time (min)', width / 2, height - 15)

      ctx.save()
      ctx.translate(15, height / 2)
      ctx.rotate(-Math.PI / 2)
      ctx.fillText('Relative Concentration', 0, 0)
      ctx.restore()

      ctx.fillStyle = '#f8fafc'
      ctx.font = 'bold 14px sans-serif'
      ctx.textAlign = 'left'
      ctx.fillText('Breakthrough Curves', chartLeft, 25)

      const legendX = chartRight - 150
      const legendY = chartTop + 10

      PROTEINS.forEach((protein, index) => {
        const y = legendY + index * 20
        const isVisible = visibleProteins.has(index)

        ctx.globalAlpha = isVisible ? 1 : 0.4
        ctx.fillStyle = protein.color
        ctx.fillRect(legendX, y, 15, 12)
        ctx.fillStyle = isVisible ? '#cbd5e1' : '#64748b'
        ctx.font = '11px sans-serif'
        ctx.fillText(protein.name, legendX + 20, y + 10)
        ctx.globalAlpha = 1
      })

      animationRef.current = requestAnimationFrame(draw)
    }

    draw()

    return () => {
      cancelAnimationFrame(animationRef.current)
    }
  }, [simulationState, params, zoom, offset, visibleProteins, hoveredPoint, showPeakMarkers])

  const exportImage = () => {
    const canvas = canvasRef.current
    if (!canvas) return

    const link = document.createElement('a')
    link.download = 'breakthrough-curves.png'
    link.href = canvas.toDataURL('image/png')
    link.click()
  }

  return (
    <div className="bg-slate-900 rounded-lg overflow-hidden border border-slate-700">
      <div className="bg-slate-800 px-4 py-3 border-b border-slate-700 flex items-center justify-between">
        <div>
          <h3 className="text-white font-semibold">Breakthrough Curves</h3>
          <p className="text-slate-400 text-sm">Protein concentration at column outlet over time</p>
        </div>
        <div className="flex gap-2">
          {PROTEINS.map((protein, index) => (
            <button
              key={protein.name}
              onClick={() => toggleProtein(index)}
              className={`w-6 h-6 rounded flex items-center justify-center transition-all ${
                visibleProteins.has(index)
                  ? 'bg-slate-600'
                  : 'bg-slate-800 opacity-50'
              }`}
              title={`Toggle ${protein.name}`}
            >
              {visibleProteins.has(index) ? (
                <Eye size={12} style={{ color: protein.color }} />
              ) : (
                <EyeOff size={12} style={{ color: protein.color }} />
              )}
            </button>
          ))}
          <div className="w-px h-6 bg-slate-600 mx-1" />
          <button
            onClick={() => setZoom(z => Math.min(z * 1.5, 10))}
            className="p-1.5 bg-slate-700 hover:bg-slate-600 rounded text-slate-300 transition-colors"
            title="Zoom In"
          >
            <ZoomIn size={14} />
          </button>
          <button
            onClick={() => setZoom(z => Math.max(z / 1.5, 0.5))}
            className="p-1.5 bg-slate-700 hover:bg-slate-600 rounded text-slate-300 transition-colors"
            title="Zoom Out"
          >
            <ZoomOut size={14} />
          </button>
          <button
            onClick={() => { setZoom(1); setOffset(0) }}
            className="p-1.5 bg-slate-700 hover:bg-slate-600 rounded text-slate-300 transition-colors"
            title="Reset View"
          >
            <RotateCcw size={14} />
          </button>
          <button
            onClick={exportImage}
            className="p-1.5 bg-emerald-600 hover:bg-emerald-500 rounded text-white transition-colors"
            title="Export PNG"
          >
            <Download size={14} />
          </button>
        </div>
      </div>
      <canvas
        ref={canvasRef}
        width={700}
        height={350}
        className="w-full cursor-crosshair"
        style={{ imageRendering: 'crisp-edges' }}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoveredPoint(null)}
      />
    </div>
  )
}
