import * as d3 from 'd3'
import { useWidth, useTooltip, Tooltip, TipRows, YGrid, Legend } from './common.jsx'

/**
 * Vertical column chart: grouped, stacked or 100% stacked.
 * data: [{ x, [key]: value }], keys: [{ key, label, color }]
 */
export default function ColumnChart({
  data, keys, mode = 'grouped', height = 280, format = d3.format(',.0f'), markerX, onClick, xLabel = d => d,
}) {
  const [ref, width] = useWidth()
  const { tip, show, hide } = useTooltip()
  const M = { top: 12, right: 12, bottom: 28, left: 52 }
  if (!width) return <div ref={ref} style={{ height }} />

  const x0 = d3.scaleBand().domain(data.map(d => d.x)).range([M.left, width - M.right]).paddingInner(0.25).paddingOuter(0.1)
  const stacked = mode !== 'grouped'
  const maxV = stacked ? d3.max(data, d => d3.sum(keys, k => d[k.key] ?? 0)) : d3.max(data, d => d3.max(keys, k => d[k.key] ?? 0))
  const y = d3.scaleLinear().domain([0, mode === 'stacked100' ? 100 : maxV]).nice().range([height - M.bottom, M.top])
  const x1 = d3.scaleBand().domain(keys.map(k => k.key)).range([0, x0.bandwidth()]).padding(0.12)
  const every = Math.ceil(data.length / Math.max(4, width / 70))

  return (
    <div ref={ref} className="chart">
      {keys.length > 1 && <Legend items={keys} />}
      <svg width={width} height={height} role="img">
        <YGrid scale={y} width={width - M.right} left={M.left} format={mode === 'stacked100' ? v => v + '%' : format} />
        {data.map((d, i) => {
          let acc = 0
          const tipRows = keys.map(k => ({ label: k.label, value: mode === 'stacked100' ? d[k.key]?.toFixed(1) + '%' : format(d[k.key]), color: k.color })).reverse()
          return (
            <g key={d.x} className={onClick ? 'clickable' : ''} onClick={() => onClick?.(d)}
              onMouseMove={e => show(e, <TipRows title={xLabel(d.x)} rows={tipRows} />)} onMouseLeave={hide}>
              <rect x={x0(d.x) - 4} y={M.top} width={x0.bandwidth() + 8} height={height - M.top - M.bottom}
                className={d.x === markerX ? 'marker-band' : ''} fill={d.x === markerX ? undefined : 'transparent'} />
              {keys.map((k, ki) => {
                const v = d[k.key] ?? 0
                if (stacked) {
                  const y0 = acc; acc += v
                  const top = ki === keys.length - 1 || keys.slice(ki + 1).every(kk => !(d[kk.key] > 0))
                  const h = Math.max(0, y(y0) - y(acc))
                  // 2px surface gap between stacked segments
                  return <rect key={k.key} x={x0(d.x)} y={y(acc)} width={x0.bandwidth()} height={Math.max(0, h - (ki > 0 ? 2 : 0))} fill={k.color} rx={top ? 3 : 0} />
                }
                return <rect key={k.key} x={x0(d.x) + x1(k.key)} y={y(v)} width={x1.bandwidth()} height={Math.max(0, y(0) - y(v))} fill={k.color} rx={3} />
              })}
              {i % every === 0 && <text x={x0(d.x) + x0.bandwidth() / 2} y={height - 8} textAnchor="middle" className="axis-text">{xLabel(d.x)}</text>}
            </g>
          )
        })}
      </svg>
      <Tooltip tip={tip} />
    </div>
  )
}
