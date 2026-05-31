import { useEffect, useRef } from 'react'
import { PROTEINS, type SimulationState, type SimulationParams } from '@/lib/simulationEngine'

interface ColumnCanvasProps {
  simulationState: SimulationState
  params: SimulationParams
  isRunning: boolean
}

export default function ColumnCanvas({ simulationState, params, isRunning }: ColumnCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const animationRef = useRef<number>(0)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const draw = () => {
      const width = canvas.width
      const height = canvas.height

      ctx.clearRect(0, 0, width, height)

      const gradient = ctx.createLinearGradient(0, 0, 0, height)
      gradient.addColorStop(0, '#1e293b')
      gradient.addColorStop(1, '#0f172a')
      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, width, height)

      const columnX = width * 0.35
      const columnWidth = width * 0.3
      const columnTop = height * 0.1
      const columnBottom = height * 0.85
      const columnHeight = columnBottom - columnTop

      ctx.fillStyle = '#334155'
      ctx.fillRect(columnX - 8, columnTop - 10, columnWidth + 16, 15)
      ctx.fillRect(columnX - 8, columnBottom - 5, columnWidth + 16, 15)

      ctx.strokeStyle = '#64748b'
      ctx.lineWidth = 3
      ctx.strokeRect(columnX, columnTop, columnWidth, columnHeight)

      const resinGradient = ctx.createLinearGradient(columnX, columnTop, columnX, columnBottom)
      resinGradient.addColorStop(0, '#fef3c7')
      resinGradient.addColorStop(0.5, '#fde68a')
      resinGradient.addColorStop(1, '#fcd34d')
      ctx.fillStyle = resinGradient
      ctx.fillRect(columnX + 2, columnTop + 2, columnWidth - 4, columnHeight - 4)

      ctx.strokeStyle = 'rgba(120, 53, 15, 0.3)'
      ctx.lineWidth = 0.5
      for (let y = columnTop + 10; y < columnBottom - 10; y += 8) {
        ctx.beginPath()
        ctx.moveTo(columnX + 2, y)
        ctx.bezierCurveTo(
          columnX + columnWidth * 0.3,
          y + 2,
          columnX + columnWidth * 0.7,
          y - 2,
          columnX + columnWidth - 2,
          y,
        )
        ctx.stroke()
      }

      const numGridPoints = simulationState.concentrations[0]?.length || 50
      const segmentHeight = columnHeight / numGridPoints

      for (let i = 0; i < numGridPoints; i++) {
        const y = columnTop + i * segmentHeight

        for (let p = 0; p < PROTEINS.length; p++) {
          const conc = simulationState.concentrations[p][i] || 0
          const boundConc = simulationState.boundConcentrations[p][i] || 0
          const totalConc = conc + boundConc * 0.5

          if (totalConc > 0.01) {
            const alpha = Math.min(totalConc, 0.8)
            ctx.fillStyle = hexToRgba(PROTEINS[p].color, alpha * 0.7)
            ctx.fillRect(
              columnX + 4,
              y,
              columnWidth - 8,
              segmentHeight + 0.5,
            )

            if (boundConc > 0.05) {
              ctx.fillStyle = hexToRgba(PROTEINS[p].color, Math.min(boundConc * 0.5, 0.5))
              for (let dot = 0; dot < 3; dot++) {
                const dotX = columnX + 10 + Math.random() * (columnWidth - 20)
                const dotY = y + Math.random() * segmentHeight
                ctx.beginPath()
                ctx.arc(dotX, dotY, 2, 0, Math.PI * 2)
                ctx.fill()
              }
            }
          }
        }
      }

      const dripY = columnBottom + 20 + Math.sin(Date.now() * 0.005) * 3
      ctx.fillStyle = '#0ea5e9'
      ctx.beginPath()
      ctx.arc(columnX + columnWidth / 2, dripY, 4, 0, Math.PI * 2)
      ctx.fill()

      if (isRunning) {
        const flowOffset = (Date.now() * 0.02) % 20
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)'
        ctx.lineWidth = 2
        for (let i = 0; i < 5; i++) {
          const arrowX = columnX + columnWidth + 20
          const arrowY = columnTop + 30 + i * 40 + flowOffset
          if (arrowY < columnBottom - 20) {
            ctx.beginPath()
            ctx.moveTo(arrowX, arrowY)
            ctx.lineTo(arrowX, arrowY + 15)
            ctx.lineTo(arrowX - 5, arrowY + 10)
            ctx.moveTo(arrowX, arrowY + 15)
            ctx.lineTo(arrowX + 5, arrowY + 10)
            ctx.stroke()
          }
        }
      }

      const legendX = width * 0.75
      const legendY = columnTop + 20

      ctx.fillStyle = '#f8fafc'
      ctx.font = 'bold 14px sans-serif'
      ctx.fillText('Proteins:', legendX, legendY)

      PROTEINS.forEach((protein, index) => {
        const y = legendY + 30 + index * 35
        ctx.fillStyle = protein.color
        ctx.fillRect(legendX, y, 20, 20)

        ctx.fillStyle = '#cbd5e1'
        ctx.font = '12px sans-serif'
        ctx.fillText(protein.name, legendX + 30, y + 15)

        const conc = simulationState.breakthrough[index] || 0
        ctx.fillStyle = '#fbbf24'
        ctx.fillText(`${(conc * 100).toFixed(1)}%`, legendX + 100, y + 15)
      })

      ctx.fillStyle = '#94a3b8'
      ctx.font = '11px sans-serif'
      ctx.fillText(`kA values indicate relative binding affinity`, legendX, legendY + 30 + PROTEINS.length * 35)
      ctx.fillText(`Higher kA = stronger binding = later elution`, legendX, legendY + 45 + PROTEINS.length * 35)

      ctx.fillStyle = '#64748b'
      ctx.font = '10px sans-serif'
      ctx.fillText('Inlet', columnX - 30, columnTop - 15)
      ctx.fillText('Outlet', columnX - 30, columnBottom + 10)

      animationRef.current = requestAnimationFrame(draw)
    }

    draw()

    return () => {
      cancelAnimationFrame(animationRef.current)
    }
  }, [simulationState, params, isRunning])

  return (
    <div className="bg-slate-900 rounded-lg overflow-hidden border border-slate-700">
      <div className="bg-slate-800 px-4 py-2 border-b border-slate-700">
        <h3 className="text-white font-semibold">Chromatography Column</h3>
        <p className="text-slate-400 text-sm">Real-time protein separation visualization</p>
      </div>
      <canvas
        ref={canvasRef}
        width={600}
        height={550}
        className="w-full"
        style={{ imageRendering: 'crisp-edges' }}
      />
    </div>
  )
}

function hexToRgba(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}
