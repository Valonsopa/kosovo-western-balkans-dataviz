import { geoArea } from 'd3'

/**
 * GeoJSON files (RFC 7946) wind outer rings counter-clockwise, but d3-geo expects clockwise.
 * If a feature covers more than half the globe, its rings are reversed.
 */
export function rewind(fc) {
  const fix = f => {
    if (geoArea(f) <= 2 * Math.PI) return f
    const g = f.geometry
    const rev = poly => poly.map(ring => [...ring].reverse())
    const coordinates = g.type === 'Polygon' ? rev(g.coordinates) : g.coordinates.map(rev)
    return { ...f, geometry: { ...g, coordinates } }
  }
  return { ...fc, features: fc.features.map(f => {
    // MultiPolygon: fix each polygon on its own
    if (f.geometry.type === 'MultiPolygon') {
      const parts = f.geometry.coordinates.map(c => fix({ type: 'Feature', geometry: { type: 'Polygon', coordinates: c } }).geometry.coordinates)
      return { ...f, geometry: { ...f.geometry, coordinates: parts } }
    }
    return fix(f)
  }) }
}
