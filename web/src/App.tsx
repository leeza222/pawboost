import { Suspense, lazy } from 'react'
import { NavLink, Route, Routes } from 'react-router-dom'
import About from './pages/About'
import Home from './pages/Home'

// ML pages are code-split so the landing page never downloads the ONNX runtime
const Coach = lazy(() => import('./pages/Coach'))
const Sponsor = lazy(() => import('./pages/Sponsor'))
const Shelter = lazy(() => import('./pages/Shelter'))

export default function App() {
  return (
    <div className="app">
      <header className="topbar">
        <NavLink to="/" className="brand">🐾 PawBoost</NavLink>
        <nav>
          <NavLink to="/coach">Photo Coach</NavLink>
          <NavLink to="/sponsor">Sponsor a Pet</NavLink>
          <NavLink to="/shelter">Shelter view</NavLink>
          <NavLink to="/about">How it works</NavLink>
        </nav>
      </header>
      <main>
        <Suspense fallback={<p className="muted">Loading…</p>}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/coach" element={<Coach />} />
          <Route path="/sponsor" element={<Sponsor />} />
          <Route path="/shelter" element={<Shelter />} />
          <Route path="/about" element={<About />} />
          <Route path="*" element={<Home />} />
        </Routes>
        </Suspense>
      </main>
      <footer>
        Demo for the PetFinder.my AI Fur Good hackathon · all payments are simulated · models run in your browser
      </footer>
    </div>
  )
}
