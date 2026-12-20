import { Routes, Route, useLocation } from 'react-router-dom'
import { useEffect } from 'react'
import { useData } from './data/DataContext.jsx'
import { Sidebar } from './components/ui.jsx'
import { useT } from './i18n/I18n.jsx'
import Overview from './pages/Overview.jsx'
import Population from './pages/Population.jsx'
import Migration from './pages/Migration.jsx'
import Labour from './pages/Labour.jsx'
import Economy from './pages/Economy.jsx'
import Trade from './pages/Trade.jsx'
import Prices from './pages/Prices.jsx'
import Compare from './pages/Compare.jsx'
import About from './pages/About.jsx'

export default function App() {
  const { status, err } = useData()
  const { pathname } = useLocation()
  const { t, lang } = useT()
  useEffect(() => { document.querySelector('.content')?.scrollTo(0, 0) }, [pathname])

  return (
    <div className="layout">
      <Sidebar />
      <main className="content">
        {status === 'loading' && <div className="state"><div className="spinner" />{t('ui.loading')}</div>}
        {status === 'error' && <div className="state error">{t('ui.error')}: {String(err)}</div>}
        {status === 'ready' && (
          <Routes key={lang}>
            <Route path="/" element={<Overview />} />
            <Route path="/population" element={<Population />} />
            <Route path="/migration" element={<Migration />} />
            <Route path="/labour" element={<Labour />} />
            <Route path="/economy" element={<Economy />} />
            <Route path="/trade" element={<Trade />} />
            <Route path="/prices" element={<Prices />} />
            <Route path="/compare" element={<Compare />} />
            <Route path="/about" element={<About />} />
          </Routes>
        )}
      </main>
    </div>
  )
}
