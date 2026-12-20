import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { buildModel } from './measures.js'
import { rewind } from '../lib/geo.js'

const DataCtx = createContext(null)

/**
 * Loads the star-schema model (the same tables as Power BI) once and keeps the global
 * filters (like Power BI's synced slicers) in one place.
 */
export function DataProvider({ children }) {
  const [state, setState] = useState({ status: 'loading' })
  const [filters, setFilters] = useState({ year: 2024, gender: 'Total', censusYear: 2024, region: 'All' })

  useEffect(() => {
    const base = import.meta.env.BASE_URL + 'data/'
    const countries = ['XKX', 'ALB', 'SRB', 'MKD', 'MNE', 'BIH']
    Promise.all([
      fetch(base + 'model.json').then(r => r.json()),
      fetch(base + 'geo/kosovo_municipalities.geojson').then(r => r.json()),
      ...countries.map(c => fetch(base + `geo/country_${c}.geojson`).then(r => r.json())),
    ])
      .then(([raw, munis, ...ctry]) => {
        const countryGeo = {
          type: 'FeatureCollection',
          features: ctry.flatMap((g, i) => g.features.map(f => ({ ...f, properties: { ...f.properties, key: countries[i] } }))),
        }
        setState({ status: 'ready', m: buildModel(raw), geo: { munis: rewind(munis), countries: rewind(countryGeo) } })
      })
      .catch(err => setState({ status: 'error', err }))
  }, [])

  const value = useMemo(
    () => ({ ...state, filters, setFilter: (k, v) => setFilters(f => ({ ...f, [k]: v })) }),
    [state, filters]
  )
  return <DataCtx.Provider value={value}>{children}</DataCtx.Provider>
}

export const useData = () => useContext(DataCtx)
