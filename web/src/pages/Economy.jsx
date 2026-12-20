import { useData } from '../data/DataContext.jsx'
import { PageHeader, YearSlicer, Kpi, ChartCard } from '../components/ui.jsx'
import ColumnChart from '../charts/ColumnChart.jsx'
import Treemap from '../charts/Treemap.jsx'
import LineChart from '../charts/LineChart.jsx'
import BarChart from '../charts/BarChart.jsx'
import { fmt } from '../lib/format.js'
import { SECTOR_COLORS } from '../data/measures.js'
import { useT } from '../i18n/I18n.jsx'

export default function Economy() {
  const { m, filters } = useData()
  const { t, act, sector, country, relabel } = useT()
  const years = m.T.FactGDP.map(r => r.Year)
  const year = years.includes(filters.year) ? filters.year : years[years.length - 1]
  const g = m.gdpRow(year), gp = m.gdpRow(year - 1)
  const gva = m.gvaByActivity(year).map(d => ({ ...d, ActivityShort: act(d.ActivityCode), SectorLabel: sector(d.Sector) }))
  const growth = m.wb('gdp_growth', 'XKX', year)
  const components = g ? [
    { label: t('eco.kpi.hh'), value: g.Householdconsumption, color: '#257DE0' },
    { label: t('eco.c.gov'), value: g.Governmentconsumption, color: '#00B894' },
    { label: t('eco.c.inv'), value: g.InvestmentGFCF, color: '#F2A600' },
    { label: t('eco.c.exp'), value: g.Exportsofgoods + g.Exportsofservices, color: '#008A17' },
    { label: t('eco.c.imp'), value: -(g.Importsofgoods + g.Importsofservices), color: '#EC4647' },
  ] : []

  return (
    <>
      <PageHeader title={t('nav.economy')} subtitle={t('eco.subtitle')}>
        <YearSlicer years={years} />
      </PageHeader>

      <div className="kpis">
        <Kpi label={t('ov.kpi.gdp', { year })} value={fmt.eurM(g?.GDP)} accent="#257DE0"
          delta={gp ? { value: 1, text: fmt.signedPct(100 * (g.GDP / gp.GDP - 1)) + ' ' + t('ui.nominal'), good: g.GDP > gp.GDP } : null} />
        <Kpi label={t('eco.kpi.growth')} value={fmt.pct(growth)} accent="#00B894" sub={t('eco.growthSub')} />
        <Kpi label={t('ov.kpi.gdppc')} value={fmt.eur(g?.GDPperCapitaEUR)} accent="#F2A600"
          delta={gp ? { value: 1, text: fmt.signedPct(100 * (g.GDPperCapitaEUR / gp.GDPperCapitaEUR - 1)), good: g.GDPperCapitaEUR > gp.GDPperCapitaEUR } : null} />
        <Kpi label={t('eco.kpi.inv')} value={fmt.pct(g ? (100 * g.InvestmentGFCF) / g.GDP : null)} accent="#EE7FAC" sub={t('eco.invSub')} />
        <Kpi label={t('eco.kpi.hh')} value={fmt.pct(g ? (100 * g.Householdconsumption) / g.GDP : null)} accent="#F47230" sub={t('eco.hhSub')} />
      </div>

      <div className="grid">
        <ChartCard span={7} title={t('eco.gdp.title')} source={t('src.na')}
          table={{ columns: [{ key: 'x', label: t('ui.year') }, { key: 'GDP', label: t('col.gdp'), num: true, format: fmt.int }], rows: m.T.FactGDP.map(r => ({ x: r.Year, GDP: r.GDP })) }}>
          <ColumnChart data={m.T.FactGDP.map(r => ({ x: r.Year, GDP: r.GDP }))} keys={[{ key: 'GDP', label: t('ind.gdp_usd'), color: '#257DE0' }]} markerX={year} format={fmt.int} height={290} />
        </ChartCard>

        <ChartCard span={5} title={t('eco.exp.title', { year })} subtitle={t('eco.exp.sub')} source={t('src.na')}>
          <BarChart data={components} format={fmt.int} labelWidth={170} />
        </ChartCard>

        <ChartCard span={7} title={t('eco.gva.title', { year })} subtitle={t('eco.gva.sub')} source={t('src.naNace')}
          table={{ columns: [{ key: 'ActivityShort', label: t('col.activity') }, { key: 'SectorLabel', label: t('col.sector') }, { key: 'value', label: t('col.gva'), num: true, format: fmt.int }], rows: [...gva].sort((a, b) => b.value - a.value) }}>
          <Treemap items={gva.map(d => ({ label: d.ActivityShort, value: d.value, group: d.Sector, groupLabel: d.SectorLabel }))} colors={SECTOR_COLORS} format={v => fmt.eurM(v)} height={320} />
        </ChartCard>

        <ChartCard span={5} title={t('eco.struct.title')} subtitle={t('eco.struct.sub')} source={t('src.na')}>
          <ColumnChart data={m.gvaShareBySector()} mode="stacked100" keys={Object.entries(SECTOR_COLORS).map(([key, color]) => ({ key, label: sector(key), color }))} markerX={year} height={320} />
        </ChartCard>

        <ChartCard span={12} title={t('eco.growth.title')} subtitle={t('eco.growth.sub')} source={`${t('src.wbShort')} (NY.GDP.MKTP.KD.ZG)`}>
          <LineChart series={relabel(m.wbSeries('gdp_growth'), country)} format={fmt.pct} highlight="XKX" markerX={year} refLine={{ y: 0, label: '' }} height={280} />
        </ChartCard>
      </div>
    </>
  )
}
