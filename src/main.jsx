import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import { AuthProvider } from './lib/AuthContext.jsx'
import './styles/index.css'
import './styles/glass.css'
import { initAppearance } from './lib/appearance.js'
import { initGlassQuality } from './lib/glass/quality.js'

initAppearance()
initGlassQuality()

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter basename="/True-Homes-CRM">
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
)
