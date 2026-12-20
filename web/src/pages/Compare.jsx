import { useState } from 'react'
import { useData } from '../data/DataContext.jsx'
import { PageHeader, YearSlicer, ChartCard, SelectSlicer, DataTable } from '../components/ui.jsx'
import BarChart from '../charts/BarChart.jsx'
import LineChart from '../charts/LineChart.jsx'
import Scatter from '../charts/Scatter.jsx'
import Choropleth from '../charts/Choropleth.jsx'
import { fmt, indicatorFormatter } from '../lib/format.js'
import { COUNTRY_ORDER } from '../data/measures.js'
import { useT } from '../i18n/I18n.jsx'

export default function Compare() {
  const { m, geo, filters } = useData()
  const { t, country, countryShort, ind: indName, unit, cat, capital, eu, relabel } = useT()
  const [key, setKey] = useState('gdp_pc_ppp')
  const [category, setCategory] = useState('All')
  const year = filters.year
  const ind = m.indicator.get(key)
  const f = indicatorFormatter(ind)
  const categories = ['All', ...new Set(m.T.DimIndicator.map(d => d.Category))]
  const options = m.T.DimIndicator.filter(d => category === 'All' || d.Category === category)
    .map(d => ({ value: d.IndicatorKey, label: `${indName(d.IndicatorKey)} (${unit(d.Unit)})` }))
  // use the latest year with data if the selected year is empty
  const y = Math.min(year, Math.max(...COUNTRY_ORDER.map(c => m.wbLatestYear(key, c) ?? 0)))
  const bars = COUNTRY_ORDER.map(c => ({ key: c, label: country(c), value: m.wb(key, c, y), color: m.country.get(c).Color }))
    .filter(d => d.value != null).sort((a, b) => (ind.HigherIsBetter === '0' ? a.value - b.value : b.value - a.value))
  const sy = Math.min(year, 2024)
  const pts = COUNTRY_ORDER.map(c => ({
    key: c, label: country(c), color: m.country.get(c).Color,
    x: m.wb('gdp_pc_ppp', c, sy), y: m.wb('unemployment', c, sy), r: m.wb('population', c, sy),
  }))

  return (
    <>
      <PageHeader title={t('cmp.title')} subtitle={t('cmp.subtitle')}>
        <SelectSlicer label={t('ui.category')} value={category} onChange={v => { setCategory(v); const first = m.T.DimIndicator.find(d => v === 'All' || d.Category === v); if (first) setKey(first.IndicatorKey) }} options={categories.map(c => ({ value: c, label: c === 'All' ? t('ui.all') : cat(c) }))} />
        <SelectSlicer label={t('ui.indicator')} value={key} onChange={setKey} options={options} />
        <YearSlicer years={m.years.filter(v => v <= 2025)} />
      </PageHeader>

      <div className="grid">
        <ChartCard span={5} title={`${indName(key)}, ${y}`} subtitle={t('cmp.bar.sub', { unit: unit(ind.Unit), rank: t(ind.HigherIsBetter === '0' ? 'cmp.rank.lower' : ind.HigherIsBetter === '1' ? 'cmp.rank.higher' : 'cmp.rank.none') })} source={t('src.wbShort')}>
          <BarChart data={bars} format={f} refLine={{ value: m.wb6Avg(key, y), label: t('cmp.wb6avg', { v: f(m.wb6Avg(key, y)) }) }} labelWidth={150} rowHeight={40} />
          {m.wbSource(key, 'XKX', y)?.includes('national') && <p className="card-sub" style={{ marginTop: 6 }}>{t('cmp.natNote')}</p>}
        </ChartCard>

        <ChartCard span={7} title={t('cmp.map.title', { ind: indName(key), year: y })} subtitle={unit(ind.Unit)} source={t('src.wbGeo')}>
          <Choropleth features={geo.countries} height={340} format={f} reverse={ind.HigherIsBetter === '0'}
            nameOf={ft => country(ft.properties.key)} valueOf={ft => m.wb(key, ft.properties.key, y)}
            labelsOf={ft => countryShort(ft.properties.key)} />
        </ChartCard>

        <ChartCard span={12} title={t('cmp.time.title', { ind: indName(key) })} subtitle={unit(ind.Unit)} source={t('src.wbShort')}
          table={{ columns: [{ key: 'year', label: t('ui.year') }, ...COUNTRY_ORDER.map(c => ({ key: c, label: country(c), num: true, format: f }))], rows: m.years.filter(v => v <= 2025).map(yy => ({ year: yy, ...Object.fromEntries(COUNTRY_ORDER.map(c => [c, m.wb(key, c, yy)])) })) }}>
          <LineChart series={relabel(m.wbSeries(key), country)} format={f} highlight="XKX" markerX={y} height={300} />
        </ChartCard>

        <ChartCard span={7} title={t('cmp.scatter.title', { year: sy })} subtitle={t('cmp.scatter.sub')} source={t('src.wbShort')}>
          <Scatter points={pts} xLabel={t('cmp.x')} yLabel={t('cmp.y')} rLabel={t('ind.population')} rFormat={fmt.compact} xFormat={fmt.int} yFormat={fmt.dec1} height={340} />
        </ChartCard>

        <ChartCard span={5} title={t('cmp.profiles.title')} source={t('cmp.profiles.src')}>
          <DataTable rows={m.countries.map(r => ({ ...r, Country: country(r.CountryKey), Capital: capital(r.CountryKey), EUStatus: eu(r.EUStatus) }))} maxHeight={340} columns={[
            { key: 'Country', label: t('col.country'), render: r => <span className="chip"><span className="swatch" style={{ background: r.Color }} />{r.Country}</span> },
            { key: 'Capital', label: t('col.capital') },
            { key: 'Currency', label: t('col.currency') },
            { key: 'EUStatus', label: t('col.eu') },
            { key: 'AreaKm2', label: t('col.area'), num: true, format: fmt.int },
          ]} />
        </ChartCard>
      </div>
    </>
  )
}
