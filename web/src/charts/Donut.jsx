import * as d3 from 'd3'
import { useT } from '../i18n/I18n.jsx'
import { useWidth, useTooltip, Tooltip, TipRows } from './common.jsx'

/** Donut with a side legend that carries labels + values (identity never colour-only). */
export default function Donut({ items, format = d3.format(',.0f'), size = 220, centerLabel }) {
  const [ref, width] = useWidth()
  const { tip, show, hide } = useTooltip()
  const { t } = useT()
  const total = d3.sum(items, d => d.value)
  const r = size / 2
  const arcs = d3.pie().value(d => d.value).sort(null).padAngle(0.012)(items)
  const arc = d3.arc().innerRadius(r * 0.62).outerRadius(r - 2).cornerRadius(3)

  return (
    <div ref={ref} className="chart donut-wrap">
      <svg width={size} height={size} role="img">
        <g transform={`translate(${r},${r})`}>
          {arcs.map(a => (
            <path key={a.data.label} d={arc(a)} fill={a.data.color} stroke="#fff" strokeWidth={2}
              onMouseMove={e => show(e, <TipRows title={a.data.label} rows={[{ label: t('ui.value'), value: format(a.data.value), color: a.data.color }, { label: t('ui.share'), value: d3.format('.1%')(a.data.value / total) }]} />)}
              onMouseLeave={hide} />
          ))}
          <text textAnchor="middle" dy="-0.2em" className="donut-total">{format(total)}</text>
          <text textAnchor="middle" dy="1.3em" className="donut-sub">{centerLabel}</text>
        </g>
      </svg>
      <ul className="donut-legend">
        {items.map(d => (
          <li key={d.label}>
            <span className="swatch" style={{ background: d.color }} />
            <span className="dl-label">{d.label}</span>
            <span className="dl-value">{d3.format('.1%')(d.value / total)}</span>
          </li>
        ))}
      </ul>
      <Tooltip tip={tip} />
      {width === -1 && null}
    </div>
  )
}
