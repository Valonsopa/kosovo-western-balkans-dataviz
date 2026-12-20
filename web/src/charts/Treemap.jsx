import * as d3 from 'd3'
import { useT } from '../i18n/I18n.jsx'
import { useWidth, useTooltip, Tooltip, TipRows, Legend } from './common.jsx'

/** Treemap. items: [{ label, value, group }], colors: { group: color } */
export default function Treemap({ items, colors, height = 320, format = d3.format(',.0f') }) {
  const [ref, width] = useWidth()
  const { tip, show, hide } = useTooltip()
  const { t } = useT()
  if (!width) return <div ref={ref} style={{ height }} />
  const total = d3.sum(items, d => d.value)
  const root = d3.hierarchy({ children: Array.from(d3.group(items, d => d.group ?? 'All'), ([name, children]) => ({ name, children })) })
    .sum(d => Math.max(0, d.value ?? 0)).sort((a, b) => b.value - a.value)
  d3.treemap().size([width, height]).paddingInner(2).paddingOuter(0).round(true)(root)
  const groups = colors ? Object.keys(colors).filter(g => items.some(i => i.group === g)) : []

  return (
    <div ref={ref} className="chart">
      {groups.length > 1 && <Legend items={groups.map(g => ({ label: items.find(i => i.group === g)?.groupLabel ?? g, color: colors[g] }))} />}
      <svg width={width} height={height} role="img">
        {root.leaves().map((n, i) => {
          const w = n.x1 - n.x0, h = n.y1 - n.y0
          const fill = colors?.[n.data.group] ?? d3.schemeTableau10[i % 10]
          return (
            <g key={n.data.label} transform={`translate(${n.x0},${n.y0})`}
              onMouseMove={e => show(e, <TipRows title={n.data.label} rows={[
                { label: t('ui.value'), value: format(n.data.value), color: fill },
                { label: t('ui.share'), value: d3.format('.1%')(n.data.value / total) },
                ...(n.data.group ? [{ label: t('ui.group'), value: n.data.groupLabel ?? n.data.group }] : []),
              ]} />)} onMouseLeave={hide}>
              <rect width={w} height={h} fill={fill} rx={4} />
              {w > 54 && h > 34 && (
                <text x={8} y={18} className="tm-label">
                  {n.data.label.length > w / 7 ? n.data.label.slice(0, Math.floor(w / 7) - 1) + '…' : n.data.label}
                  <tspan x={8} dy={16} className="tm-value">{d3.format('.1%')(n.data.value / total)}</tspan>
                </text>
              )}
            </g>
          )
        })}
      </svg>
      <Tooltip tip={tip} />
    </div>
  )
}
