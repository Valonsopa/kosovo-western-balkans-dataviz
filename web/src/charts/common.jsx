import { useEffect, useRef, useState } from 'react'

/** Measures the width of a container so every chart is responsive. */
export function useWidth(min = 280) {
  const ref = useRef(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(min, Math.floor(e.contentRect.width))))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [min])
  return [ref, width]
}

/** Hover tooltip state: position is relative to the chart container. */
export function useTooltip() {
  const [tip, setTip] = useState(null)
  return {
    tip,
    show: (evt, content) => {
      const box = evt.currentTarget.ownerSVGElement?.parentNode ?? evt.currentTarget.parentNode
      const r = box.getBoundingClientRect()
      setTip({ x: evt.clientX - r.left, y: evt.clientY - r.top, content, w: r.width })
    },
    hide: () => setTip(null),
  }
}

export function Tooltip({ tip }) {
  if (!tip) return null
  const left = tip.x > tip.w - 200 ? tip.x - 14 : tip.x + 14
  return (
    <div className="tooltip" style={{ left, top: tip.y + 12, transform: tip.x > tip.w - 200 ? 'translateX(-100%)' : 'none' }}>
      {tip.content}
    </div>
  )
}

export function TipRows({ title, rows }) {
  return (
    <>
      {title && <div className="tip-title">{title}</div>}
      {rows.map((r, i) => (
        <div className="tip-row" key={i}>
          {r.color && <span className="swatch" style={{ background: r.color }} />}
          <span className="tip-label">{r.label}</span>
          <span className="tip-value">{r.value}</span>
        </div>
      ))}
    </>
  )
}

export function Legend({ items }) {
  return (
    <div className="legend">
      {items.map(i => (
        <span key={i.label} className="legend-item">
          <span className={i.line ? 'swatch-line' : 'swatch'} style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  )
}

/** Recessive y grid + labels */
export function YGrid({ scale, width, left, format, ticks = 5 }) {
  return (
    <g className="axis">
      {scale.ticks(ticks).map(t => (
        <g key={t} transform={`translate(0,${scale(t)})`}>
          <line x1={left} x2={width} className={t === 0 ? 'zero' : 'grid'} />
          <text x={left - 8} dy="0.32em" textAnchor="end">{format(t)}</text>
        </g>
      ))}
    </g>
  )
}
