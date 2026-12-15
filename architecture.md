# PhotonLab architecture

## Product and visual design
A static, dependency-free web application (`index.html`, `styles.css`, `app.js`, `simulation.js`) with a compact canvas PIC and control console. Tests use Node's built-in test runner. No backend or database is required.

Design movement: matte precision laboratory equipment, inspired by scientific instruments and sparse industrial design. Core principles: physical units first, directly editable state, phase transparency, and no unsubstantiated performance claims. Use carbon `#0C0E11`, panel `#12151A`, border `#232830`, slate `#8A94A6`, near-white `#F0F3F8`, amber `#F59E0B` for optical signal, copper `#EF4444` for heaters, cyan `#0EA5E9` for photodetector telemetry. Inter labels; JetBrains Mono tabular numerics. Keep the 68/32 desktop split and stack on mobile. Avoid gradients, blur, heavy shadow and motion that gates information.

## Physics model
The implemented MZI matrix is `[[e^(iφ)sin(θ/2), cos(θ/2)], [e^(iφ)cos(θ/2), -sin(θ/2)]]`. The PIC simulator multiplies complex field vectors by that matrix, computes Ge photocurrent from `0.8 |E|²`, and keeps the field-amplitude verification distinct from unsigned intensity current. Heater power uses the proportional estimate `Pπ≈20 mW`. Realistic SOI mode applies a documented order-of-magnitude propagation loss, phase/coupler perturbation and thermal-crosstalk term; it is illustrative rather than a fabricated-chip model. Three-cell 3×3 mode reuses shared θ/φ controls with fixed cell offsets; it is not a full independently programmable U(3) solver, and UI copy discloses that limit.
