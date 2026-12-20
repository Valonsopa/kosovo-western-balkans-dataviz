import { useState } from 'react'
import { useData } from '../data/DataContext.jsx'
import { PageHeader, YearSlicer, Kpi, ChartCard, Segmented } from '../components/ui.jsx'
import LineChart from '../charts/LineChart.jsx'
import BarChart from '../charts/BarChart.jsx'
import Donut from '../charts/Donut.jsx'
import Treemap from '../charts/Treemap.jsx'
import ColumnChart from '../charts/ColumnChart.jsx'
import { fmt } from '../lib/format.js'
import { REGION_COLORS } from '../data/measures.js'
import { useT } from '../i18n/I18n.jsx'

export default function Trade() {
  const { m, filters } = useData()
  const { t, region, partner: pName, hs } = useT()
  const series = m.tradeByYear()
  const years = series.map(d => d.x)
  const year = years.includes(filters.year) ? filters.year : years[years.length - 1]
  const [flow, setFlow] = useState('ImportsEURm')   // like a Power BI bookmark toggle
  const [partner, setPartner] = useState(null)       // like Power BI drill-through
  const tt = m.tradeTotals(year), tp = m.tradeTotals(year - 1)
  const flowLabel = flow === 'ImportsEURm' ? t('tr.imports') : t('tr.exports')
  const flowColor = flow === 'ImportsEURm' ? '#EC4647' : '#257DE0'
  const top = m.topPartners(year, flow, 12).map(d => ({ ...d, label: pName(d.key, d.label), regionLabel: region(d.region) }))
  const partnerName = partner && pName(partner, m.partner.get(partner)?.PartnerCountry)
  const hsRows = m.tradeByHS(year, flow).map(d => ({ ...d, label: hs(d.code, d.label) }))

  return (
    <>
      <PageHeader title={t('nav.trade')} subtitle={t('tr.subtitle')}>
        <Segmented label={t('ui.view')} options={[{ value: 'ImportsEURm', label: t('tr.imports') }, { value: 'ExportsEURm', label: t('tr.exports') }]} value={flow} onChange={setFlow} />
        <YearSlicer years={years} />
      </PageHeader>

      <div className="kpis">
        <Kpi label={t('tr.kpi.exp', { year })} value={fmt.eurM(tt.exp)} accent="#257DE0"
          delta={tp.exp ? { value: tt.exp - tp.exp, text: fmt.signedPct(100 * (tt.exp / tp.exp - 1)), good: tt.exp > tp.exp } : null} />
        <Kpi label={t('tr.kpi.imp', { year })} value={fmt.eurM(tt.imp)} accent="#EC4647"
          delta={tp.imp ? { value: tt.imp - tp.imp, text: fmt.signedPct(100 * (tt.imp / tp.imp - 1)), good: null } : null} />
        <Kpi label={t('tr.kpi.bal')} value={fmt.eurM(tt.balance)} accent="#F47230" sub={t('tr.balSub')} />
        <Kpi label={t('tr.kpi.cov')} value={fmt.pct(tt.coverage)} accent="#F2A600" sub={t('tr.covSub')} />
        <Kpi label={t('tr.kpi.eu')} value={fmt.pct(tt.euShareExp)} accent="#00B894" />
      </div>

      <div className="grid">
        <ChartCard span={7} title={t('tr.line.title')} subtitle={t('tr.line.sub', { year, v: fmt.dec1(tt.imp / tt.exp) })} source={t('src.trade')}
          table={{ columns: [{ key: 'x', label: t('ui.year') }, { key: 'Exports', label: `${t('tr.exports')} (${t('col.eurM')})`, num: true, format: fmt.int }, { key: 'Imports', label: `${t('tr.imports')} (${t('col.eurM')})`, num: true, format: fmt.int }], rows: series }}>
          <LineChart series={[
            { key: 'Imports', label: t('tr.imports'), color: '#EC4647', values: series.map(d => ({ x: d.x, y: d.Imports })) },
            { key: 'Exports', label: t('tr.exports'), color: '#257DE0', values: series.map(d => ({ x: d.x, y: d.Exports })) },
          ]} format={fmt.int} area markerX={year} yZero height={290} />
        </ChartCard>

        <ChartCard span={5} title={t('tr.region.title', { flow: flowLabel, year })} source={t('src.trade')}>
          <Donut items={m.tradeByRegion(year, flow).filter(d => d.value >= 0.5).map(d => ({ ...d, label: region(d.label) }))} format={v => fmt.eurM(v)} centerLabel={flowLabel.toLowerCase()} size={200} />
        </ChartCard>

        <ChartCard span={6} title={t('tr.top.title', { flow: flowLabel, year })} subtitle={t('tr.top.sub')} source={t('src.trade')}>
          <BarChart data={top.map(d => ({ ...d, color: REGION_COLORS[d.region] }))} format={fmt.int} labelWidth={140} onClick={d => setPartner(d.key)}
            tipExtra={d => [{ label: t('ui.region'), value: d.regionLabel }, { label: t('ui.share'), value: fmt.pct((100 * d.value) / (flow === 'ImportsEURm' ? tt.imp : tt.exp)) }]} />
        </ChartCard>

        <ChartCard span={6} title={partner ? t('tr.drill.title', { p: partnerName }) : t('tr.drill.empty')} subtitle={partner ? t('tr.drill.sub') : t('tr.drill.subEmpty')}
          actions={partner && <button className="segmented small" style={{ border: 0, cursor: 'pointer', padding: '4px 10px' }} onClick={() => setPartner(null)}>✕ {t('ui.clear')}</button>}>
          {partner ? (
            <ColumnChart data={m.partnerHistory(partner)} keys={[{ key: 'Exports', label: t('tr.exports'), color: '#257DE0' }, { key: 'Imports', label: t('tr.imports'), color: '#EC4647' }]}
              markerX={year} format={fmt.int} height={300} />
          ) : (
            <div className="state" style={{ height: 300 }}>{t('tr.drill.none')}</div>
          )}
        </ChartCard>

        <ChartCard span={12} title={t('tr.hs.title', { flow: flowLabel, year })} subtitle={t('tr.hs.sub')} source={t('src.trade')}
          table={{ columns: [{ key: 'code', label: 'HS' }, { key: 'label', label: t('col.section') }, { key: 'value', label: t('col.eurM'), num: true, format: fmt.dec1 }], rows: hsRows }}>
          <Treemap items={hsRows.map(d => ({ label: d.label, value: d.value, group: flowLabel }))} colors={{ [flowLabel]: flowColor }} format={v => fmt.eurM(v)} height={300} />
        </ChartCard>
      </div>
    </>
  )
}
