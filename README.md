# PhotonLab

An interactive, zero-dependency educational simulator for integrated photonic AI matrix operations. It demonstrates a complex-field 2×2 Mach–Zehnder interferometer, SVD-based matrix-vector propagation, phase noise, thermal drift, ADC precision, coherent readout, electronic ReLU, and illustrative end-to-end energy/latency scenarios.

## Run it

Requirements: Node.js 18+ (the server and tests use built-in modules only). From this folder, run:

```sh
npm run dev
```

Open `http://localhost:3000`. No install step or external service is required. To run the production-output smoke test, use `npm test`.

For production, run `npm run build`. This copies only the browser assets into `dist/`; Vercel is configured to serve that static output, while `server.mjs` remains a local development server.

## Explore the controls

- **Chip visualization**: the layered, rotatable canvas view reflects the selected 2×2 MZI or shared-control 3×3 Reck-style topology. Drag to rotate; use the view buttons for rotation, zoom, reset, and motion. Reduced-motion preferences disable the animated field pulse by default; pressing Play is an explicit override, and a new reduced-motion preference pauses it again. Geometry and pulse brightness are illustrative, not a physical field solution.
- **MZI relative arm phase**: the single-input field is split into two paths. A change of π in the lower-arm phase steers the output from one port to the other. Upper/lower phase sliders and input/output coupler balance are independently modeled by complex 2×2 transfer matrices.
- **Matrix A and input x**: edit the 3×3 real-valued matrix and vector; all results update in the browser. “New sample” makes another example.
- **Phase noise (σ radians)**: independent Gaussian phase perturbations in the two modeled unitary stages. **Thermal drift** adds an opposing linear phase gradient across the mesh stages. **ADC effective precision** selects a signed uniform quantizer; the default represents an illustrative 8-bit readout.
- **Electronic ReLU**: applies max(0, y) after readout, on both optical and digital paths, to compare like with like.
- **Hardware scenario controls**: adjust optical I/O, electronic memory, and electronic arithmetic energy assumptions and the equivalent matrix size. The displayed electronic model includes 4-byte weight/input movement over an assumed 1 TB/s memory channel and 50 TOPS compute rate. Optical energy assumes 0.05 pJ per operation plus two conversion-bound values per channel; optical latency assumes 750 ps of conversion/readout overhead plus 1 cm of propagation in silicon at n_eff = 2.85.

## Math and scope

For a coupler with through-power fraction `ρ`, the lossless complex field transfer matrix is `[[√ρ, i√(1−ρ)], [i√(1−ρ), √ρ]]`. An MZI transfer is `C_out · diag(e^{iθ}, e^{iφ}) · C_in`; measured port power is the squared magnitude of each output field.

For the matrix core, a one-sided Jacobi SVD gives `A = UΣVᵀ`. Complex field amplitudes pass through the `Vᵀ`, `Σ`, and `U` stages in sequence. Because passive attenuators cannot provide gain, singular values are normalized to the largest value and a common scale factor is applied electronically after readout. The detector model uses balanced coherent (homodyne-style) readout of the signed real field quadrature, followed by signed ADC quantization. This is necessary to preserve positive and negative values; direct intensity measurement alone loses field sign and cannot implement an arbitrary signed matrix output.

The SVD demo is real-valued and small; noise/drift perturbations are a pedagogical abstraction, not a detailed component-level photonic circuit or fabrication model. Hardware comparison numbers are editable scenario estimates, not measured results or guarantees. The optical estimate omits laser wall-plug losses, static phase-heater power, implementation-specific losses and utilization effects; the electronic scenario is likewise a simplified model. Actual comparisons depend on workload mapping and the particular hardware.

The site is based on Obuli Jai Kishore G.V.'s paper *Optical Computing: Accelerating Artificial Intelligence Matrix Operations Using Integrated Photonics*, which cites Reck et al. (1994), Clements et al. (2016), and Shen et al. (2017).
