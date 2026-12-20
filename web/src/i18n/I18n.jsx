import { createContext, useContext, useMemo, useState, Fragment } from 'react'
import * as d3 from 'd3'
import D, { LANGS } from './dict.js'
import { setUnitLocale } from '../lib/format.js'

const I18nCtx = createContext(null)

// number & date conventions per language (sq/mk: 1.234,5 and local month names)
const NUMBER = {
  en: { decimal: '.', thousands: ',', grouping: [3], currency: ['$', ''], minus: '−' },
  sq: { decimal: ',', thousands: '.', grouping: [3], currency: ['', ' €'], minus: '−' },
  mk: { decimal: ',', thousands: '.', grouping: [3], currency: ['', ' ден.'], minus: '−' },
}
const TIME = {
  en: {
    dateTime: '%x, %X', date: '%-m/%-d/%Y', time: '%-I:%M:%S %p', periods: ['AM', 'PM'],
    days: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    shortDays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    shortMonths: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  },
  sq: {
    dateTime: '%A, %e %B %Y, %X', date: '%d.%m.%Y', time: '%H:%M:%S', periods: ['PD', 'MD'],
    days: ['e diel', 'e hënë', 'e martë', 'e mërkurë', 'e enjte', 'e premte', 'e shtunë'],
    shortDays: ['Die', 'Hën', 'Mar', 'Mër', 'Enj', 'Pre', 'Sht'],
    months: ['janar', 'shkurt', 'mars', 'prill', 'maj', 'qershor', 'korrik', 'gusht', 'shtator', 'tetor', 'nëntor', 'dhjetor'],
    shortMonths: ['jan', 'shk', 'mar', 'pri', 'maj', 'qer', 'korr', 'gush', 'sht', 'tet', 'nën', 'dhj'],
  },
  mk: {
    dateTime: '%A, %e %B %Y г. %X', date: '%d.%m.%Y', time: '%H:%M:%S', periods: ['AM', 'PM'],
    days: ['недела', 'понеделник', 'вторник', 'среда', 'четврток', 'петок', 'сабота'],
    shortDays: ['нед', 'пон', 'вто', 'сре', 'чет', 'пет', 'саб'],
    months: ['јануари', 'февруари', 'март', 'април', 'мај', 'јуни', 'јули', 'август', 'септември', 'октомври', 'ноември', 'декември'],
    shortMonths: ['јан', 'фев', 'мар', 'апр', 'мај', 'јун', 'јул', 'авг', 'сеп', 'окт', 'ное', 'дек'],
  },
}
// ASK uses some historical ISO codes - map them to current ones for Intl.DisplayNames
const ISO_FIX = { XS: 'RS', XM: 'ME', UK: 'GB', EL: 'GR' }

function applyLocale(lang) {
  d3.formatDefaultLocale(NUMBER[lang])
  d3.timeFormatDefaultLocale(TIME[lang])
  setUnitLocale(lang)
  document.documentElement.lang = lang
}

function initialLang() {
  const saved = typeof localStorage !== 'undefined' && localStorage.getItem('lang')
  return LANGS.includes(saved) ? saved : 'en'
}

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(initialLang)

  const value = useMemo(() => {
    applyLocale(lang)  // must run before children render so d3.format() uses the right locale
    const idx = LANGS.indexOf(lang)
    const regionNames = (() => { try { return new Intl.DisplayNames([lang], { type: 'region' }) } catch { return null } })()
    const t = (key, vars) => {
      const row = D[key]
      let s = row ? row[idx] ?? row[0] : key
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, v)
      return s
    }
    const has = key => key in D
    const tOr = (key, fallback) => (has(key) ? t(key) : fallback)
    return {
      lang, t,
      setLang: l => { localStorage.setItem('lang', l); setLangState(l) },
      country: c => tOr(`country.${c}`, c),
      countryShort: c => tOr(`countryShort.${c}`, tOr(`country.${c}`, c)),
      ind: key => tOr(`ind.${key}`, key),
      unit: u => tOr(`unit.${u}`, u),
      act: code => tOr(`act.${code}`, code),
      sector: s => tOr(`sector.${s}`, s),
      region: r => tOr(`region.${r}`, r),
      gender: g => tOr(`gender.${g}`, g),
      wage: s => tOr(`wage.${s}`, s),
      coicop: c => tOr(`coicop.${c}`, c),
      hs: c => tOr(`hs.${c}`, c),
      eu: s => tOr(`eu.${s}`, s),
      capital: c => tOr(`capital.${c}`, c),
      cat: c => tOr(`cat.${c}`, c),
      /** replace series/item labels: relabel(series, country) */
      relabel: (arr, fn, k = 'key') => arr.map(d => ({ ...d, label: fn(d[k], d.label) })),
      partner: (iso2, fallback) => {
        const code = ISO_FIX[iso2] ?? iso2
        if (regionNames && /^[A-Z]{2}$/.test(code)) {
          try { const n = regionNames.of(code); if (n && n !== code) return lang === 'en' ? n.replace(/\bKosovo\b/, 'Kosova') : n } catch { /* unknown code */ }
        }
        return fallback ?? iso2
      },
    }
  }, [lang])

  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>
}

export const useT = () => useContext(I18nCtx)

/** Renders a translated string, turning **text** into <b>text</b>. */
export function Rich({ text }) {
  return text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <b key={i}>{part}</b> : <Fragment key={i}>{part}</Fragment>))
}
