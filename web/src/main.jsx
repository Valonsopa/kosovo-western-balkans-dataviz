import React from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App.jsx'
import { DataProvider } from './data/DataContext.jsx'
import { I18nProvider } from './i18n/I18n.jsx'
import 'flag-icons/css/flag-icons.min.css'
import './styles.css'

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <I18nProvider>
      <HashRouter>
        <DataProvider>
          <App />
        </DataProvider>
      </HashRouter>
    </I18nProvider>
  </React.StrictMode>
)
