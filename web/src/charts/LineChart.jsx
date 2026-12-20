import { useMemo, useState } from 'react'
import * as d3 from 'd3'
import { useWidth, useTooltip, Tooltip, TipRows, YGrid, Legend } from './common.jsx'

/**
 * Multi-series line chart with crosshair tooltip, direct end labels and an optional
 * marker for the selected year (like Power BI's "Edit interactions -> None" + highlight).
 * series: [{ key, label, color, values: [{x, y}] }]
 */
export default function LineChart({
  series, height = 280, format = d3.format(',.1f'), xType = 'year', highlight, markerX,
  refLine, endLabels = true, area = false, yZero = false, legend = true,
}) {
  const [ref, width] = useWidth()
  const { tip, show, hide } = useTooltip()
  const [hoverX, setHoverX] = useState(null)
  const visible = series.filter(s => s.values.length)
  const labelSpace = endLabels ? 104 : 16
  const M = { top: 12, right: labelSpace, bottom: 26, left: 52 }

  const { x, y, xs } = useMemo(() => {
    const all = visible.flatMap(s => s.values)
    const xExt = d3.extent(all, d => d.x)
    const yExt = d3.extent([...all.map(d => d.y), ...(refLine ? [refLine.y] : []), ...(yZero ? [0] : [])])
    const x = (xType === 'date' ? d3.scaleUtc() : d3.scaleLinear()).domain(xExt).range([M.left, width - M.right])
    const y = d3.scaleLinear().domain(yExt).nice().range([height - M.bottom, M.top])
    const xs = Array.from(new Set(all.map(d => +d.x))).sort((a, b) => a - b)
    return { x, y, xs }
  }, [visible, width, height, xType, refLine, yZero, M.left, M.right, M.bottom, M.top])

  if (!width) return <div ref={ref} style={{ height }} />

  const line = d3.line().defined(d => d.y != null).x(d => x(d.x)).y(d => y(d.y)).curve(d3.curveMonotoneX)
  const areaGen = d3.area().defined(d => d.y != null).x(d => x(d.x)).y0(y(Math.max(0, y.domain()[0]))).y1(d => y(d.y)).curve(d3.curveMonotoneX)
  const xTicks = xType === 'date' ? x.ticks(Math.min(8, width / 90)) : xs.filter((_, i, a) => a.length <= 10 || i % Math.ceil(a.length / 8) === 0)
  const xFmt = xType === 'date' ? d3.utcFormat('%Y') : d3.format('d')

  // end labels: nudge apart so they never overlap
  const ends = visible.map(s => {
    const last = [...s.values].reverse().find(d => d.y != null)
    return { s, last, y: y(last.y) }
  }).sort((a, b) => a.y - b.y)
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 13) ends[i].y = ends[i - 1].y + 13

  function onMove(evt) {
    const [mx] = d3.pointer(evt)
    const xv = x.invert(mx)
    const nearest = xs.reduce((a, b) => (Math.abs(b - xv) < Math.abs(a - xv) ? b : a), xs[0])
    setHoverX(nearest)
    const rows = visible.map(s => ({ s, d: s.values.find(v => +v.x === nearest) }))
      .filter(r => r.d && r.d.y != null).sort((a, b) => b.d.y - a.d.y)
      .map(r => ({ color: r.s.color, label: r.s.label, value: format(r.d.y) }))
    show(evt, <TipRows title={xType === 'date' ? d3.utcFormat('%B %Y')(new Date(nearest)) : nearest} rows={rows} />)
  }

  return (
    <div ref={ref} className="chart">
      {legend && visible.length > 1 && <Legend items={visible.map(s => ({ label: s.label, color: s.color, line: true }))} />}
      <svg width={width} height={height} role="img">
        <YGrid scale={y} width={width - M.right} left={M.left} format={format} />
        <g className="axis">
          {xTicks.map(t => (
            <text key={+t} x={x(t)} y={height - 6} textAnchor="middle">{xFmt(t)}</text>
          ))}
        </g>
        {markerX != null && x(markerX) >= M.left && x(markerX) <= width - M.right && (
          <g>
            <rect x={x(markerX) - 10} y={M.top} width={20} height={height - M.top - M.bottom} className="marker-band" />
          </g>
        )}
        {refLine && (
          <g>
            <line x1={M.left} x2={width - M.right} y1={y(refLine.y)} y2={y(refLine.y)} className="ref-line" />
            <text x={M.left + 4} y={y(refLine.y) - 5} className="ref-label">{refLine.label}</text>
          </g>
        )}
        {visible.map(s => {
          const dim = highlight && s.key !== highlight
          return (
            <g key={s.key} opacity={dim ? 0.55 : 1}>
              {area && <path d={areaGen(s.values)} fill={s.color} opacity={0.12} />}
              <path d={line(s.values)} fill="none" stroke={s.color} strokeWidth={s.key === highlight ? 3.5 : 2} strokeLinejoin="round" strokeLinecap="round" />
            </g>
          )
        })}
        {hoverX != null && (
          <g>
            <line x1={x(hoverX)} x2={x(hoverX)} y1={M.top} y2={height - M.bottom} className="crosshair" />
            {visible.map(s => {
              const d = s.values.find(v => +v.x === hoverX)
              return d && d.y != null ? <circle key={s.key} cx={x(d.x)} cy={y(d.y)} r={4.5} fill={s.color} stroke="#fff" strokeWidth={2} /> : null
            })}
          </g>
        )}
        {endLabels && ends.map(({ s, last, y: ly }) => (
          <text key={s.key} x={x(last.x) + 8} y={ly} dy="0.32em" className={`end-label ${s.key === highlight ? 'strong' : ''}`}>
            {s.label.length > 15 ? s.label.slice(0, 14) + '…' : s.label}
          </text>
        ))}
        <rect x={M.left} y={M.top} width={Math.max(0, width - M.left - M.right)} height={height - M.top - M.bottom}
          fill="transparent" onMouseMove={onMove} onMouseLeave={() => { hide(); setHoverX(null) }} />
      </svg>
      <Tooltip tip={tip} />
    </div>
  )
}
