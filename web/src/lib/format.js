import * as d3 from 'd3'

/*
 * Formatters call d3.format() at call time, so they always use the current default locale
 * (set by the language switcher: 1,234.5 in English, 1.234,5 in Albanian/Macedonian).
 */
const UNITS = {
  en: { bn: ' bn', m: ' m', M: ' M', k: 'k', pp: ' pp' },
  sq: { bn: ' mld', m: ' mln', M: ' mln', k: ' mijë', pp: ' p.p.' },
  mk: { bn: ' млрд', m: ' мил.', M: ' мил.', k: ' илј.', pp: ' п.п.' },
}
let U = UNITS.en
export function setUnitLocale(lang) { U = UNITS[lang] ?? UNITS.en }

const bad = v => v == null || isNaN(v)
const f = (spec, v) => d3.format(spec)(v)

export const fmt = {
  int: v => (bad(v) ? '–' : f(',.0f', v)),
  dec1: v => (bad(v) ? '–' : f(',.1f', v)),
  /** value already in percent units (10.8 -> "10.8%") */
  pct: v => (bad(v) ? '–' : `${f(',.1f', v)}%`),
  /** signed percentage points */
  pp: v => (bad(v) ? '–' : `${v > 0 ? '+' : ''}${f(',.1f', v)}${U.pp}`),
  signedPct: v => (bad(v) ? '–' : `${v > 0 ? '+' : ''}${f(',.1f', v)}%`),
  signed1: v => (bad(v) ? '–' : `${f('+.1f', v)}%`),
  share: v => (bad(v) ? '–' : f('.1%', v)),
  eur: v => (bad(v) ? '–' : `€${f(',.0f', v)}`),
  usd: v => (bad(v) ? '–' : `$${f(',.0f', v)}`),
  /** million euro -> "€944 m" or "€10.35 bn" */
  eurM: v => (bad(v) ? '–' : (v < 0 ? '−' : '') + (Math.abs(v) >= 1000 ? `€${f(',.2f', Math.abs(v) / 1000)}${U.bn}` : `€${f(',.0f', Math.abs(v))}${U.m}`)),
  compact: v => {
    if (bad(v)) return '–'
    const a = Math.abs(v)
    if (a >= 1e9) return `${f(',.1f', v / 1e9)}${U.bn}`
    if (a >= 1e6) return `${f(',.2f', v / 1e6)}${U.M}`
    if (a >= 1e4) return `${f(',.1f', v / 1e3)}${U.k}`
    return f(',.0f', v)
  },
  si: v => f('~s', v),
}

/** formatter for a World Bank indicator based on its unit */
export function indicatorFormatter(ind) {
  if (!ind) return fmt.dec1
  if (ind.Unit.startsWith('%')) return fmt.pct
  if (ind.Unit.includes('US$')) return ind.IndicatorKey !== 'gdp_pc_usd' ? v => (bad(v) ? '–' : `$${fmt.compact(v)}`) : fmt.usd
  if (ind.Unit.includes('international $')) return fmt.usd
  if (ind.Unit === 'persons') return fmt.compact
  if (ind.Format === '0.00') return v => (bad(v) ? '–' : f(',.2f', v))
  return fmt.dec1
}
