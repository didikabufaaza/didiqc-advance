// ============================================================
// westgard-power.ts — Validated Westgard Power Function Engine
//
// Menghitung probabilitas penolakan (Probability of Rejection)
// untuk aturan Westgard tunggal dan multirule secara eksak
// berdasarkan distribusi Normal Standar N(ΔSE, 1), jumlah
// pengukuran kontrol per run (N), dan kombinasi aturan QC.
//
// Referensi Ilmiah:
//   - Westgard JO, Groth T. Power functions for statistical control rules.
//     Clin Chem. 1979;25(6):863-869.
//   - Parvin CA. Quality-control (QC) performance measures and the QC
//     planning process. Clin Chem. 1991;37(10):1720-1725.
//   - CLSI C24: Statistical Quality Control for Quantitative Measurement
//     Procedures: Principles and Definitions.
// ============================================================

export interface WestgardRuleDefinition {
  id: string;
  label: string;
  type: "Single" | "Multirule";
  color: string;
  dash?: number[];
  description: string;
}

export const WESTGARD_POWER_RULES: WestgardRuleDefinition[] = [
  {
    id: "1-3s",
    label: "1-3s",
    type: "Single",
    color: "#ef4444",
    description: "1 kontrol melebihi ±3 SD (kesalahan acak/sistematik besar)",
  },
  {
    id: "1-2.5s",
    label: "1-2.5s",
    type: "Single",
    color: "#f97316",
    dash: [4, 4],
    description: "1 kontrol melebihi ±2.5 SD",
  },
  {
    id: "1-2s",
    label: "1-2s",
    type: "Single",
    color: "#f59e0b",
    dash: [6, 4],
    description: "1 kontrol melebihi ±2 SD (umumnya aturan peringatan; Pfr tinggi jika untuk penolakan)",
  },
  {
    id: "2-2s",
    label: "2-2s",
    type: "Single",
    color: "#8b5cf6",
    dash: [3, 3],
    description: "2 kontrol berurutan melebihi +2 SD atau -2 SD pada sisi yang sama",
  },
  {
    id: "R-4s",
    label: "R-4s",
    type: "Single",
    color: "#ec4899",
    dash: [8, 3, 2, 3],
    description: "Selisih (range) antar kontrol dalam 1 run melebihi 4 SD (sensitif random error, invarian terhadap SE)",
  },
  {
    id: "4-1s",
    label: "4-1s",
    type: "Single",
    color: "#06b6d4",
    dash: [5, 3],
    description: "4 kontrol berurutan melebihi +1 SD atau -1 SD pada sisi yang sama",
  },
  {
    id: "10x",
    label: "10x",
    type: "Single",
    color: "#6366f1",
    dash: [2, 2],
    description: "10 kontrol berurutan berada pada sisi yang sama dari mean",
  },
  {
    id: "1-3s/2-2s/R-4s",
    label: "1-3s / 2-2s / R-4s",
    type: "Multirule",
    color: "#10b981",
    description: "Multirule standar untuk metode Sigma 4–6 (High Quality)",
  },
  {
    id: "1-3s/2-2s/R-4s/4-1s",
    label: "1-3s / 2-2s / R-4s / 4-1s",
    type: "Multirule",
    color: "#2563eb",
    description: "Multirule menengah untuk metode Sigma 3–4 (Marginal)",
  },
  {
    id: "1-3s/2-2s/R-4s/4-1s/10x",
    label: "1-3s / 2-2s / R-4s / 4-1s / 10x",
    type: "Multirule",
    color: "#1e293b",
    description: "Multirule Westgard lengkap untuk metode Sigma < 3",
  },
];

// ------------------------------------------------------------
// 1. Fungsi Distribusi Normal Standar N(0, 1)
// ------------------------------------------------------------

/**
 * Fungsi Kepadatan Probabilitas (PDF) Normal Standar φ(z).
 */
export function normalPDF(z: number): number {
  return Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
}

/**
 * Fungsi Distribusi Kumulatif (CDF) Normal Standar Φ(z) = P(Z ≤ z).
 * Menggunakan aproksimasi Abramowitz & Stegun (7.1.26) dengan galat maks < 1.5e-7.
 */
export function normalCDF(z: number): number {
  if (z < -10) return 0;
  if (z > 10) return 1;
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.sqrt(2);
  const t = 1 / (1 + 0.3275911 * x);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) *
      t +
      0.254829592) *
      t) *
      Math.exp(-x * x);
  return 0.5 * (1 + sign * y);
}

// ------------------------------------------------------------
// 2. Kalkulator Probabilitas Eksak per Aturan Westgard
// ------------------------------------------------------------

/**
 * Probabilitas aturan 1-ks (1 kontrol melebihi ±k SD) dalam N pengukuran per run:
 * P = 1 - [Φ(k - ΔSE) - Φ(-k - ΔSE)]^N
 */
function probOneExceedsK(k: number, deltaSE: number, nControls: number): number {
  const pPassSingle = Math.max(
    0,
    Math.min(1, normalCDF(k - deltaSE) - normalCDF(-k - deltaSE))
  );
  return 1 - Math.pow(pPassSingle, nControls);
}

/**
 * Probabilitas aturan streak m titik berurutan pada sisi yang sama melebihi ±k SD
 * (mis. 2-2s: m=2, k=2; 4-1s: m=4, k=1; 10x: m=10, k=0)
 * menggunakan rantai Markov eksak untuk panjang jendela = max(m, nControls).
 */
function probStreakSameSide(
  m: number,
  k: number,
  deltaSE: number,
  windowLen: number
): number {
  const pPlus = Math.max(0, Math.min(1, 1 - normalCDF(k - deltaSE)));
  const pMinus = Math.max(0, Math.min(1, normalCDF(-k - deltaSE)));
  const pMid = Math.max(0, 1 - pPlus - pMinus);

  if (m <= 1) {
    return 1 - Math.pow(pMid, windowLen);
  }
  if (windowLen < m) {
    return 0;
  }

  // State: 0 = netral, 1..m-1 = streak +, m..2m-2 = streak -
  // Indeks: 0 = netral; +s = 1..m-1; -s = m..2m-2
  const totalStates = 2 * m - 1;
  let state = new Array<number>(totalStates).fill(0);
  state[0] = 1;

  for (let step = 0; step < windowLen; step++) {
    const next = new Array<number>(totalStates).fill(0);
    // Dari netral (0)
    next[0] += state[0] * pMid;
    next[1] += state[0] * pPlus;
    next[m] += state[0] * pMinus;

    // Dari streak + (1 .. m-1)
    for (let s = 1; s < m; s++) {
      const prob = state[s];
      if (prob === 0) continue;
      next[0] += prob * pMid;
      next[m] += prob * pMinus;
      if (s + 1 < m) {
        next[s + 1] += prob * pPlus;
      }
      // Jika s + 1 === m, berarti ditolak (tidak masuk ke state bertahan)
    }

    // Dari streak - (m .. 2m-2)
    for (let s = 1; s < m; s++) {
      const idx = m - 1 + s;
      const prob = state[idx];
      if (prob === 0) continue;
      next[0] += prob * pMid;
      next[1] += prob * pPlus;
      if (s + 1 < m) {
        next[idx + 1] += prob * pMinus;
      }
    }
    state = next;
  }

  const pSurvive = state.reduce((a, b) => a + b, 0);
  return Math.max(0, Math.min(1, 1 - pSurvive));
}

/**
 * Probabilitas aturan R-4s (range antar kontrol dalam 1 run > 4 SD).
 * Membutuhkan N >= 2. Invarian terhadap systematic error (ΔSE).
 * Menggunakan integrasi numerik distribusi range sampel Normal:
 * P(Range ≤ 4) = ∫_{-7}^{7} N * φ(x) * [Φ(x + 4) - Φ(x)]^{N-1} dx
 */
function probR4s(nControls: number): number {
  if (nControls < 2) return 0;
  if (nControls === 2) {
    // Analitik eksak: Z1 - Z2 ~ N(0, 2) => P(|Z1 - Z2| > 4) = 2 * Φ(-4 / √2)
    return 2 * normalCDF(-4 / Math.SQRT2);
  }
  const steps = 140;
  const a = -7;
  const b = 7;
  const h = (b - a) / steps;
  let sum = 0;
  for (let i = 0; i < steps; i++) {
    const x = a + (i + 0.5) * h;
    const cdfDiff = Math.max(0, normalCDF(x + 4) - normalCDF(x));
    sum += nControls * normalPDF(x) * Math.pow(cdfDiff, nControls - 1);
  }
  const pPass = Math.max(0, Math.min(1, sum * h));
  return 1 - pPass;
}

/**
 * Probabilitas gabungan eksak (1-3s OR 2-2s) dalam N pengukuran per run
 * menggunakan rantai Markov 3-state pada interval [-3, 3].
 * Menghitung overlap eksak antara 1-3s dan 2-2s.
 */
function prob13sOr22s(deltaSE: number, nControls: number): number {
  if (nControls <= 1) {
    // Jika N=1, 2-2s dievaluasi lintas 2 run: 1 - (1 - P(1-3s))*(1 - P(2-2s across))
    const p13s = probOneExceedsK(3, deltaSE, 1);
    const p22sCross = probStreakSameSide(2, 2, deltaSE, 2);
    return 1 - (1 - p13s) * (1 - p22sCross);
  }

  const qPlus = Math.max(0, normalCDF(3 - deltaSE) - normalCDF(2 - deltaSE));
  const qMinus = Math.max(0, normalCDF(-2 - deltaSE) - normalCDF(-3 - deltaSE));
  const q0 = Math.max(0, normalCDF(2 - deltaSE) - normalCDF(-2 - deltaSE));

  // State: [netral, last_in_(2,3], last_in_[-3,-2)]
  let s0 = 1;
  let sPlus = 0;
  let sMinus = 0;

  for (let i = 0; i < nControls; i++) {
    const next0 = (s0 + sPlus + sMinus) * q0;
    const nextPlus = (s0 + sMinus) * qPlus;
    const nextMinus = (s0 + sPlus) * qMinus;
    s0 = next0;
    sPlus = nextPlus;
    sMinus = nextMinus;
  }

  const pSurvive = Math.max(0, Math.min(1, s0 + sPlus + sMinus));
  return 1 - pSurvive;
}

/**
 * Probabilitas gabungan (1-3s OR 2-2s OR R-4s) dalam N pengukuran per run.
 * Untuk N >= 2, memperhitungkan overlap antara R-4s dan 1-3s:
 * R-4s yang tidak memicu 1-3s terjadi ketika min >= -3, max <= 3, dan max - min > 4.
 */
function prob13s22sR4s(deltaSE: number, nControls: number): number {
  const p13s22s = prob13sOr22s(deltaSE, nControls);
  if (nControls < 2) return p13s22s;

  // Hitung P(R-4s AND NOT 1-3s) secara numerik untuk menghindari double-counting
  // P(NOT 1-3s) = [Φ(3 - ΔSE) - Φ(-3 - ΔSE)]^N
  // P(NOT 1-3s AND NOT R-4s) = ∫_{-3}^{3} N * φ(x - ΔSE) * [Φ(min(3, x+4) - ΔSE) - Φ(x - ΔSE)]^{N-1} dx
  const steps = 120;
  const a = -3;
  const b = 3;
  const h = (b - a) / steps;
  let pPass13sAndR4s = 0;
  for (let i = 0; i < steps; i++) {
    const x = a + (i + 0.5) * h;
    const upper = Math.min(3, x + 4);
    const cdfInterval = Math.max(
      0,
      normalCDF(upper - deltaSE) - normalCDF(x - deltaSE)
    );
    pPass13sAndR4s +=
      nControls * normalPDF(x - deltaSE) * Math.pow(cdfInterval, nControls - 1);
  }
  pPass13sAndR4s = Math.max(0, Math.min(1, pPass13sAndR4s * h));
  const pPass13sOnly = Math.pow(
    Math.max(0, normalCDF(3 - deltaSE) - normalCDF(-3 - deltaSE)),
    nControls
  );
  const pR4sOnly = Math.max(0, pPass13sOnly - pPass13sAndR4s);

  return Math.max(0, Math.min(1, 1 - (1 - p13s22s) * (1 - pR4sOnly)));
}

/**
 * Menghitung Probabilitas Penolakan (0..1) untuk aturan Westgard tertentu
 * pada pergeseran sistematik ΔSE (dalam satuan SD) dan N kontrol per run.
 */
export function calcRuleRejectionProb(
  ruleId: string,
  deltaSE: number,
  nControls: number
): number {
  const n = Math.max(1, Math.min(6, Math.round(nControls || 2)));
  const se = Math.max(0, deltaSE);

  switch (ruleId) {
    case "1-3s":
      return probOneExceedsK(3, se, n);
    case "1-2.5s":
      return probOneExceedsK(2.5, se, n);
    case "1-2s":
      return probOneExceedsK(2, se, n);
    case "2-2s":
      // Jika N=1, dievaluasi lintas 2 run berturutan; jika N>=2, dalam run (atau min 2 titik)
      return probStreakSameSide(2, 2, se, Math.max(2, n));
    case "R-4s":
      return probR4s(n);
    case "4-1s":
      // 4 titik berurutan (lintas run jika N<4)
      return probStreakSameSide(4, 1, se, Math.max(4, n));
    case "10x":
      // 10 titik berurutan pada sisi yang sama
      return probStreakSameSide(10, 0, se, Math.max(10, n));
    case "1-3s/2-2s/R-4s":
      return prob13s22sR4s(se, n);
    case "1-3s/2-2s/R-4s/4-1s": {
      const pBase = prob13s22sR4s(se, n);
      const p41s = probStreakSameSide(4, 1, se, Math.max(4, n));
      return 1 - (1 - pBase) * (1 - p41s);
    }
    case "1-3s/2-2s/R-4s/4-1s/10x": {
      const pBase = prob13s22sR4s(se, n);
      const p41s = probStreakSameSide(4, 1, se, Math.max(4, n));
      const p10x = probStreakSameSide(10, 0, se, Math.max(10, n));
      return 1 - (1 - pBase) * (1 - p41s) * (1 - p10x);
    }
    default:
      return probOneExceedsK(3, se, n);
  }
}

/**
 * Memilih kunci aturan Power Function yang sesuai dengan Sigma Metric
 * (konsisten dengan getActiveRulesBySigma pada westgard.ts).
 */
export function getRecommendedRuleKeyBySigma(
  sigma: number | null | undefined
): string {
  if (sigma === null || sigma === undefined || isNaN(sigma)) {
    return "1-3s/2-2s/R-4s/4-1s/10x";
  }
  if (sigma >= 6) return "1-3s";
  if (sigma >= 4) return "1-3s/2-2s/R-4s";
  if (sigma >= 3) return "1-3s/2-2s/R-4s/4-1s";
  return "1-3s/2-2s/R-4s/4-1s/10x";
}

/**
 * Mencari nilai Systematic Error (ΔSE dalam SD) saat Ped mencapai target (misal 90%)
 * menggunakan metode bisection pada [0, 8].
 * Mengembalikan null jika aturan tidak sensitif terhadap SE (misal R-4s).
 */
export function findSEForTargetPed(
  ruleId: string,
  targetPedFraction: number,
  nControls: number
): number | null {
  if (ruleId === "R-4s") return null; // R-4s invarian terhadap systematic error
  const p0 = calcRuleRejectionProb(ruleId, 0, nControls);
  if (p0 >= targetPedFraction) return 0;
  const pMax = calcRuleRejectionProb(ruleId, 8, nControls);
  if (pMax < targetPedFraction) return null;

  let lo = 0;
  let hi = 8;
  for (let i = 0; i < 32; i++) {
    const mid = (lo + hi) / 2;
    const pMid = calcRuleRejectionProb(ruleId, mid, nControls);
    if (pMid < targetPedFraction) lo = mid;
    else hi = mid;
  }
  return Math.round(((lo + hi) / 2) * 100) / 100;
}

// ------------------------------------------------------------
// 3. Analisis Lengkap Westgard Power Function (Kurva, Tabel & Interpretasi)
// ------------------------------------------------------------

export interface PowerFunctionInput {
  parameter: string;
  namaAlat?: string;
  cv: number;
  bias: number;
  tea: number;
  sigma: number | null;
  sec: number | null;
  nControls: number;
  nQC?: number;
  targetPed?: number; // default 90 (%)
  targetPfr?: number; // default 5 (%)
}

export interface RuleComparisonRow {
  ruleId: string;
  label: string;
  type: "Single" | "Multirule";
  description: string;
  pfr: number; // %
  ped: number; // %
  seAtTargetPed: number | null; // SD
  meetsPedTarget: boolean;
  meetsPfrTarget: boolean;
  meetsBoth: boolean;
  isActiveSigmaRule: boolean;
  isRecommended: boolean;
}

export function computePowerFunctionAnalysis(input: PowerFunctionInput) {
  const targetPed = input.targetPed !== undefined ? input.targetPed : 90;
  const targetPfr = input.targetPfr !== undefined ? input.targetPfr : 5;
  const nControls = Math.max(1, Math.min(6, Math.round(input.nControls || 2)));
  const nQC = input.nQC !== undefined ? input.nQC : null;

  // Validasi kecukupan data ilmiah
  const warnings: string[] = [];
  if (!input.tea || input.tea <= 0) {
    return {
      ok: false,
      dataSufficient: false,
      msg: "Nilai TEa tidak tersedia atau ≤ 0 sehingga kurva Power Function tidak dapat dihitung secara valid.",
    };
  }
  if (!input.cv || input.cv <= 0) {
    return {
      ok: false,
      dataSufficient: false,
      msg: "Nilai CV aktual tidak tersedia atau 0 (data QC belum bervariasi/kurang) sehingga tidak dapat menghasilkan kurva Power Function yang valid.",
    };
  }
  if (input.sigma === null || isNaN(input.sigma)) {
    return {
      ok: false,
      dataSufficient: false,
      msg: "Nilai Sigma Metric belum dapat dihitung karena data belum mencukupi.",
    };
  }
  if (nQC !== null && nQC < 2) {
    return {
      ok: false,
      dataSufficient: false,
      msg: `Jumlah pengukuran QC (n = ${nQC}) terlalu sedikit (minimal 2 pengukuran) untuk mengestimasi CV, Bias, dan kurva Power Function secara valid.`,
    };
  }
  if (nQC !== null && nQC < 10) {
    warnings.push(
      `Jumlah data QC saat ini n = ${nQC} (< 10). Estimasi CV dan Bias masih bersifat awal dan dapat berubah seiring bertambahnya data QC.`
    );
  }

  const secRaw =
    input.sec !== null && input.sec !== undefined
      ? input.sec
      : (input.tea - Math.abs(input.bias)) / input.cv - 1.65;
  const secVal = Math.round(secRaw * 100) / 100;
  const evalSE = Math.max(0, secRaw); // Evaluasi Ped pada ΔSEcrit (jika ≤ 0, dievaluasi pada 0)

  if (secRaw <= 0) {
    warnings.push(
      `Nilai Critical Systematic Error (ΔSEcrit = ${secVal} SD ≤ 0). Artinya kombinasi Bias dan Impresisi (CV) saat ini sudah melampaui batas TEa pada kondisi dasar.`
    );
  }

  const maxSE = Math.max(5, Math.min(8, Math.ceil(evalSE + 1)));
  const seGrid: number[] = [];
  for (let x = 0; x <= maxSE + 0.0001; x += 0.1) {
    seGrid.push(Math.round(x * 10) / 10);
  }

  const activeRuleKey = getRecommendedRuleKeyBySigma(input.sigma);

  // Hitung kurva dan metrik setiap aturan
  const curves: Record<
    string,
    {
      ruleId: string;
      label: string;
      type: "Single" | "Multirule";
      color: string;
      dash?: number[];
      points: { x: number; y: number }[];
    }
  > = {};

  const comparisonTable: RuleComparisonRow[] = [];

  for (const rule of WESTGARD_POWER_RULES) {
    const points = seGrid.map((x) => ({
      x,
      y: Math.round(calcRuleRejectionProb(rule.id, x, nControls) * 10000) / 100, // dalam %
    }));

    curves[rule.id] = {
      ruleId: rule.id,
      label: rule.label,
      type: rule.type,
      color: rule.color,
      dash: rule.dash,
      points,
    };

    const pfr =
      Math.round(calcRuleRejectionProb(rule.id, 0, nControls) * 10000) / 100;
    const ped =
      Math.round(calcRuleRejectionProb(rule.id, evalSE, nControls) * 10000) /
      100;
    const seAtTargetPed = findSEForTargetPed(
      rule.id,
      targetPed / 100,
      nControls
    );

    const meetsPedTarget = ped >= targetPed;
    const meetsPfrTarget = pfr <= targetPfr;
    const meetsBoth = meetsPedTarget && meetsPfrTarget;

    comparisonTable.push({
      ruleId: rule.id,
      label: rule.label,
      type: rule.type,
      description: rule.description,
      pfr,
      ped,
      seAtTargetPed,
      meetsPedTarget,
      meetsPfrTarget,
      meetsBoth,
      isActiveSigmaRule: rule.id === activeRuleKey,
      isRecommended: false,
    });
  }

  // Tentukan aturan rekomendasi terbaik yang memenuhi target Ped & Pfr
  // Prioritaskan aturan paling sederhana (Single -> Multirule standar -> Multirule lengkap)
  const priorityOrder = [
    "1-3s",
    "1-3s/2-2s/R-4s",
    "1-3s/2-2s/R-4s/4-1s",
    "1-3s/2-2s/R-4s/4-1s/10x",
    "1-2.5s",
  ];
  let bestRecommended: RuleComparisonRow | null = null;
  for (const pid of priorityOrder) {
    const found = comparisonTable.find((r) => r.ruleId === pid && r.meetsBoth);
    if (found) {
      bestRecommended = found;
      break;
    }
  }
  if (!bestRecommended) {
    // Jika belum ada yang memenuhi target Ped & Pfr sekaligus, pilih multirule terbaik yang Pfr <= targetPfr
    const validPfr = comparisonTable
      .filter((r) => r.meetsPfrTarget && r.ruleId !== "R-4s")
      .sort((a, b) => b.ped - a.ped);
    if (validPfr.length > 0) {
      bestRecommended = validPfr[0];
    }
  }
  if (bestRecommended) {
    bestRecommended.isRecommended = true;
  }

  // Bangun Interpretasi Ilmiah Otomatis (Bahasa Indonesia)
  const activeRow =
    comparisonTable.find((r) => r.isActiveSigmaRule) || comparisonTable[0];
  const rule13s = comparisonTable.find((r) => r.ruleId === "1-3s")!;
  const rule12s = comparisonTable.find((r) => r.ruleId === "1-2s")!;
  const ruleFull = comparisonTable.find(
    (r) => r.ruleId === "1-3s/2-2s/R-4s/4-1s/10x"
  )!;

  const passingRules = comparisonTable.filter((r) => r.meetsBoth);
  const recStrategy = bestRecommended
    ? `Aturan ${bestRecommended.label} (dengan N = ${nControls} kontrol/run)`
    : `Multirule lengkap (1-3s/2-2s/R-4s/4-1s/10x) disertai perbaikan presisi/akurasi metode`;

  const interpretation = {
    pedCapability:
      `Pada nilai Critical Systematic Error (ΔSEcrit = ${secVal} SD), aturan aktif (${activeRow.label}) menghasilkan probabilitas deteksi kesalahan (Ped) sebesar ${activeRow.ped.toFixed(1)}% ` +
      `(target desain QC: ≥ ${targetPed}%). ` +
      (activeRow.meetsPedTarget
        ? `Nilai ini memenuhi target deteksi kesalahan sehingga pergeseran sistematik kritis berpeluang besar terdeteksi sejak run awal.`
        : `Nilai ini BELUM mencapai target deteksi ≥ ${targetPed}%, sehingga terdapat risiko error sistematik yang terlewat sebelum melampaui batas TEa (${input.tea}%).`),
    pfrRisk:
      `Pada kondisi tanpa error sistematik (ΔSE = 0 SD), risiko penolakan palsu (Pfr) aturan ${activeRow.label} adalah ${activeRow.pfr.toFixed(2)}% ` +
      `(target: ≤ ${targetPfr}%). Sebagai perbandingan, penggunaan aturan tunggal 1-2s untuk penolakan pada N = ${nControls} menghasilkan Pfr sebesar ${rule12s.pfr.toFixed(2)}% ` +
      `(${rule12s.pfr > targetPfr ? "melebihi batas 5%, berisiko menyebabkan pengulangan QC yang tidak perlu" : "masih dalam batas target"}), sehingga 1-2s sebaiknya hanya digunakan sebagai aturan peringatan (warning).`,
    seAt90:
      `Kurva Power Function menunjukkan bahwa aturan 1-3s mencapai Ped = ${targetPed}% pada pergeseran sistematik sebesar ${rule13s.seAtTargetPed !== null ? rule13s.seAtTargetPed + " SD" : "> 8 SD"}, ` +
      `sedangkan multirule lengkap (1-3s/2-2s/R-4s/4-1s/10x) lebih sensitif karena mencapai Ped = ${targetPed}% pada pergeseran yang lebih kecil yaitu ${ruleFull.seAtTargetPed !== null ? ruleFull.seAtTargetPed + " SD" : "> 8 SD"}.`,
    ruleComparison:
      `Perbandingan antaraturan pada N = ${nControls} kontrol/run: Aturan tunggal 1-3s memberikan Pfr sangat rendah (${rule13s.pfr.toFixed(2)}%) dengan Ped = ${rule13s.ped.toFixed(1)}%; ` +
      `penambahan aturan 2-2s, R-4s, 4-1s, dan 10x meningkatkan Ped hingga ${ruleFull.ped.toFixed(1)}% dengan tetap menjaga Pfr di ${ruleFull.pfr.toFixed(2)}%. ` +
      `Sementara aturan R-4s memiliki kurva datar (${comparisonTable.find((r) => r.ruleId === "R-4s")!.pfr.toFixed(2)}%) karena khusus mendeteksi kesalahan acak (random error) dan tidak dipengaruhi pergeseran sistematik (ΔSE).`,
    acceptanceEvaluation:
      passingRules.length > 0
        ? `Berdasarkan kriteria penerimaan Ped ≥ ${targetPed}% dan Pfr ≤ ${targetPfr}%, terdapat ${passingRules.length} skema aturan yang memenuhi syarat: ${passingRules.map((r) => r.label).join(", ")}. ` +
          `Catatan: Penilaian kelayakan QC didasarkan pada kecukupan Ped dan Pfr aktual terhadap ΔSEcrit, bukan semata-mata pada angka Sigma Metric (${input.sigma.toFixed(2)}).`
        : `Berdasarkan kriteria penerimaan Ped ≥ ${targetPed}% dan Pfr ≤ ${targetPfr}%, BELUM ADA aturan QC pada desain N = ${nControls} kontrol/run yang mampu mencapai target deteksi secara memadai. ` +
          `Meskipun Sigma Metric tercatat ${input.sigma.toFixed(2)}, hasil perhitungan menunjukkan kemampuan deteksi error masih di bawah target desain QC.`,
    recommendation:
      bestRecommended && bestRecommended.meetsBoth
        ? `Rekomendasi Strategi QC: Gunakan ${recStrategy}. Aturan ini memberikan keseimbangan optimal dengan Ped = ${bestRecommended.ped.toFixed(1)}% (≥ ${targetPed}%) dan Pfr = ${bestRecommended.pfr.toFixed(2)}% (≤ ${targetPfr}%).`
        : `Rekomendasi Strategi QC: Pertimbangkan peningkatan jumlah kontrol per run (N = 3 atau N = 4), penerapan ${recStrategy}, peningkatan frekuensi QC, serta investigasi sumber impresisi (CV = ${input.cv}%) dan bias (${input.bias}%).`,
  };

  return {
    ok: true,
    dataSufficient: true,
    warnings,
    meta: {
      parameter: input.parameter,
      namaAlat: input.namaAlat || "-",
      cv: input.cv,
      bias: input.bias,
      tea: input.tea,
      sigma: Math.round(input.sigma * 100) / 100,
      sec: secVal,
      evalSE: Math.round(evalSE * 100) / 100,
      nControls,
      nQC,
      targetPed,
      targetPfr,
      activeRuleKey,
      recommendedRuleKey: bestRecommended ? bestRecommended.ruleId : activeRuleKey,
    },
    seGrid,
    curves,
    comparisonTable,
    interpretation,
  };
}
