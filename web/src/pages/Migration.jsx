import * as d3 from 'd3'
import { useData } from '../data/DataContext.jsx'
import { PageHeader, YearSlicer, Kpi, ChartCard } from '../components/ui.jsx'
import ColumnChart from '../charts/ColumnChart.jsx'
import BarChart from '../charts/BarChart.jsx'
import LineChart from '../charts/LineChart.jsx'
import Choropleth from '../charts/Choropleth.jsx'
import { fmt } from '../lib/format.js'
import { useT } from '../i18n/I18n.jsx'

export default function Migration() {
  const { m, geo, filters } = useData()
  const { t, country, relabel } = useT()
  const flows = m.migrationByYear()
  const years = flows.map(d => d.x)
  const year = years.includes(filters.year) ? filters.year : years[years.length - 1]
  const cur = flows.find(d => d.x === year), prev = flows.find(d => d.x === year - 1)

  // emigration per 1,000 inhabitants by municipality for the selected year
  const rows = m.T.FactPopulation.filter(r => r.Year === year && r.IntEmigration != null).map(r => {
    const mu = m.muni.get(r.MunicipalityKey)
    return { key: mu.Municipality, label: mu.Municipality, geo: mu.GeoName, value: (1000 * r.IntEmigration) / r.Population, emig: r.IntEmigration }
  })
  const byGeo = new Map(rows.map(r => [r.geo, r]))
  const remY = m.wbLatestYear('remittances_usd', 'XKX')
  const cumulative = d3.sum(flows.filter(d => d.x <= year), d => d.Emigration)

  return (
    <>
      <PageHeader title={t('nav.migration')} subtitle={t('mig.subtitle')}>
        <YearSlicer years={years} />
      </PageHeader>

      <div className="kpis">
        <Kpi label={t('mig.kpi.emig', { year })} value={fmt.int(cur?.Emigration)} accent="#F47230"
          delta={prev ? { value: cur.Emigration - prev.Emigration, text: fmt.signedPct(100 * (cur.Emigration / prev.Emigration - 1)) + ' ' + t('ui.vsPrev'), good: cur.Emigration < prev.Emigration } : null} />
        <Kpi label={t('mig.kpi.net')} value={fmt.int(cur ? cur.Immigration - cur.Emigration : null)} accent="#EC4647" sub={t('mig.netSub')} />
        <Kpi label={t('mig.kpi.per1000')} value={fmt.dec1(cur ? (1000 * cur.Emigration) / cur.Population : null)} accent="#F2A600" />
        <Kpi label={t('mig.kpi.cum', { year })} value={fmt.int(cumulative)} sub={t('mig.cumulative')} accent="#EE7FAC" />
        <Kpi label={t('mig.kpi.rem', { year: remY })} value={'$' + fmt.compact(m.wb('remittances_usd', 'XKX', remY))} accent="#00B894"
          sub={t('ui.ofGdp', { v: fmt.pct(m.wb('remittances_pct_gdp', 'XKX', remY)) })} />
      </div>

      <div className="grid">
        <ChartCard span={7} title={t('mig.flows.title')} subtitle={t('mig.flows.sub')}
          source={t('src.askEst')}
          table={{ columns: [{ key: 'x', label: t('ui.year') }, { key: 'Emigration', label: t('mig.emigration'), num: true, format: fmt.int }, { key: 'Immigration', label: t('mig.immigration'), num: true, format: fmt.int }], rows: flows }}>
          <ColumnChart data={flows} keys={[{ key: 'Emigration', label: t('mig.emigration'), color: '#F47230' }, { key: 'Immigration', label: t('mig.immigration'), color: '#257DE0' }]} markerX={year} height={290} />
        </ChartCard>

        <ChartCard span={5} title={t('mig.map.title', { year })} subtitle={t('mig.map.sub')} source={t('src.askGeo')}>
          <Choropleth features={geo.munis} height={290} format={fmt.dec1}
            nameOf={f => byGeo.get(f.properties.shapeName)?.label ?? f.properties.shapeName.replace('Municipality of ', '')}
            valueOf={f => byGeo.get(f.properties.shapeName)?.value ?? null}
            extraRows={f => { const r = byGeo.get(f.properties.shapeName); return r ? [{ label: t('mig.emigrants'), value: fmt.int(r.emig) }] : [] }} />
        </ChartCard>

        <ChartCard span={5} title={t('mig.top.title', { year })} source={t('src.ask')}>
          <BarChart data={[...rows].sort((a, b) => b.value - a.value).slice(0, 12)} format={fmt.dec1} color="#F47230" labelWidth={130}
            tipExtra={d => [{ label: t('mig.emigrants'), value: fmt.int(d.emig) }]} />
        </ChartCard>

        <ChartCard span={7} title={t('mig.rem.title')} subtitle={t('mig.rem.sub')} source={`${t('src.wbShort')} (BX.TRF.PWKR.DT.GD.ZS)`}>
          <LineChart series={relabel(m.wbSeries('remittances_pct_gdp'), country)} format={fmt.pct} highlight="XKX" markerX={year} height={320} />
        </ChartCard>

        <ChartCard span={12} title={t('mig.net.title')} subtitle={t('mig.net.sub')} source={`${t('src.wbShort')} (SM.POP.NETM)`}>
          <LineChart series={relabel(m.wbSeries('net_migration'), country)} format={fmt.compact} highlight="XKX" markerX={year} height={280} />
        </ChartCard>
      </div>
    </>
  )
}
