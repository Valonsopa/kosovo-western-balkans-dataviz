/**
 * JavaScript versions of the Power BI DAX measures.
 * Every function has the same name/meaning as the DAX measure in docs/01_PowerBI_Guide.md,
 * so the web app and the Power BI report compute identical numbers from identical tables.
 */
import { sum, mean, max, group, rollup, ascending, descending } from 'd3'

export const COUNTRY_ORDER = ['XKX', 'ALB', 'SRB', 'MKD', 'MNE', 'BIH']
export const GENDER_COLORS = { Male: '#257DE0', Female: '#F47230' }
export const SECTOR_COLORS = { Services: '#257DE0', Industry: '#F47230', Construction: '#00B894', Agriculture: '#F2A600' }
export const REGION_COLORS = {
  'EU-27': '#257DE0', 'Western Balkans': '#F47230', 'Other Europe': '#00B894', Asia: '#F2A600',
  Americas: '#EE7FAC', 'Africa & Oceania': '#008A17', 'Other / Unspecified': '#9CA3AF',
}

export function buildModel(raw) {
  const T = raw
  const byKey = (rows, key) => new Map(rows.map(r => [r[key], r]))
  const country = byKey(T.DimCountry, 'CountryKey')
  const indicator = byKey(T.DimIndicator, 'IndicatorKey')
  const muni = byKey(T.DimMunicipality, 'MunicipalityKey')
  const activity = byKey(T.DimActivity, 'ActivityCode')
  const partner = byKey(T.DimPartner, 'PartnerKey')
  const hs = byKey(T.DimHSSection, 'HSSection')
  const coicop = byKey(T.DimCOICOP, 'COICOPCode')

  // FactIndicator index: ind[key][country][year] = value
  const ind = {}
  for (const r of T.FactIndicator) ((ind[r.IndicatorKey] ??= {})[r.CountryKey] ??= {})[r.Year] = r.Value
  const indSource = {}
  for (const r of T.FactIndicator) indSource[`${r.IndicatorKey}|${r.CountryKey}|${r.Year}`] = r.ValueSource

  let muniCache = null
  const muniFilter = region => r => region === 'All' || muni.get(r.MunicipalityKey).Region === region

  const m = {
    T, country, indicator, muni, activity, partner, hs, coicop,
    countries: COUNTRY_ORDER.map(k => country.get(k)),
    years: T.DimYear.map(d => d.Year),

    // ---------------- World Bank ----------------
    /** [Indicator Value] for one country & year */
    wb: (key, c, y) => ind[key]?.[c]?.[y] ?? null,
    wbSource: (key, c, y) => indSource[`${key}|${c}|${y}`],
    /** latest year with data for an indicator (for KPI fallbacks) */
    wbLatestYear: (key, c, upTo = 2100) => max(Object.keys(ind[key]?.[c] ?? {}).map(Number).filter(y => y <= upTo)),
    /** series per country for line charts */
    wbSeries: (key, countries = COUNTRY_ORDER) =>
      countries.map(c => ({
        key: c, label: country.get(c).Country, color: country.get(c).Color,
        values: Object.entries(ind[key]?.[c] ?? {}).map(([y, v]) => ({ x: +y, y: v })).sort((a, b) => a.x - b.x),
      })),
    /** [WB6 Average] */
    wb6Avg: (key, y) => mean(COUNTRY_ORDER, c => ind[key]?.[c]?.[y] ?? undefined) ?? null,
    /** [Rank in WB6] (1 = best) */
    wbRank: (key, y, c) => {
      const hib = indicator.get(key)?.HigherIsBetter
      const vals = COUNTRY_ORDER.map(k => ({ k, v: ind[key]?.[k]?.[y] })).filter(d => d.v != null)
      vals.sort((a, b) => (hib === '0' ? a.v - b.v : b.v - a.v))
      const i = vals.findIndex(d => d.k === c)
      return i < 0 ? null : { rank: i + 1, of: vals.length }
    },

    // ---------------- Census ----------------
    /** [Census Population] with optional filters */
    census: ({ year = 2024, region = 'All', muniKey, gender, age } = {}) =>
      sum(T.FactCensus.filter(r => r.CensusYear === year && muniFilter(region)(r) &&
        (muniKey == null || r.MunicipalityKey === muniKey) && (!gender || r.Gender === gender) && (!age || r.AgeGroup === age)),
        r => r.Population),
    /** population pyramid rows */
    pyramid: (year, region = 'All') => T.DimAgeGroup.map(a => ({
      age: a.AgeGroup,
      Male: sum(T.FactCensus, r => (r.CensusYear === year && r.AgeGroup === a.AgeGroup && r.Gender === 'Male' && muniFilter(region)(r) ? r.Population : 0)),
      Female: sum(T.FactCensus, r => (r.CensusYear === year && r.AgeGroup === a.AgeGroup && r.Gender === 'Female' && muniFilter(region)(r) ? r.Population : 0)),
    })),
    /** [Share 0-14] / [Share 65+] etc. in % */
    broadShare: (broad, year = 2024, region = 'All') => {
      const ages = new Set(T.DimAgeGroup.filter(a => a.BroadAgeGroup === broad).map(a => a.AgeGroup))
      const rows = T.FactCensus.filter(r => r.CensusYear === year && muniFilter(region)(r))
      return (100 * sum(rows, r => (ages.has(r.AgeGroup) ? r.Population : 0))) / sum(rows, r => r.Population)
    },
    /** one row per municipality: population, change, density ... */
    muniTable: () => (muniCache ??= (() => {
      const pop = rollup(T.FactCensus, v => sum(v, r => r.Population), r => r.MunicipalityKey, r => r.CensusYear)
      const latestEst = max(T.FactPopulation, r => r.Year)
      const migYear = max(T.FactPopulation.filter(r => r.IntEmigration != null), r => r.Year)
      return T.DimMunicipality.map(d => {
        const p24 = pop.get(d.MunicipalityKey)?.get(2024) ?? null
        const p11 = pop.get(d.MunicipalityKey)?.get(2011) ?? null
        const est = T.FactPopulation.filter(r => r.MunicipalityKey === d.MunicipalityKey)
        const mig = est.find(r => r.Year === migYear)
        const emig = sum(est.filter(r => r.IntEmigration != null), r => r.IntEmigration)
        return {
          ...d, pop2024: p24, pop2011: p11,
          changePct: p11 ? (100 * (p24 - p11)) / p11 : null,
          density: p24 / d.AreaKm2,
          popEst: est.find(r => r.Year === latestEst)?.Population,
          emigPer1000: mig ? (1000 * mig.IntEmigration) / mig.Population : null,
          emig2017: emig,
        }
      })
    })()),
    /** [Population Change % 2011-2024] on common municipalities (north had no 2011 census) */
    popChangePct: (region = 'All') => {
      const rows = m.muniTable().filter(r => r.pop2011 && (region === 'All' || r.Region === region))
      return (100 * (sum(rows, r => r.pop2024) - sum(rows, r => r.pop2011))) / sum(rows, r => r.pop2011)
    },

    // ---------------- Population estimates & migration ----------------
    popEstimateSeries: (region = 'All') =>
      Array.from(rollup(T.FactPopulation.filter(muniFilter(region)), v => sum(v, r => r.Population), r => r.Year), ([x, y]) => ({ x, y })).sort((a, b) => a.x - b.x),
    migrationByYear: (region = 'All') =>
      Array.from(group(T.FactPopulation.filter(r => r.IntEmigration != null && muniFilter(region)(r)), r => r.Year), ([x, v]) => ({
        x, Emigration: sum(v, r => r.IntEmigration), Immigration: sum(v, r => r.IntImmigration), Population: sum(v, r => r.Population),
      })).sort((a, b) => a.x - b.x),

    // ---------------- Labour (LFS) ----------------
    /** [Unemployment Rate], [Participation Rate] ... - survey rate for a gender (default Total) */
    labour: (field, year, gender = 'Total') => T.FactLabour.find(r => r.Year === year && r.Gender === gender)?.[field] ?? null,
    labourSeries: (field, genders = ['Male', 'Female', 'Total']) => genders.map(g => ({
      key: g, label: g, color: g === 'Total' ? '#334155' : GENDER_COLORS[g],
      values: T.FactLabour.filter(r => r.Gender === g && r[field] != null).map(r => ({ x: r.Year, y: r[field] })).sort((a, b) => a.x - b.x),
    })),
    unempByAge: (year, gender = 'Total') => T.FactUnemploymentAge
      .filter(r => r.Year === year && r.Gender === gender && r.AgeGroupLFS !== '15-64')
      .map(r => ({ label: r.AgeGroupLFS, value: r.UnemploymentRate, count: r.Unemployed000 })).sort((a, b) => ascending(a.label, b.label)),
    employmentByActivity: year => {
      const rows = T.FactEmployment.filter(r => r.Year === year)
      return Array.from(group(rows, r => r.ActivityCode), ([code, v]) => ({
        x: activity.get(code).ActivityShort, code,
        Male: sum(v.filter(r => r.Gender === 'Male'), r => r.Employed000),
        Female: sum(v.filter(r => r.Gender === 'Female'), r => r.Employed000),
      })).map(d => ({ ...d, total: d.Male + d.Female })).sort((a, b) => b.total - a.total)
    },
    wageSeries: (kind = 'NetWageEUR') => ['Public sector', 'Private Sector', 'All sectors'].map((s, i) => ({
      key: s, label: s.replace(' Sector', ' sector'), color: ['#257DE0', '#F47230', '#334155'][i],
      values: T.FactWages.filter(r => r.Sector === s && r[kind] != null).map(r => ({ x: r.Year, y: r[kind] })).sort((a, b) => a.x - b.x),
    })),
    wage: (sector, year, kind = 'NetWageEUR') => T.FactWages.find(r => r.Sector === sector && r.Year === year)?.[kind] ?? null,

    // ---------------- Economy (ASK) ----------------
    gdpRow: year => T.FactGDP.find(r => r.Year === year) ?? null,
    gdpSeries: () => T.FactGDP.map(r => ({ x: r.Year, y: r.GDP })),
    gvaByActivity: year => T.FactGVA.filter(r => r.Year === year).map(r => ({ ...activity.get(r.ActivityCode), value: r.GVA_EURm })),
    gvaShareBySector: () => {
      const sectors = Object.keys(SECTOR_COLORS)
      return Array.from(group(T.FactGVA, r => r.Year), ([x, v]) => {
        const tot = sum(v, r => r.GVA_EURm)
        const row = { x }
        for (const s of sectors) row[s] = (100 * sum(v.filter(r => activity.get(r.ActivityCode).Sector === s), r => r.GVA_EURm)) / tot
        return row
      }).sort((a, b) => a.x - b.x)
    },

    // ---------------- Trade (ASK) ----------------
    tradeByYear: () => Array.from(group(T.FactTradePartner, r => r.Year), ([x, v]) => ({
      x, Exports: sum(v, r => r.ExportsEURm), Imports: sum(v, r => r.ImportsEURm),
    })).sort((a, b) => a.x - b.x),
    tradeTotals: year => {
      const v = T.FactTradePartner.filter(r => r.Year === year)
      const exp = sum(v, r => r.ExportsEURm), imp = sum(v, r => r.ImportsEURm)
      const euExp = sum(v.filter(r => partner.get(r.PartnerKey)?.Region === 'EU-27'), r => r.ExportsEURm)
      return { exp, imp, balance: exp - imp, coverage: (100 * exp) / imp, euShareExp: (100 * euExp) / exp }
    },
    topPartners: (year, flow = 'ImportsEURm', n = 10) => T.FactTradePartner.filter(r => r.Year === year && r[flow] > 0)
      .map(r => ({ key: r.PartnerKey, label: partner.get(r.PartnerKey)?.PartnerCountry ?? r.PartnerKey, value: r[flow], region: partner.get(r.PartnerKey)?.Region }))
      .sort((a, b) => b.value - a.value).slice(0, n),
    tradeByRegion: (year, flow = 'ImportsEURm') => Array.from(
      rollup(T.FactTradePartner.filter(r => r.Year === year), v => sum(v, r => r[flow]), r => partner.get(r.PartnerKey)?.Region ?? 'Other / Unspecified'),
      ([label, value]) => ({ label, value, color: REGION_COLORS[label] })).sort((a, b) => b.value - a.value),
    tradeByHS: (year, flow = 'ImportsEURm') => T.FactTradeHS.filter(r => r.Year === year && r[flow] > 0)
      .map(r => ({ code: r.HSSection, label: hs.get(r.HSSection).HSSectionName, value: r[flow] })).sort((a, b) => b.value - a.value),
    partnerHistory: key => T.FactTradePartner.filter(r => r.PartnerKey === key).map(r => ({ x: r.Year, Exports: r.ExportsEURm, Imports: r.ImportsEURm })).sort((a, b) => a.x - b.x),

    // ---------------- Prices ----------------
    cpiMonthly: () => T.FactCPI.filter(r => r.YoYChange != null).map(r => ({ x: new Date(r.Date), y: r.YoYChange })),
    latestCpi: () => {
      const r = T.FactCPI.filter(r => r.YoYChange != null).sort((a, b) => descending(a.Date, b.Date))[0]
      return { value: r.YoYChange, date: new Date(r.Date) }
    },
    peakCpi: () => {
      const r = T.FactCPI.filter(r => r.YoYChange != null).sort((a, b) => b.YoYChange - a.YoYChange)[0]
      return { value: r.YoYChange, date: new Date(r.Date) }
    },
    avgCpiYear: year => mean(T.FactCPI.filter(r => r.Date.startsWith(String(year)) && r.YoYChange != null), r => r.YoYChange) ?? null,
    coicopByYear: year => T.FactCPIGroup.filter(r => r.Year === year)
      .map(r => ({ code: r.COICOPCode, label: coicop.get(r.COICOPCode).COICOPGroup, value: r.AnnualChangePct })).sort((a, b) => b.value - a.value),
  }
  return m
}
