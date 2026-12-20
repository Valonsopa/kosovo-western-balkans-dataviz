import { useState } from 'react'
import { useData } from '../data/DataContext.jsx'
import { PageHeader, YearSlicer, Kpi, ChartCard, Segmented, Insight } from '../components/ui.jsx'
import LineChart from '../charts/LineChart.jsx'
import { fmt, indicatorFormatter } from '../lib/format.js'
import { COUNTRY_ORDER } from '../data/measures.js'
import { useT, Rich } from '../i18n/I18n.jsx'

const SCORE_KEYS = ['gdp_pc_ppp', 'gdp_growth', 'unemployment', 'youth_unemployment', 'inflation', 'remittances_pct_gdp',
  'lf_participation', 'life_expectancy', 'internet_users_pct']

export default function Overview() {
  const { m, filters } = useData()
  const year = filters.year
  const [metric, setMetric] = useState('gdp_pc_ppp')
  const { t, country, ind: indName, unit, relabel } = useT()

  const gdp = m.gdpRow(year), gdpPrev = m.gdpRow(year - 1)
  const unemp = m.labour('UnemploymentRate', year), unempPrev = m.labour('UnemploymentRate', year - 1)
  const remY = m.wbLatestYear('remittances_pct_gdp', 'XKX', year)
  const cpiAvg = m.avgCpiYear(year)
  const pop = m.census({ year: 2024 })
  const ind = m.indicator.get(metric)
  const f = indicatorFormatter(ind)

  const metricOptions = [
    { value: 'gdp_pc_ppp', label: t('ov.m.gdp') }, { value: 'unemployment', label: t('ov.m.unemp') },
    { value: 'inflation', label: t('ov.m.infl') }, { value: 'remittances_pct_gdp', label: t('ov.m.rem') },
  ]
  const kosRank = m.wbRank('gdp_pc_ppp', Math.min(year, m.wbLatestYear('gdp_pc_ppp', 'XKX')), 'XKX')

  return (
    <>
      <PageHeader title={t('ov.title', { year })} subtitle={t('ov.subtitle')}>
        <YearSlicer years={m.years.filter(y => y >= 2012 && y <= 2025)} />
      </PageHeader>

      <div className="kpis">
        <Kpi label={t('ov.kpi.pop')} value={fmt.compact(pop)} sub={t('ov.kpi.popSub')}
          delta={{ value: -1, text: `${fmt.signedPct(m.popChangePct())} ${t('ui.vs2011')}`, good: false }} />
        <Kpi label={t('ov.kpi.gdp', { year })} value={fmt.eurM(gdp?.GDP)} accent="#00B894"
          delta={gdpPrev && gdp ? { value: 1, text: fmt.signedPct(100 * (gdp.GDP / gdpPrev.GDP - 1)) + ' ' + t('ui.nominal'), good: gdp.GDP > gdpPrev.GDP } : null} />
        <Kpi label={t('ov.kpi.gdppc')} value={fmt.eur(gdp?.GDPperCapitaEUR)} accent="#00B894"
          sub={gdp ? t('ov.currentPrices') : t('ov.noDataFor', { year })} />
        <Kpi label={t('ov.kpi.unemp')} value={fmt.pct(unemp)} accent="#F47230"
          delta={unemp != null && unempPrev != null ? { value: unemp - unempPrev, text: fmt.pp(unemp - unempPrev), good: unemp < unempPrev } : null}
          sub={unemp == null ? t('ov.surveyNA') : null} />
        <Kpi label={t('ov.kpi.cpi')} value={fmt.pct(cpiAvg)} accent="#F2A600" sub={t('ov.kpi.cpiSub', { year })} />
        <Kpi label={t('ov.kpi.rem')} value={fmt.pct(m.wb('remittances_pct_gdp', 'XKX', remY))} accent="#EE7FAC" sub={t('ui.wbYear', { year: remY })} />
      </div>

      <div className="grid">
        <ChartCard span={8} title={t('ov.chart.title', { ind: indName(metric) })} subtitle={t('ov.chart.sub', { unit: unit(ind.Unit), year })}
          source={t('src.wb')}
          actions={<Segmented options={metricOptions} value={metric} onChange={setMetric} />}
          table={{
            columns: [{ key: 'year', label: t('ui.year') }, ...COUNTRY_ORDER.map(c => ({ key: c, label: country(c), num: true, format: f }))],
            rows: m.years.filter(y => y <= 2025).map(y => ({ year: y, ...Object.fromEntries(COUNTRY_ORDER.map(c => [c, m.wb(metric, c, y)])) })),
          }}>
          <LineChart series={relabel(m.wbSeries(metric), country)} format={f} highlight="XKX" markerX={year} height={300} />
        </ChartCard>

        <ChartCard span={4} title={t('ov.ins.title')} subtitle={t('ov.ins.sub')}>
          <div className="insights">
            <Insight><Rich text={t('ov.ins1', { v: fmt.pct(Math.abs(m.popChangePct())) })} /></Insight>
            <Insight><Rich text={t('ov.ins2', { v: fmt.pct(m.wb('remittances_pct_gdp', 'XKX', remY)) })} /></Insight>
            {kosRank && <Insight><Rich text={t('ov.ins3', { rank: kosRank.rank, of: kosRank.of, v: fmt.usd(m.wb('gdp_pc_ppp', 'XKX', m.wbLatestYear('gdp_pc_ppp', 'XKX', year))) })} /></Insight>}
            <Insight><Rich text={t('ov.ins4', { a: fmt.pct(m.labour('UnemploymentRate', 2012)), b: fmt.pct(m.labour('UnemploymentRate', 2024)), c: fmt.pct(m.labour('ParticipationRate', 2024, 'Female')) })} /></Insight>
          </div>
        </ChartCard>

        <ChartCard span={12} title={t('ov.score.title', { year })} subtitle={t('ov.score.sub')}
          source={t('src.wb')}>
          <Scorecard year={year} />
        </ChartCard>
      </div>
    </>
  )
}

function Scorecard({ year }) {
  const { m } = useData()
  const { t, country, ind: indName, unit } = useT()
  const rankColor = r => ['#dcfce7', '#ecfccb', '#f1f5f9', '#f1f5f9', '#ffedd5', '#fee2e2'][r - 1] ?? '#f1f5f9'
  return (
    <div className="table-wrap" style={{ maxHeight: 'none' }}>
      <table>
        <thead>
          <tr>
            <th>{t('ui.indicator')}</th>
            {COUNTRY_ORDER.map(c => <th key={c} className="num" style={c === 'XKX' ? { color: '#257DE0' } : null}>{country(c)}</th>)}
          </tr>
        </thead>
        <tbody>
          {SCORE_KEYS.map(k => {
            const ind = m.indicator.get(k), f = indicatorFormatter(ind)
            const y = Math.min(year, Math.max(...COUNTRY_ORDER.map(c => m.wbLatestYear(k, c) ?? 0)))
            return (
              <tr key={k}>
                <td><b>{indName(k)}</b> <span style={{ color: '#94a3b8' }}>({unit(ind.Unit)}{ind.HigherIsBetter === '0' ? `, ${t('ov.lowerBetter')}` : ''})</span></td>
                {COUNTRY_ORDER.map(c => {
                  const v = m.wb(k, c, y)
                  const rank = m.wbRank(k, y, c)
                  return (
                    <td key={c} className="num" style={c === 'XKX' ? { background: '#f8fbff' } : null}>
                      {f(v)}{' '}
                      {rank && ind.HigherIsBetter !== '' && <span className="rank-pill" style={{ background: rankColor(rank.rank) }}>{rank.rank}</span>}
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
