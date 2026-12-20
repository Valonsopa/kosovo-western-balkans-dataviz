import { useData } from '../data/DataContext.jsx'
import { PageHeader, YearSlicer, Kpi, ChartCard, Segmented, Insight } from '../components/ui.jsx'
import LineChart from '../charts/LineChart.jsx'
import BarChart from '../charts/BarChart.jsx'
import ColumnChart from '../charts/ColumnChart.jsx'
import { fmt } from '../lib/format.js'
import { GENDER_COLORS } from '../data/measures.js'
import { useT, Rich } from '../i18n/I18n.jsx'

export default function Labour() {
  const { m, filters, setFilter } = useData()
  const { t, gender, act, wage, relabel } = useT()
  const years = m.T.FactLabour.map(r => r.Year).filter((v, i, a) => a.indexOf(v) === i).sort()
  const year = years.includes(filters.year) ? filters.year : years[years.length - 1]
  const g = filters.gender
  const k = (field, yr = year, gg = g) => m.labour(field, yr, gg)
  const d = field => {
    const now = k(field), before = k(field, year - 1)
    return now != null && before != null ? { now, diff: now - before } : null
  }
  const lowerBetter = (field) => { const x = d(field); return x ? { value: x.diff, text: fmt.pp(x.diff), good: x.diff < 0 } : null }
  const higherBetter = (field) => { const x = d(field); return x ? { value: x.diff, text: fmt.pp(x.diff), good: x.diff > 0 } : null }
  const empAll = m.employmentByActivity(year).map(d => ({ ...d, x: act(d.code) }))
  const emp = empAll.slice(0, 10)
  const ageColor = g === 'Total' ? '#257DE0' : GENDER_COLORS[g]

  return (
    <>
      <PageHeader title={t('nav.labour')} subtitle={t('lab.subtitle')}>
        <Segmented label={t('ui.gender')} options={['Total', 'Male', 'Female'].map(v => ({ value: v, label: gender(v) }))} value={g} onChange={v => setFilter('gender', v)} />
        <YearSlicer years={years} />
      </PageHeader>

      <div className="kpis">
        <Kpi label={t('lab.kpi.unemp')} value={fmt.pct(k('UnemploymentRate'))} delta={lowerBetter('UnemploymentRate')} sub={t('lab.age1564')} accent="#F47230" />
        <Kpi label={t('lab.kpi.youth')} value={fmt.pct(k('YouthUnemploymentRate'))} delta={lowerBetter('YouthUnemploymentRate')} sub={t('lab.age1524')} accent="#EC4647" />
        <Kpi label={t('lab.kpi.part')} value={fmt.pct(k('ParticipationRate'))} delta={higherBetter('ParticipationRate')} accent="#257DE0" />
        <Kpi label={t('lab.kpi.emp')} value={fmt.pct(k('EmploymentRate'))} delta={higherBetter('EmploymentRate')} accent="#00B894" />
        <Kpi label={t('lab.kpi.neet')} value={fmt.pct(k('NEETRate'))} delta={lowerBetter('NEETRate')} sub={t('lab.neetSub')} accent="#F2A600" />
        <Kpi label={t('lab.kpi.wage')} value={fmt.eur(m.wage('All sectors', year))} sub={t('lab.wageSub')} accent="#008A17"
          delta={m.wage('All sectors', year - 1) ? { value: 1, text: fmt.signedPct(100 * (m.wage('All sectors', year) / m.wage('All sectors', year - 1) - 1)), good: true } : null} />
      </div>

      <div className="grid">
        <ChartCard span={7} title={t('lab.unemp.title')} subtitle={t('lab.unemp.sub')} source={t('src.lfs')}
          table={{ columns: [{ key: 'Year', label: t('ui.year') }, { key: 'Gender', label: t('ui.gender'), render: r => gender(r.Gender) }, { key: 'UnemploymentRate', label: t('col.unempPct'), num: true, format: fmt.dec1 }], rows: m.T.FactLabour }}>
          <LineChart series={relabel(m.labourSeries('UnemploymentRate'), gender)} format={fmt.pct} markerX={year} highlight={g} yZero height={290} />
        </ChartCard>

        <ChartCard span={5} title={t('lab.age.title', { year })} subtitle={t('lab.age.sub', { g: g === 'Total' ? t('lab.bothGenders') : gender(g) })} source={t('src.lfs')}>
          <BarChart data={m.unempByAge(year, g)} format={fmt.pct} color={ageColor} labelWidth={70}
            tipExtra={d => [{ label: t('lab.unemployed'), value: fmt.compact(d.count * 1000) }]} />
          <Insight><Rich text={t('lab.youthIns', { v: fmt.dec1(k('YouthUnemploymentRate') / k('UnemploymentRate')) })} /></Insight>
        </ChartCard>

        <ChartCard span={7} title={t('lab.emp.title', { year })} subtitle={t('lab.emp.sub')} source={t('src.lfs')}
          table={{ columns: [{ key: 'x', label: t('col.activity') }, { key: 'Male', label: t('col.thousands', { g: gender('Male') }), num: true, format: fmt.dec1 }, { key: 'Female', label: t('col.thousands', { g: gender('Female') }), num: true, format: fmt.dec1 }], rows: empAll }}>
          <ColumnChart data={emp} mode="stacked" keys={[{ key: 'Male', label: gender('Male'), color: GENDER_COLORS.Male }, { key: 'Female', label: gender('Female'), color: GENDER_COLORS.Female }]}
            format={fmt.dec1} height={300} xLabel={x => (x.length > 12 ? x.slice(0, 11) + '…' : x)} />
        </ChartCard>

        <ChartCard span={5} title={t('lab.part.title')} subtitle={t('lab.part.sub')} source={t('src.lfs')}>
          <LineChart series={relabel(m.labourSeries('ParticipationRate', ['Male', 'Female']), gender)} format={fmt.pct} markerX={year} yZero height={240} />
          <Insight><Rich text={t('lab.gapIns', { year, v: fmt.dec1(k('ParticipationRate', year, 'Male') - k('ParticipationRate', year, 'Female')) })} /></Insight>
        </ChartCard>

        <ChartCard span={12} title={t('lab.wage.title')} subtitle={t('lab.wage.sub', { year, v: fmt.signedPct(100 * (m.wage('Public sector', year) / m.wage('Private Sector', year) - 1)) })} source={t('src.wages')}>
          <LineChart series={relabel(m.wageSeries(), wage)} format={fmt.eur} markerX={year} height={260} />
        </ChartCard>
      </div>
    </>
  )
}
