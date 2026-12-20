import * as d3 from 'd3'
import { useT } from '../i18n/I18n.jsx'
import { useWidth, useTooltip, Tooltip, TipRows } from './common.jsx'

/**
 * Horizontal ranked bar chart. data: [{ key, label, value, color? }]
 * refLine: { value, label } (e.g. WB6 average), highlightKey: bar drawn in accent colour.
 */
export default function BarChart({
  data, format = d3.format(',.1f'), color = '#257DE0', refLine, highlightKey, rowHeight = 28,
  labelWidth = 150, onClick, tipExtra,
}) {
  const [ref, width] = useWidth()
  const { tip, show, hide } = useTooltip()
  const { t } = useT()
  const height = data.length * rowHeight + 24 + (refLine ? 16 : 0)
  const M = { top: refLine ? 22 : 6, right: 64, bottom: 18, left: labelWidth }
  if (!width) return <div ref={ref} style={{ height }} />

  const minV = Math.min(0, d3.min(data, d => d.value) ?? 0, refLine?.value ?? 0)
  const maxV = Math.max(0, d3.max(data, d => d.value) ?? 0, refLine?.value ?? 0)
  const x = d3.scaleLinear().domain([minV, maxV]).nice().range([M.left, width - M.right])
  const y = d3.scaleBand().domain(data.map(d => d.key ?? d.label)).range([M.top, height - M.bottom]).paddingInner(0.28)
  const bh = Math.min(y.bandwidth(), 22)

  return (
    <div ref={ref} className="chart">
      <svg width={width} height={height} role="img">
        {x.ticks(4).map(t => (
          <g key={t} className="axis">
            <line x1={x(t)} x2={x(t)} y1={M.top} y2={height - M.bottom} className={t === 0 ? 'zero' : 'grid'} />
            <text x={x(t)} y={height - 4} textAnchor="middle">{format(t)}</text>
          </g>
        ))}
        {data.map(d => {
          const k = d.key ?? d.label
          const yy = y(k) + (y.bandwidth() - bh) / 2
          const x0 = x(Math.min(0, d.value)), w = Math.abs(x(d.value) - x(0))
          const fill = d.color ?? (highlightKey && k !== highlightKey ? '#94A3B8' : color)
          const r = Math.min(4, w / 2)
          // rounded data-end only (anchored to baseline)
          const path = d.value >= 0
            ? `M${x0},${yy}h${w - r}a${r},${r} 0 0 1 ${r},${r}v${bh - 2 * r}a${r},${r} 0 0 1 -${r},${r}h-${w - r}z`
            : `M${x0 + w},${yy}h-${w - r}a${r},${r} 0 0 0 -${r},${r}v${bh - 2 * r}a${r},${r} 0 0 0 ${r},${r}h${w - r}z`
          return (
            <g key={k} className={onClick ? 'clickable' : ''} onClick={() => onClick?.(d)}
              onMouseMove={e => show(e, <TipRows title={d.label} rows={[{ label: t('ui.value'), value: format(d.value), color: fill }, ...(tipExtra?.(d) ?? [])]} />)}
              onMouseLeave={hide}>
              <rect x={M.left - labelWidth} y={y(k)} width={width} height={y.bandwidth()} fill="transparent" />
              <text x={M.left - 8} y={y(k) + y.bandwidth() / 2} dy="0.32em" textAnchor="end" className={`bar-label ${k === highlightKey ? 'strong' : ''}`}>
                {d.label.length > labelWidth / 6.6 ? d.label.slice(0, Math.floor(labelWidth / 6.6) - 1) + '…' : d.label}
              </text>
              {w > 0 && <path d={path} fill={fill} />}
              {/* negative bars: label sits inside the bar so it never collides with the category label */}
              <text x={d.value >= 0 ? x(d.value) + 6 : w > 56 ? x(d.value) + 6 : x(0) + 6} y={y(k) + y.bandwidth() / 2} dy="0.32em"
                textAnchor="start" className="value-label" style={d.value < 0 && w > 56 ? { fill: '#fff', fontWeight: 600 } : null}>{format(d.value)}</text>
            </g>
          )
        })}
        {refLine && refLine.value != null && (
          <g>
            <line x1={x(refLine.value)} x2={x(refLine.value)} y1={M.top - 4} y2={height - M.bottom} className="ref-line" />
            <text x={x(refLine.value)} y={M.top - 10} textAnchor="middle" className="ref-label">{refLine.label}</text>
          </g>
        )}
      </svg>
      <Tooltip tip={tip} />
    </div>
  )
}
