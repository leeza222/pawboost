import { Link } from 'react-router-dom'

export default function Home() {
  return (
    <>
      <h1>Turn every pet listing into steady funding</h1>
      <p className="lede">
        PawBoost gives shelters and rescuers two small machine-learning tools that run entirely in the browser, at
        close to zero cost to host.
      </p>
      <div className="grid">
        <div className="card">
          <h2 style={{ marginTop: 0 }}>📸 Photo Coach</h2>
          <p>Upload a few photos of a pet. The model picks the most appealing one, suggests a crop and builds a shareable card. Pay what you want ($1–3) for the HD version, and the money goes to the shelter.</p>
          <Link className="btn primary" to="/coach">Try Photo Coach</Link>
        </div>
        <div className="card">
          <h2 style={{ marginTop: 0 }}>🏠 Sponsor a Pet</h2>
          <p>The model predicts how long a pet will wait for adoption, turns that into a concrete cost-of-care ask, and gives you a sponsor link to share.</p>
          <Link className="btn primary" to="/sponsor">Build a sponsor page</Link>
        </div>
        <div className="card">
          <h2 style={{ marginTop: 0 }}>📋 Shelter view</h2>
          <p>Upload your listings and see which animals are likely to wait longest, so that is where sponsorship goes first.</p>
          <Link className="btn" to="/shelter">Open shelter view</Link>
        </div>
      </div>
    </>
  )
}
