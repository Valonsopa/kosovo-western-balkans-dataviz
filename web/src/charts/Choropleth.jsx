import * as d3 from 'd3'
import { useT } from '../i18n/I18n.jsx'
import { useWidth, useTooltip, Tooltip, TipRows } from './common.jsx'

/**
 * Choropleth map (d3-geo). features: GeoJSON FeatureCollection,
 * valueOf(feature) -> number|null, nameOf(feature) -> string.
 * scale: 'sequential' (one hue, light->dark) or 'diverging' (blue - grey - red around 0).
 */
export default function Choropleth({
  features, valueOf, nameOf, format = d3.format(',.0f'), scale = 'sequential', height = 420, selected, onSelect,
  reverse = false, extraRows, labelsOf,
}) {
  const [ref, width] = useWidth()
  const { tip, show, hide } = useTooltip()
  const { t } = useT()
  if (!width) return <div ref={ref} style={{ height }} />
  const projection = d3.geoMercator().fitExtent([[8, 8], [width - 8, height - 44]], features)
  const path = d3.geoPath(projection)
  const vals = features.features.map(valueOf).filter(v => v != null && !isNaN(v))
  let color, domain
  if (scale === 'diverging') {
    // cap at the 90th percentile so one outlier does not wash out the colours (values beyond are clamped)
    const lim = d3.quantile(vals.map(Math.abs).sort(d3.ascending), 0.9) || 1
    domain = [-lim, lim]
    const ends = reverse ? ['#EC4647', '#ECEFF3', '#257DE0'] : ['#257DE0', '#ECEFF3', '#EC4647']
    color = d3.scaleDiverging([-lim, 0, lim], d3.piecewise(d3.interpolateRgb, ends)).clamp(true)
  } else {
    domain = d3.extent(vals)
    color = d3.scaleSequential(domain, d3.interpolateRgb('#DCEBFB', '#0B3D91'))
  }
  const legendW = Math.min(260, width - 40)
  const stops = d3.range(0, 1.01, 0.1)

  return (
    <div ref={ref} className="chart">
      <svg width={width} height={height} role="img">
        <defs>
          <linearGradient id={`grad-${scale}-${reverse}`}>
            {stops.map(s => <stop key={s} offset={`${s * 100}%`} stopColor={color(domain[0] + s * (domain[1] - domain[0]))} />)}
          </linearGradient>
        </defs>
        {features.features.map((f, i) => {
          const v = valueOf(f), name = nameOf(f), sel = selected != null && selected === name
          return (
            <path key={i} d={path(f)} fill={v == null || isNaN(v) ? '#E5E7EB' : color(v)}
              stroke={sel ? '#0F172A' : '#fff'} strokeWidth={sel ? 2.5 : 1}
              className={onSelect ? 'clickable map-shape' : 'map-shape'}
              onClick={() => onSelect?.(sel ? null : name)}
              onMouseMove={e => show(e, <TipRows title={name} rows={[{ label: t('ui.value'), value: v == null ? t('ui.noData') : format(v), color: v == null ? '#E5E7EB' : color(v) }, ...(extraRows?.(f) ?? [])]} />)}
              onMouseLeave={hide} />
          )
        })}
        {labelsOf && features.features.map((f, i) => {
          const lab = labelsOf(f)
          if (!lab) return null
          const [cx, cy] = path.centroid(f)
          return <text key={'l' + i} x={cx} y={cy} textAnchor="middle" dy="0.32em" className="map-label">{lab}</text>
        })}
        <g transform={`translate(${(width - legendW) / 2},${height - 30})`}>
          <rect width={legendW} height={10} rx={5} fill={`url(#grad-${scale}-${reverse})`} />
          <text x={0} y={24} className="axis-text">{scale === 'diverging' ? '≤ ' : ''}{format(domain[0])}</text>
          {scale === 'diverging' && <text x={legendW / 2} y={24} textAnchor="middle" className="axis-text">0</text>}
          <text x={legendW} y={24} textAnchor="end" className="axis-text">{scale === 'diverging' ? '≥ ' : ''}{format(domain[1])}</text>
        </g>
      </svg>
      <Tooltip tip={tip} />
    </div>
  )
}
