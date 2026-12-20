import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { useData } from '../data/DataContext.jsx'
import { useT } from '../i18n/I18n.jsx'

export const PAGES = [
  { path: '/', key: 'overview', icon: 'M3 12l9-8 9 8M5 10v10h14V10' },
  { path: '/population', key: 'population', icon: 'M9 7a3 3 0 106 0 3 3 0 00-6 0M4 21v-2a5 5 0 015-5h6a5 5 0 015 5v2' },
  { path: '/migration', key: 'migration', icon: 'M3 12h14m-4-4l4 4-4 4M21 5v14' },
  { path: '/labour', key: 'labour', icon: 'M4 8h16v11H4zM9 8V5h6v3' },
  { path: '/economy', key: 'economy', icon: 'M4 20V10m6 10V4m6 16v-7m4 7H2' },
  { path: '/trade', key: 'trade', icon: 'M7 7h13l-3-3m3 13H4l3 3' },
  { path: '/prices', key: 'prices', icon: 'M12 3v18m5-14H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6' },
  { path: '/compare', key: 'compare', icon: 'M4 6h16M4 12h10M4 18h6' },
  { path: '/about', key: 'about', icon: 'M12 8h.01M11 12h1v5h1M12 3a9 9 0 110 18 9 9 0 010-18z' },
]

const FLAGS = [
  { lang: 'en', cc: 'gb', name: 'English' },
  { lang: 'sq', cc: 'al', name: 'Shqip' },
  { lang: 'mk', cc: 'mk', name: 'Македонски' },
]

export function Sidebar() {
  const { t, lang, setLang } = useT()
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">
          <svg viewBox="0 0 24 24" width="20" height="20"><path d="M4 17l5-6 4 4 7-9" stroke="#fff" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </div>
        <div>
          <div className="brand-title">{t('brand.l1')}</div>
          <div className="brand-title">{t('brand.l2')}</div>
        </div>
      </div>
      <nav>
        {PAGES.map((p, i) => (
          <NavLink key={p.path} to={p.path} end={p.path === '/'} className={({ isActive }) => 'nav-item' + (isActive ? ' active' : '')}>
            <svg viewBox="0 0 24 24" width="18" height="18"><path d={p.icon} stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span>{i + 1}. {t(`nav.${p.key}`)}</span>
          </NavLink>
        ))}
      </nav>
      <div className="lang-switch" role="group" aria-label={t('lang.label')}>
        {FLAGS.map(f => (
          <button key={f.lang} className={`flag-btn ${lang === f.lang ? 'on' : ''}`} onClick={() => setLang(f.lang)}
            title={f.name} aria-label={f.name} aria-pressed={lang === f.lang}>
            <span className={`fi fi-${f.cc}`} />
            <span className="flag-code">{f.lang.toUpperCase()}</span>
          </button>
        ))}
      </div>
      <div className="sidebar-foot">{t('sidebar.data')}</div>
    </aside>
  )
}

/** Page title + slicer row (mirrors the Power BI slicers). */
export function PageHeader({ title, subtitle, children }) {
  return (
    <header className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="subtitle">{subtitle}</p>}
      </div>
      <div className="filters">{children}</div>
    </header>
  )
}

export function YearSlicer({ years, label, field = 'year' }) {
  const { filters, setFilter } = useData()
  const { t } = useT()
  const value = years.includes(filters[field]) ? filters[field] : years[years.length - 1]
  return (
    <label className="slicer">
      <span>{label ?? t('ui.year')}</span>
      <select value={value} onChange={e => setFilter(field, +e.target.value)}>
        {[...years].reverse().map(y => <option key={y} value={y}>{y}</option>)}
      </select>
    </label>
  )
}

export function Segmented({ label, options, value, onChange }) {
  return (
    <div className="slicer">
      {label && <span>{label}</span>}
      <div className="segmented" role="radiogroup">
        {options.map(o => {
          const v = typeof o === 'object' ? o.value : o
          const l = typeof o === 'object' ? o.label : o
          return <button key={v} role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>
        })}
      </div>
    </div>
  )
}

export function SelectSlicer({ label, options, value, onChange }) {
  return (
    <label className="slicer">
      <span>{label}</span>
      <select value={value} onChange={e => onChange(e.target.value)}>
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  )
}

/**
 * KPI card. delta: { value, text, good: true|false|null } - status colour always paired with an arrow + text.
 */
export function Kpi({ label, value, sub, delta, accent }) {
  const cls = delta ? (delta.good == null ? 'neutral' : delta.good ? 'good' : 'bad') : ''
  return (
    <div className="kpi" style={accent ? { '--accent': accent } : undefined}>
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
      <div className="kpi-foot">
        {delta && <span className={`delta ${cls}`}>{delta.value > 0 ? '▲' : delta.value < 0 ? '▼' : '■'} {delta.text}</span>}
        {sub && <span className="kpi-sub">{sub}</span>}
      </div>
    </div>
  )
}

/** Card around a chart, with a Chart/Table toggle (accessible table view of the same data). */
export function ChartCard({ title, subtitle, source, table, span = 1, children, actions }) {
  const [view, setView] = useState('chart')
  const { t } = useT()
  return (
    <section className={`card span-${span}`}>
      <div className="card-head">
        <div>
          <h2>{title}</h2>
          {subtitle && <p className="card-sub">{subtitle}</p>}
        </div>
        <div className="card-actions">
          {actions}
          {table && (
            <div className="segmented small">
              <button className={view === 'chart' ? 'on' : ''} onClick={() => setView('chart')}>{t('ui.chart')}</button>
              <button className={view === 'table' ? 'on' : ''} onClick={() => setView('table')}>{t('ui.table')}</button>
            </div>
          )}
        </div>
      </div>
      {view === 'chart' || !table ? children : <DataTable {...table} />}
      {source && <div className="card-source">{t('ui.source')}: {source}</div>}
    </section>
  )
}

export function DataTable({ columns, rows, maxHeight = 360 }) {
  const [sort, setSort] = useState(null)
  const sorted = sort ? [...rows].sort((a, b) => {
    const va = a[sort.key], vb = b[sort.key]
    const c = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va ?? '').localeCompare(String(vb ?? ''), document.documentElement.lang)
    return sort.dir * c
  }) : rows
  return (
    <div className="table-wrap" style={{ maxHeight }}>
      <table>
        <thead>
          <tr>
            {columns.map(c => (
              <th key={c.key} className={c.num ? 'num' : ''} onClick={() => setSort(s => ({ key: c.key, dir: s?.key === c.key ? -s.dir : -1 }))}>
                {c.label}{sort?.key === c.key ? (sort.dir < 0 ? ' ↓' : ' ↑') : ''}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r, i) => (
            <tr key={i}>
              {columns.map(c => <td key={c.key} className={c.num ? 'num' : ''}>{c.render ? c.render(r) : c.format ? c.format(r[c.key]) : r[c.key]}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function Insight({ children }) {
  return <div className="insight"><span className="insight-icon">i</span><div>{children}</div></div>
}
