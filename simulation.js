// PhotonLab numerical core. No dependencies; usable from both browser modules and Node tests.

export const complex = (re = 0, im = 0) => ({ re, im });
const add = (a, b) => complex(a.re + b.re, a.im + b.im);
const mul = (a, b) => complex(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
const expi = (phase) => complex(Math.cos(phase), Math.sin(phase));
const magnitudeSquared = (a) => a.re * a.re + a.im * a.im;

export function complexMatrixMultiply(left, right) {
  if (!left.length || !right.length || left[0].length !== right.length) {
    throw new Error('Incompatible matrix dimensions.');
  }
  return left.map((row) => right[0].map((_, j) => {
    let value = complex();
    row.forEach((entry, k) => { value = add(value, mul(entry, right[k][j])); });
    return value;
  }));
}

export function applyComplexMatrix(matrix, vector) {
  if (!matrix.length || matrix[0].length !== vector.length) {
    throw new Error('Incompatible matrix and vector dimensions.');
  }
  return matrix.map((row) => row.reduce((sum, entry, j) => add(sum, mul(entry, vector[j])), complex()));
}

/** Symmetric lossless 2×2 directional coupler; `barPower` is the through-port power fraction. */
export function directionalCoupler(barPower = 0.5) {
  const p = Math.min(1, Math.max(0, barPower));
  const bar = Math.sqrt(p);
  const cross = Math.sqrt(1 - p);
  return [[complex(bar), complex(0, cross)], [complex(0, cross), complex(bar)]];
}

/** C_out · diag(e^{iθ}, e^{iφ}) · C_in for a coherent 2-port MZI. */
export function mziTransfer({ theta = 0, phi = 0, inputBarPower = 0.5, outputBarPower = 0.5 } = {}) {
  const input = directionalCoupler(inputBarPower);
  const output = directionalCoupler(outputBarPower);
  const phase = [[expi(theta), complex()], [complex(), expi(phi)]];
  return complexMatrixMultiply(output, complexMatrixMultiply(phase, input));
}

export function runMzi({ theta = 0, phi = 0, inputPhase = 0, inputBarPower = 0.5, outputBarPower = 0.5 } = {}) {
  // Launch one coherent field into port 1; the first coupler creates the two interfering paths.
  const inputCoupler = directionalCoupler(inputBarPower);
  const outputCoupler = directionalCoupler(outputBarPower);
  const input = [complex(1), complex()];
  const armsBeforePhase = applyComplexMatrix(inputCoupler, input);
  const armsAfterPhase = [mul(armsBeforePhase[0], expi(theta)), mul(armsBeforePhase[1], expi(phi + inputPhase))];
  const output = applyComplexMatrix(outputCoupler, armsAfterPhase);
  const transfer = mziTransfer({ theta, phi: phi + inputPhase, inputBarPower, outputBarPower });
  const intensities = output.map(magnitudeSquared);
  return { transfer, input, armsBeforePhase, armsAfterPhase, output, intensities, totalInputPower: input.reduce((sum, field) => sum + magnitudeSquared(field), 0) };
}

/** One-sided Jacobi SVD for finite real square matrices: A = U Σ Vᵀ. */
export function svdReal(matrix, tolerance = 1e-12, maxSweeps = 80) {
  const n = matrix.length;
  if (!n || matrix.some((row) => row.length !== n)) throw new Error('SVD requires a non-empty square matrix.');
  if (matrix.flat().some((value) => !Number.isFinite(value))) throw new Error('Matrix entries must be finite numbers.');
  const b = matrix.map((row) => row.slice());
  const v = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (__, j) => Number(i === j)));
  for (let sweep = 0; sweep < maxSweeps; sweep += 1) {
    let changed = false;
    for (let p = 0; p < n - 1; p += 1) {
      for (let q = p + 1; q < n; q += 1) {
        let alpha = 0; let beta = 0; let gamma = 0;
        for (let i = 0; i < n; i += 1) {
          alpha += b[i][p] ** 2;
          beta += b[i][q] ** 2;
          gamma += b[i][p] * b[i][q];
        }
        if (Math.abs(gamma) <= tolerance * Math.sqrt(alpha * beta)) continue;
        const zeta = (beta - alpha) / (2 * gamma);
        const t = (zeta >= 0 ? 1 : -1) / (Math.abs(zeta) + Math.sqrt(1 + zeta * zeta));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = c * t;
        for (let i = 0; i < n; i += 1) {
          const bp = b[i][p]; const bq = b[i][q];
          b[i][p] = c * bp - s * bq;
          b[i][q] = s * bp + c * bq;
          const vp = v[i][p]; const vq = v[i][q];
          v[i][p] = c * vp - s * vq;
          v[i][q] = s * vp + c * vq;
        }
        changed = true;
      }
    }
    if (!changed) break;
  }
  const columns = Array.from({ length: n }, (_, j) => ({
    sigma: Math.sqrt(b.reduce((sum, row) => sum + row[j] ** 2, 0)),
    index: j,
  })).sort((a, c) => c.sigma - a.sigma);
  const sigma = columns.map((column) => column.sigma);
  const u = Array.from({ length: n }, (_, i) => columns.map(({ sigma: value, index }) => (
    value > tolerance ? b[i][index] / value : Number(i === index)
  )));
  const sortedV = Array.from({ length: n }, (_, i) => columns.map(({ index }) => v[i][index]));
  return { u, sigma, v: sortedV };
}

export function multiplyReal(matrix, vector) {
  if (!matrix.length || matrix.some((row) => row.length !== vector.length)) throw new Error('Incompatible matrix and vector dimensions.');
  return matrix.map((row) => row.reduce((sum, value, j) => sum + value * vector[j], 0));
}

// Box–Muller standard normal generator with an injected uniform source for repeatable tests.
export function gaussian(rng = Math.random) {
  const u1 = Math.max(Number.MIN_VALUE, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function perturbRealUnitary(matrix, { sigma, drift, stage, rng }) {
  const n = matrix.length;
  return matrix.map((row, i) => row.map((value, j) => {
    const gradient = n > 1 ? (i - j) / (n - 1) : 0;
    const phaseError = sigma * gaussian(rng) + stage * drift * gradient;
    return mul(expi(phaseError), value);
  }));
}

function realDiagonal(values) {
  return values.map((value, i) => values.map((_, j) => complex(i === j ? value : 0)));
}

/** SVD optical pipeline, simplified phase errors, balanced-quadrature readout and signed ADC. */
export function simulateOpticalMVM(matrix, vector, {
  phaseNoise = 0,
  thermalDrift = 0,
  bits = 8,
  relu = false,
  rng = Math.random,
} = {}) {
  if (matrix.length !== vector.length || matrix.some((row) => row.length !== vector.length)) {
    throw new Error('Matrix and input dimensions must match.');
  }
  if (!Number.isInteger(bits) || bits < 2 || bits > 24) throw new Error('ADC precision must be an integer from 2 to 24 bits.');
  const decomposition = svdReal(matrix);
  const { u, v, sigma } = decomposition;
  const vTranspose = v[0].map((_, column) => v.map((row) => row[column]));
  // Passive optical attenuators cannot provide gain: normalize Σ to its largest singular value
  // and apply that common scale electronically after coherent readout.
  const outputScale = Math.max(...sigma, 1e-12);
  const stageV = perturbRealUnitary(vTranspose.map((row) => row.map((value) => complex(value))), { sigma: phaseNoise, drift: thermalDrift, stage: -1, rng });
  const stageU = perturbRealUnitary(u.map((row) => row.map((value) => complex(value))), { sigma: phaseNoise, drift: thermalDrift, stage: 1, rng });
  const fieldInput = vector.map((value) => complex(value));
  const inputMix = applyComplexMatrix(stageV, fieldInput);
  const scaled = applyComplexMatrix(realDiagonal(sigma.map((value) => value / outputScale)), inputMix);
  const outputField = applyComplexMatrix(stageU, scaled);
  // Balanced homodyne/coherent detection reads signed field quadrature; direct intensity cannot.
  const quadrature = outputField.map((field) => field.re * outputScale);
  const peak = Math.max(...quadrature.map(Math.abs), 1e-12);
  const levels = 2 ** (bits - 1) - 1;
  const adcStep = peak / levels;
  const quantized = quadrature.map((value) => Math.max(-peak, Math.min(peak, Math.round(value / adcStep) * adcStep)));
  const digitalRaw = multiplyReal(matrix, vector);
  const applyActivation = (values) => values.map((value) => relu ? Math.max(0, value) : value);
  const optical = applyActivation(quantized);
  const digital = applyActivation(digitalRaw);
  const mse = optical.reduce((sum, value, i) => sum + (value - digital[i]) ** 2, 0) / optical.length;
  const dot = optical.reduce((sum, value, i) => sum + value * digital[i], 0);
  const normOptical = Math.sqrt(optical.reduce((sum, value) => sum + value * value, 0));
  const normDigital = Math.sqrt(digital.reduce((sum, value) => sum + value * value, 0));
  const cosine = normOptical === 0 && normDigital === 0 ? 1 : (normOptical === 0 || normDigital === 0 ? 0 : dot / (normOptical * normDigital));
  return { ...decomposition, outputScale, digitalRaw, digital, inputMix, scaled, outputField, quadrature, quantized, optical, mse, cosine, adcStep, adcPeak: peak };
}

/** Transparent illustrative first-order energy/latency scenario, not a hardware benchmark. */
export function estimateTradeoffs({ dimension = 256, opticalIoPj = 5, memoryPj = 200, computePj = 2 } = {}) {
  const n = Math.max(1, dimension);
  const operations = 2 * n * n;
  const bytesMoved = 4 * (n * n + n); // float32 weights plus one input vector
  const electronicMemoryBytesPerSecond = 1e12;
  const electronicComputeOpsPerSecond = 50e12;
  const lightSpeed = 299_792_458;
  const effectiveIndex = 2.85; // paper's approximate silicon waveguide index
  const chipLengthM = 0.01;
  const propagationSeconds = chipLengthM * effectiveIndex / lightSpeed;
  const opticalIoSeconds = 750e-12;
  const opticalLatencySeconds = propagationSeconds + opticalIoSeconds;
  const electronicLatencySeconds = (bytesMoved / electronicMemoryBytesPerSecond) + (operations / electronicComputeOpsPerSecond);
  const opticalEnergyPj = operations * 0.05 + (2 * n * opticalIoPj); // excludes static tuning and laser wall-plug losses
  const electronicEnergyPj = operations * computePj + (n * n + n) * memoryPj;
  return {
    operations, bytesMoved, propagationSeconds, opticalIoSeconds,
    opticalLatencySeconds, electronicLatencySeconds,
    opticalEnergyPj, electronicEnergyPj,
  };
}


/** Michelson phase/readout model; mirror displacement changes the arm's round-trip path by 2d. */
export function michelsonReadout({ wavelengthNm = 550, displacementNm = 0, refractiveIndex = 1, tiltX = 0, tiltY = 0, sampleWidthUm = 0.5, sampleHeightUm = 0.6, samples = 20 } = {}) {
  if (!(wavelengthNm > 0) || !(refractiveIndex > 0)) throw new Error('Wavelength and refractive index must be positive.');
  const wavelengthUm = wavelengthNm / 1000;
  const opdUm = 2 * refractiveIndex * displacementNm / 1000;
  const phaseRadians = 2 * Math.PI * opdUm / wavelengthUm;
  let total = 0;
  for (let iy = 0; iy < samples; iy += 1) for (let ix = 0; ix < samples; ix += 1) {
    const x = (ix / Math.max(1, samples - 1) - 0.5) * 2;
    const y = (iy / Math.max(1, samples - 1) - 0.5) * 2;
    const spatial = 0.22 * wavelengthUm * (x * x + y * y) + 0.32 * tiltX * x + 0.32 * tiltY * y;
    total += 0.5 * (1 + Math.cos(phaseRadians + 2 * Math.PI * spatial / wavelengthUm));
  }
  return { opdUm, phaseRadians, fringeCount: opdUm / wavelengthUm, meanIntensity: total / (samples * samples) };
}

/** Snell's law with angles in degrees. Returns null for total internal reflection. */
export function snellAngle(theta1Degrees, n1 = 1, n2 = 1.33) {
  if (!(n1 > 0) || !(n2 > 0) || !Number.isFinite(theta1Degrees)) throw new Error('Refractive indices and angle must be finite and positive.');
  const sine = n1 * Math.sin(theta1Degrees * Math.PI / 180) / n2;
  if (Math.abs(sine) > 1) return null;
  return Math.asin(sine) * 180 / Math.PI;
}

/** Malus' law for a linearly polarized input and a rotatable analyzer. */
export function malusIntensity(analyzerAngleDegrees = 0) {
  return Math.cos(analyzerAngleDegrees * Math.PI / 180) ** 2;
}

/** Approximate visible-spectrum RGB color for wavelengths from 380 to 780 nm. */
export function visibleWavelengthColor(wavelengthNm = 550) {
  const wavelength = Math.min(780, Math.max(380, wavelengthNm));
  let r = 0; let g = 0; let b = 0;
  if (wavelength < 440) { r = -(wavelength - 440) / 60; b = 1; }
  else if (wavelength < 490) { g = (wavelength - 440) / 50; b = 1; }
  else if (wavelength < 510) { g = 1; b = -(wavelength - 510) / 20; }
  else if (wavelength < 580) { r = (wavelength - 510) / 70; g = 1; }
  else if (wavelength < 645) { r = 1; g = -(wavelength - 645) / 65; }
  else r = 1;
  const attenuation = wavelength < 420 ? 0.3 + 0.7 * (wavelength - 380) / 40 : wavelength > 700 ? 0.3 + 0.7 * (780 - wavelength) / 80 : 1;
  return { r: Math.round(255 * Math.pow(Math.max(0, r * attenuation), 0.8)), g: Math.round(255 * Math.pow(Math.max(0, g * attenuation), 0.8)), b: Math.round(255 * Math.pow(Math.max(0, b * attenuation), 0.8)) };
}
