import { useState } from 'react'
import * as d3 from 'd3'
import { useData } from '../data/DataContext.jsx'
import { PageHeader, Kpi, ChartCard, Segmented, SelectSlicer, DataTable } from '../components/ui.jsx'
import Pyramid from '../charts/Pyramid.jsx'
import Choropleth from '../charts/Choropleth.jsx'
import LineChart from '../charts/LineChart.jsx'
import BarChart from '../charts/BarChart.jsx'
import { fmt } from '../lib/format.js'
import { useT } from '../i18n/I18n.jsx'

const REGIONS = ['All', 'Prishtinë', 'Mitrovicë', 'Pejë', 'Gjakovë', 'Prizren', 'Ferizaj', 'Gjilan']
const METRICS = {
  changePct: { label: 'pop.m.change', format: fmt.signedPct, scale: 'diverging', reverse: true },
  pop2024: { label: 'pop.m.pop', format: fmt.int, scale: 'sequential' },
  density: { label: 'pop.m.density', format: fmt.int, scale: 'sequential' },
}

export default function Population() {
  const { m, geo, filters, setFilter } = useData()
  const { censusYear, region } = filters
  const { t, gender } = useT()
  const [metric, setMetric] = useState('changePct')
  const [compare, setCompare] = useState(true)

  const munis = m.muniTable()
  const byGeo = new Map(munis.map(r => [r.GeoName, r]))
  const inRegion = munis.filter(r => region === 'All' || r.Region === region)
  const pop = m.census({ year: censusYear, region })
  const area = d3.sum(inRegion, r => r.AreaKm2)
  const regionByPop = d3.rollups(munis, v => d3.sum(v, r => r.pop2024), r => r.Region).sort((a, b) => b[1] - a[1])
  const est = m.popEstimateSeries(region)
  const M = METRICS[metric]

  return (
    <>
      <PageHeader title={t('pop.title')} subtitle={t('pop.subtitle')}>
        <Segmented label={t('ui.census')} options={[2024, 2011]} value={censusYear} onChange={v => setFilter('censusYear', v)} />
        <SelectSlicer label={t('ui.region')} value={region} onChange={v => setFilter('region', v)} options={REGIONS.map(r => ({ value: r, label: r === 'All' ? t('ui.allRegions') : r }))} />
      </PageHeader>

      <div className="kpis">
        <Kpi label={t('pop.kpi.pop', { year: censusYear })} value={fmt.int(pop)} sub={region === 'All' ? t('country.XKX') : t('pop.regionOf', { r: region })} />
        <Kpi label={t('pop.kpi.change')} value={fmt.signedPct(m.popChangePct(region))} accent="#F47230" sub={t('pop.comparable')} />
        <Kpi label={t('pop.kpi.children')} value={fmt.pct(m.broadShare('0-14 Children', censusYear, region))} accent="#00B894"
          delta={censusYear === 2024 ? { value: -1, text: fmt.pp(m.broadShare('0-14 Children', 2024, region) - m.broadShare('0-14 Children', 2011, region)) + ' ' + t('ui.vs2011'), good: null } : null} />
        <Kpi label={t('pop.kpi.elderly')} value={fmt.pct(m.broadShare('65+ Elderly', censusYear, region))} accent="#F2A600"
          delta={censusYear === 2024 ? { value: 1, text: fmt.pp(m.broadShare('65+ Elderly', 2024, region) - m.broadShare('65+ Elderly', 2011, region)) + ' ' + t('ui.vs2011'), good: null } : null} />
        <Kpi label={t('pop.kpi.density')} value={`${fmt.int(m.census({ year: 2024, region }) / area)} /km²`} accent="#EE7FAC" sub={`${fmt.int(area)} km²`} />
      </div>

      <div className="grid">
        <ChartCard span={6} title={t('pop.pyr.title', { year: censusYear })} subtitle={compare && censusYear === 2024 ? t('pop.pyr.subCompare') : t('pop.pyr.sub')}
          source={t('src.askCensus')}
          actions={censusYear === 2024 && <Segmented options={[{ value: true, label: t('ui.vs2011') }, { value: false, label: t('ui.off') }]} value={compare} onChange={setCompare} />}
          table={{ columns: [{ key: 'age', label: t('ui.age') }, { key: 'Male', label: gender('Male'), num: true, format: fmt.int }, { key: 'Female', label: gender('Female'), num: true, format: fmt.int }], rows: m.pyramid(censusYear, region) }}>
          <Pyramid rows={m.pyramid(censusYear, region)} compare={compare && censusYear === 2024 ? m.pyramid(2011, region) : null} height={430} />
        </ChartCard>

        <ChartCard span={6} title={t('pop.map.title', { m: t(M.label) })} subtitle={t('pop.map.sub')}
          source={t('src.askCensusGeo')}
          actions={<Segmented options={Object.entries(METRICS).map(([value, v]) => ({ value, label: t(v.label).split(' (')[0] }))} value={metric} onChange={setMetric} />}>
          <Choropleth features={geo.munis} height={430} scale={M.scale} reverse={M.reverse} format={M.format}
            nameOf={f => byGeo.get(f.properties.shapeName)?.Municipality}
            valueOf={f => { const r = byGeo.get(f.properties.shapeName); return r && (region === 'All' || r.Region === region) ? r[metric] : null }}
            extraRows={f => { const r = byGeo.get(f.properties.shapeName); return r ? [{ label: t('ui.region'), value: r.Region }, { label: t('pop.pop2011'), value: fmt.int(r.pop2011) }, { label: t('pop.pop2024'), value: fmt.int(r.pop2024) }] : [] }}
            selected={filters.muni} onSelect={v => setFilter('muni', v)} />
        </ChartCard>

        <ChartCard span={5} title={t('pop.est.title')} subtitle={t('pop.est.sub')} source={t('src.askEst')}>
          <LineChart series={[{ key: 'p', label: t('nav.population'), color: '#257DE0', values: est }]} format={fmt.compact} endLabels={false} area height={260} />
        </ChartCard>

        <ChartCard span={7} title={t('pop.reg.title')} source={t('src.ask')}>
          <BarChart data={regionByPop.map(([label, value]) => ({ label, value }))} format={fmt.int} highlightKey={region === 'All' ? undefined : region} labelWidth={110} />
        </ChartCard>

        <ChartCard span={12} title={t('pop.tbl.title')} subtitle={filters.muni ? `${t('pop.tbl.selected', { m: filters.muni })} ${t('pop.tbl.sub')}` : t('pop.tbl.sub')}>
          <DataTable maxHeight={380} rows={[...inRegion].sort((a, b) => (b.Municipality === filters.muni) - (a.Municipality === filters.muni) || b.pop2024 - a.pop2024)}
            columns={[
              { key: 'Municipality', label: t('col.municipality'), render: r => r.Municipality === filters.muni ? <b>▶ {r.Municipality}</b> : r.Municipality },
              { key: 'Region', label: t('ui.region') },
              { key: 'pop2011', label: t('col.census2011'), num: true, format: fmt.int },
              { key: 'pop2024', label: t('col.census2024'), num: true, format: fmt.int },
              { key: 'changePct', label: t('col.changePct'), num: true, render: r => <span style={{ color: r.changePct < 0 ? '#c2410c' : '#15803d' }}>{fmt.signedPct(r.changePct)}</span> },
              { key: 'AreaKm2', label: t('col.area'), num: true, format: fmt.int },
              { key: 'density', label: t('col.density'), num: true, render: r => <span className="bar-cell">{fmt.int(r.density)}<i style={{ width: Math.min(60, r.density / 25) }} /></span> },
            ]} />
        </ChartCard>
      </div>
    </>
  )
}
