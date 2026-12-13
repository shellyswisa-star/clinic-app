import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import './index.css'
import App from './App.jsx'
import AdminPage from './admin/AdminPage.jsx'
import WhatsAppBotDemo from './components/WhatsAppBotDemo.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<App />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/bot-demo" element={<WhatsAppBotDemo />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)
