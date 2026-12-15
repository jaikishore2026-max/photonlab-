# PhotonLab requirements

PhotonLab is a 100vh, single-screen scientific instrument for exploring a programmable silicon-photonic matrix core. Its matte carbon interface uses hairline borders, functional amber optical traces, copper heater indicators, cyan detector outputs, Inter labels and JetBrains Mono telemetry. No landing/marketing sections or decorative copy.

The primary schematic is a 1550 nm coherent MZI PIC, with a 2×2 single-cell mode and 3×3 Reck-style mesh visualization. Inputs xᵢ have editable amplitudes in [0,1]; the weight matrix W has numeric entries and preset states (identity, Hadamard, edge kernel, 50:50, random); phase controls θ and φ generate the specified unitary MZI matrix. DECOMPOSE→Φ attempts inverse mapping and must clearly reject targets outside the representable unitary family. Digital FP32 W·x is compared with coherent photonic field outputs, Ge photodiode currents, latency, fidelity and relative error. Ideal and realistic SOI modes expose 0.5 dB/cm loss, ±2% coupler imbalance and thermal crosstalk. TiN heater power is estimated from Pπ≈20 mW.

Render the circuit and propagating wave markers with Canvas requestAnimationFrame; hovering components surfaces a technical HUD. Keep controls keyboard-operable and responsive on phones. Numerical labels include units. State that the simulated model is an educational approximation; intensity-only photodetection does not preserve output sign, so signed field comparison uses coherent field amplitude separately from Ge photocurrent.

Scientific honesty constraint: the two-phase single MZI realizes only a restricted lossless unitary family, not arbitrary neural-network weight matrices. The 3×3 diagram uses a shared-control Reck-style topology; arbitrary U(3) inverse decomposition is not claimed.
