import { useData } from '../data/DataContext.jsx'
import { PageHeader, ChartCard, DataTable } from '../components/ui.jsx'
import { fmt } from '../lib/format.js'
import { useT, Rich } from '../i18n/I18n.jsx'

const RELS = [
  ['FactIndicator', 'DimCountry, DimIndicator, DimYear'],
  ['FactCensus', 'DimMunicipality, DimGender, DimAgeGroup'],
  ['FactPopulation', 'DimMunicipality, DimYear'],
  ['FactLabour / FactUnemploymentAge', 'DimGender, DimYear'],
  ['FactEmployment', 'DimActivity, DimGender, DimYear'],
  ['FactGVA', 'DimActivity, DimYear'],
  ['FactGDP / FactWages', 'DimYear'],
  ['FactCPI', 'DimDate → DimYear'],
  ['FactCPIGroup', 'DimCOICOP, DimYear'],
  ['FactTradePartner', 'DimPartner, DimYear'],
  ['FactTradeHS', 'DimHSSection, DimYear'],
]

export default function About() {
  const { m } = useData()
  const { t } = useT()
  const tables = Object.entries(m.T).map(([name, rows]) => ({ name, dim: name.startsWith('Dim'), rows: rows.length, cols: Object.keys(rows[0] ?? {}).length }))
    .map(r => ({ ...r, type: t(r.dim ? 'type.dim' : 'type.fact') }))
  const link = (href, text) => <> <a href={href} target="_blank" rel="noreferrer">{text}</a></>

  return (
    <>
      <PageHeader title={t('ab.title')} subtitle={t('ab.subtitle')} />
      <div className="grid">
        <ChartCard span={6} title={t('ab.sources')}>
          <div className="prose">
            <ul>
              <li><Rich text={t('ab.s1')} />{link('https://data.worldbank.org', 'data.worldbank.org')}</li>
              <li><Rich text={t('ab.s2')} />{link('https://askdata.rks-gov.net', 'askdata.rks-gov.net')}</li>
              <li><Rich text={t('ab.s3')} />{link('https://www.geoboundaries.org', 'geoboundaries.org')}</li>
            </ul>
            <h3>{t('ab.cleaning')}</h3>
            <ul>
              {['ab.c1', 'ab.c2', 'ab.c3', 'ab.c4', 'ab.c5', 'ab.c6', 'ab.c7'].map(k => <li key={k}><Rich text={t(k)} /></li>)}
            </ul>
            <h3>{t('ab.same')}</h3>
            <p>{t('ab.sameText')}</p>
            <h3>{t('ab.notes')}</h3>
            <ul>
              <li>{t('ab.n1')}</li>
              <li>{t('ab.n2')}</li>
            </ul>
          </div>
        </ChartCard>

        <ChartCard span={6} title={t('ab.model.title')} subtitle={t('ab.model.sub', { d: tables.filter(r => r.dim).length, f: tables.filter(r => !r.dim).length })}>
          <DataTable maxHeight={260} rows={RELS.map(([f, d]) => ({ f, d }))} columns={[{ key: 'f', label: t('col.fact') }, { key: 'd', label: t('col.dims') }]} />
          <div style={{ height: 12 }} />
          <DataTable maxHeight={330} rows={tables} columns={[
            { key: 'name', label: t('col.tbl') }, { key: 'type', label: t('col.type') },
            { key: 'rows', label: t('col.rows'), num: true, format: fmt.int }, { key: 'cols', label: t('col.cols'), num: true },
          ]} />
        </ChartCard>
      </div>
    </>
  )
}
