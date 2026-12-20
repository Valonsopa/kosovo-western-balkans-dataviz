import * as d3 from 'd3'
import { useT } from '../i18n/I18n.jsx'
import { useWidth, useTooltip, Tooltip, TipRows, Legend } from './common.jsx'
import { GENDER_COLORS } from '../data/measures.js'

/** Population pyramid. rows: [{age, Male, Female}] (young -> old); compare: same shape drawn as outline */
export default function Pyramid({ rows, compare, compareLabel = '2011', height = 420 }) {
  const [ref, width] = useWidth()
  const { tip, show, hide } = useTooltip()
  const { t, gender } = useT()
  if (!width) return <div ref={ref} style={{ height }} />
  const M = { top: 8, bottom: 22, mid: 44 }
  const half = (width - M.mid) / 2
  const maxV = d3.max([...rows, ...(compare ?? [])], d => Math.max(d.Male, d.Female))
  const x = d3.scaleLinear().domain([0, maxV]).nice().range([0, half - 8])
  const ages = [...rows].reverse().map(d => d.age)
  const y = d3.scaleBand().domain(ages).range([M.top, height - M.bottom]).paddingInner(0.18)
  const total = d3.sum(rows, d => d.Male + d.Female)
  const fmt = v => d3.format(',.0f')(v), pct = v => d3.format('.1%')(v / total)
  const cmp = new Map((compare ?? []).map(d => [d.age, d]))

  return (
    <div ref={ref} className="chart">
      <Legend items={[{ label: gender('Male'), color: GENDER_COLORS.Male }, { label: gender('Female'), color: GENDER_COLORS.Female },
        ...(compare ? [{ label: t('ui.outline', { year: compareLabel }), color: '#0F172A', line: true }] : [])]} />
      <svg width={width} height={height} role="img">
        {x.ticks(3).filter(t => t > 0).map(t => (
          <g key={t} className="axis">
            <line x1={half - x(t)} x2={half - x(t)} y1={M.top} y2={height - M.bottom} className="grid" />
            <line x1={half + M.mid + x(t)} x2={half + M.mid + x(t)} y1={M.top} y2={height - M.bottom} className="grid" />
            <text x={half - x(t)} y={height - 6} textAnchor="middle">{d3.format('~s')(t)}</text>
            <text x={half + M.mid + x(t)} y={height - 6} textAnchor="middle">{d3.format('~s')(t)}</text>
          </g>
        ))}
        {rows.map(d => {
          const yy = y(d.age), h = y.bandwidth(), c = cmp.get(d.age)
          return (
            <g key={d.age} onMouseMove={e => show(e, <TipRows title={`${t('ui.age')} ${d.age}`} rows={[
              { label: gender('Male'), value: `${fmt(d.Male)} (${pct(d.Male)})`, color: GENDER_COLORS.Male },
              { label: gender('Female'), value: `${fmt(d.Female)} (${pct(d.Female)})`, color: GENDER_COLORS.Female },
              ...(c ? [{ label: t('ui.total', { year: compareLabel }), value: fmt(c.Male + c.Female) }] : []),
            ]} />)} onMouseLeave={hide}>
              <rect x={0} y={yy} width={width} height={h} fill="transparent" />
              <rect x={half - x(d.Male)} y={yy} width={x(d.Male)} height={h} fill={GENDER_COLORS.Male} rx={3} />
              <rect x={half + M.mid} y={yy} width={x(d.Female)} height={h} fill={GENDER_COLORS.Female} rx={3} />
              {c && <rect x={half - x(c.Male)} y={yy} width={x(c.Male)} height={h} fill="none" stroke="#0F172A" strokeWidth={1.2} strokeDasharray="3 2" rx={3} />}
              {c && <rect x={half + M.mid} y={yy} width={x(c.Female)} height={h} fill="none" stroke="#0F172A" strokeWidth={1.2} strokeDasharray="3 2" rx={3} />}
              <text x={half + M.mid / 2} y={yy + h / 2} dy="0.32em" textAnchor="middle" className="axis-text">{d.age}</text>
            </g>
          )
        })}
      </svg>
      <Tooltip tip={tip} />
    </div>
  )
}
