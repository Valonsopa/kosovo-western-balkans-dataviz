import * as d3 from 'd3'
import { useData } from '../data/DataContext.jsx'
import { PageHeader, YearSlicer, Kpi, ChartCard } from '../components/ui.jsx'
import LineChart from '../charts/LineChart.jsx'
import BarChart from '../charts/BarChart.jsx'
import Heatmap from '../charts/Heatmap.jsx'
import { fmt } from '../lib/format.js'
import { useT } from '../i18n/I18n.jsx'

export default function Prices() {
  const { m, filters } = useData()
  const { t, coicop, country, relabel } = useT()
  const groupYears = [...new Set(m.T.FactCPIGroup.map(r => r.Year))].sort()
  const years = m.years.filter(y => y <= 2026)
  const year = filters.year
  const gYear = groupYears.includes(year) ? year : groupYears[groupYears.length - 1]
  const latest = m.latestCpi(), peak = m.peakCpi()
  const mfmt = d3.utcFormat('%b %Y')
  const avg = m.avgCpiYear(year)

  return (
    <>
      <PageHeader title={t('nav.prices')} subtitle={t('pr.subtitle')}>
        <YearSlicer years={years} />
      </PageHeader>

      <div className="kpis">
        <Kpi label={t('pr.kpi.latest', { m: mfmt(latest.date) })} value={fmt.pct(latest.value)} accent="#EC4647" sub={t('pr.yoy')} />
        <Kpi label={t('pr.kpi.peak')} value={fmt.pct(peak.value)} accent="#F47230" sub={mfmt(peak.date)} />
        <Kpi label={t('pr.kpi.avg', { year })} value={fmt.pct(avg)} accent="#F2A600" sub={t('pr.avgSub')} />
        <Kpi label={t('pr.kpi.level')} value={fmt.signedPct(d3.mean(m.T.FactCPI.filter(r => r.Date.startsWith(String(year)) && r.Index2015 != null), r => r.Index2015) - 100)} accent="#257DE0" sub={t('pr.levelSub', { year })} />
      </div>

      <div className="grid">
        <ChartCard span={12} title={t('pr.monthly.title')} subtitle={t('pr.monthly.sub')} source={t('src.cpi')}
          table={{ columns: [{ key: 'Date', label: t('ui.month') }, { key: 'YoYChange', label: t('col.yoy'), num: true, format: fmt.dec1 }, { key: 'Index2015', label: t('col.index'), num: true, format: fmt.dec1 }], rows: [...m.T.FactCPI].reverse() }}>
          <LineChart series={[{ key: 'cpi', label: t('ov.m.infl'), color: '#EC4647', values: m.cpiMonthly() }]} xType="date" format={fmt.pct}
            refLine={{ y: 2, label: t('pr.ecb') }} endLabels={false} area height={280} />
        </ChartCard>

        <ChartCard span={7} title={t('pr.heat.title')} subtitle={t('pr.heat.sub')} source={t('src.cpiAnnual')}>
          <Heatmap rows={[...m.coicop.values()].map(c => ({ key: c.COICOPCode, label: coicop(c.COICOPCode) }))} cols={groupYears}
            cells={m.T.FactCPIGroup.map(r => ({ row: r.COICOPCode, col: r.Year, value: r.AnnualChangePct }))} selectedCol={gYear} />
        </ChartCard>

        <ChartCard span={5} title={t('pr.group.title', { year: gYear })} subtitle={t('pr.group.sub')} source={t('src.cpiAnnual')}>
          <BarChart data={m.coicopByYear(gYear).map(d => ({ ...d, label: coicop(d.code), color: d.value >= 0 ? '#EC4647' : '#257DE0' }))} format={v => d3.format('+.1f')(v) + '%'} labelWidth={180} rowHeight={26} />
        </ChartCard>

        <ChartCard span={12} title={t('pr.wb.title')} subtitle={t('pr.wb.sub')} source={`${t('src.wbShort')} (FP.CPI.TOTL.ZG)`}>
          <LineChart series={relabel(m.wbSeries('inflation'), country)} format={fmt.pct} highlight="XKX" markerX={year} refLine={{ y: 2, label: '2%' }} height={280} />
        </ChartCard>
      </div>
    </>
  )
}
