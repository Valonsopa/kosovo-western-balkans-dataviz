import * as d3 from 'd3'
import { useT } from '../i18n/I18n.jsx'
import { useWidth, useTooltip, Tooltip, TipRows } from './common.jsx'

/** Diverging heatmap (blue = falling, grey = 0, red = rising). cells: [{row, col, value}] */
export default function Heatmap({ rows, cols, cells, format = v => d3.format('+.1f')(v) + '%', labelWidth = 190, selectedCol }) {
  const [ref, width] = useWidth()
  const { tip, show, hide } = useTooltip()
  const { t } = useT()
  const cellH = 26
  const height = rows.length * cellH + 26
  if (!width) return <div ref={ref} style={{ height }} />
  const x = d3.scaleBand().domain(cols).range([labelWidth, width]).paddingInner(0.06)
  const y = d3.scaleBand().domain(rows.map(r => r.key)).range([0, rows.length * cellH]).paddingInner(0.08)
  const lim = d3.quantile(cells.map(c => Math.abs(c.value)).sort(d3.ascending), 0.95) || 1
  const color = d3.scaleDiverging([-lim, 0, lim], d3.piecewise(d3.interpolateRgb, ['#257DE0', '#ECEFF3', '#EC4647'])).clamp(true)
  const map = new Map(cells.map(c => [`${c.row}|${c.col}`, c.value]))
  const ink = v => (Math.abs(v) / lim > 0.6 ? '#fff' : '#0F172A')
  const showText = x.bandwidth() > 30

  return (
    <div ref={ref} className="chart">
      <svg width={width} height={height} role="img">
        {rows.map(r => (
          <text key={r.key} x={labelWidth - 8} y={y(r.key) + y.bandwidth() / 2} dy="0.32em" textAnchor="end" className="bar-label">
            {r.label.length > labelWidth / 6.5 ? r.label.slice(0, Math.floor(labelWidth / 6.5) - 1) + '…' : r.label}
          </text>
        ))}
        {cols.map(c => (
          <text key={c} x={x(c) + x.bandwidth() / 2} y={height - 6} textAnchor="middle" className={`axis-text ${c === selectedCol ? 'strong' : ''}`}>
            {x.bandwidth() < 28 ? `'${String(c).slice(2)}` : c}
          </text>
        ))}
        {rows.flatMap(r => cols.map(c => {
          const v = map.get(`${r.key}|${c}`)
          if (v == null) return null
          return (
            <g key={`${r.key}|${c}`} onMouseMove={e => show(e, <TipRows title={`${r.label}, ${c}`} rows={[{ label: t('pr.annualChange'), value: format(v), color: color(v) }]} />)} onMouseLeave={hide}>
              <rect x={x(c)} y={y(r.key)} width={x.bandwidth()} height={y.bandwidth()} fill={color(v)} rx={3}
                stroke={c === selectedCol ? '#0F172A' : 'none'} strokeWidth={1.5} />
              {showText && <text x={x(c) + x.bandwidth() / 2} y={y(r.key) + y.bandwidth() / 2} dy="0.32em" textAnchor="middle" className="cell-text" fill={ink(v)}>{d3.format('.1f')(v)}</text>}
            </g>
          )
        }))}
      </svg>
      <Tooltip tip={tip} />
    </div>
  )
}
