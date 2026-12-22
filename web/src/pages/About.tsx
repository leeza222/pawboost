export default function About() {
  return (
    <>
      <h1>How it works</h1>
      <h2>Models</h2>
      <ul>
        <li><b>Photo appeal:</b> an ImageNet MobileNetV3-Large backbone feeds a ridge regression trained on 9,912 PetFinder Pawpularity photos. It is exported to ONNX and runs in your browser.</li>
        <li><b>Adoption speed:</b> a LightGBM model trained on about 15,000 PetFinder listings, using only fields a shelter can type in plus a 32-number summary of the main photo. It is validated with grouped cross-validation by rescuer.</li>
      </ul>
      <h2>Money flow</h2>
      <p>Photo Coach unlocks and sponsorships go directly to the shelter or rescuer. <b>All payments in this demo are simulated.</b> In production, each shelter connects its own payment account (for example a Stripe Payment Link), so PawBoost never holds funds.</p>
      <h2>Cost</h2>
      <p>The site is static files and the models download once (a few MB, cached). No server-side inference means hosting stays close to $0 per 1,000 users.</p>
      <h2>Abuse safeguards</h2>
      <p>Payments are rate-limited (this demo enforces a per-browser cap). Production adds Cloudflare Turnstile before checkout and server-side limits on the payment provider. Sponsor links carry no secrets.</p>
      <h2>Limitations</h2>
      <ul>
        <li>Pawpularity labels are noisy, so photo scores are a rough guide.</li>
        <li>The adoption data comes from Malaysia (2018–2019). Other regions and later years may behave differently.</li>
        <li>Profile tips show associations the model learned, not proven causes.</li>
      </ul>
    </>
  )
}
