import * as d3 from 'd3'
import { useWidth, useTooltip, Tooltip, TipRows } from './common.jsx'

/** Bubble scatter with direct labels. points: [{key,label,x,y,r,color}] */
export default function Scatter({ points, xLabel, yLabel, xFormat = d3.format(',.0f'), yFormat = d3.format('.1f'), rLabel, rFormat = d3.format(',.0f'), height = 320 }) {
  const [ref, width] = useWidth()
  const { tip, show, hide } = useTooltip()
  const M = { top: 16, right: 24, bottom: 40, left: 56 }
  if (!width) return <div ref={ref} style={{ height }} />
  const pts = points.filter(p => p.x != null && p.y != null)
  const x = d3.scaleLinear().domain(d3.extent(pts, p => p.x)).nice().range([M.left, width - M.right])
  const y = d3.scaleLinear().domain(d3.extent(pts, p => p.y)).nice().range([height - M.bottom, M.top])
  const r = d3.scaleSqrt().domain([0, d3.max(pts, p => p.r) || 1]).range([0, 30])
  x.domain([x.invert(M.left - 30), x.invert(width - M.right + 30)])
  y.domain([y.invert(height - M.bottom + 30), y.invert(M.top - 30)])

  // simple label collision avoidance: if a label would overlap an earlier one, put it below the bubble
  const placed = []
  const labelPos = new Map()
  for (const p of [...pts].sort((a, b) => a.x - b.x)) {
    const rr = Math.max(6, r(p.r)), w = p.label.length * 6.8, cx = x(p.x)
    let ly = y(p.y) - rr - 6
    const hit = b => Math.abs(b.cx - cx) < (b.w + w) / 2 && Math.abs(b.ly - ly) < 14
    if (placed.some(hit)) ly = y(p.y) + rr + 15
    placed.push({ cx, ly, w })
    labelPos.set(p.key, ly)
  }

  return (
    <div ref={ref} className="chart">
      <svg width={width} height={height} role="img">
        <g className="axis">
          {x.ticks(5).map(t => <g key={t}><line x1={x(t)} x2={x(t)} y1={M.top} y2={height - M.bottom} className="grid" /><text x={x(t)} y={height - M.bottom + 16} textAnchor="middle">{xFormat(t)}</text></g>)}
          {y.ticks(5).map(t => <g key={t}><line x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} className="grid" /><text x={M.left - 8} y={y(t)} dy="0.32em" textAnchor="end">{yFormat(t)}</text></g>)}
          <text x={(M.left + width - M.right) / 2} y={height - 4} textAnchor="middle" className="axis-title">{xLabel}</text>
          <text transform={`translate(14,${(M.top + height - M.bottom) / 2}) rotate(-90)`} textAnchor="middle" className="axis-title">{yLabel}</text>
        </g>
        {[...pts].sort((a, b) => b.r - a.r).map(p => (
          <g key={p.key} onMouseMove={e => show(e, <TipRows title={p.label} rows={[
            { label: xLabel, value: xFormat(p.x), color: p.color }, { label: yLabel, value: yFormat(p.y) },
            ...(rLabel ? [{ label: rLabel, value: rFormat(p.r) }] : []),
          ]} />)} onMouseLeave={hide}>
            <circle cx={x(p.x)} cy={y(p.y)} r={Math.max(6, r(p.r))} fill={p.color} fillOpacity={0.78} stroke="#fff" strokeWidth={2} />
            <text x={x(p.x)} y={labelPos.get(p.key)} textAnchor="middle" className="point-label">{p.label}</text>
          </g>
        ))}
      </svg>
      <Tooltip tip={tip} />
    </div>
  )
}
