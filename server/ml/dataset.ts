import type {
  DatasetEDA,
  FeatureSpec,
  MLFeatureInput,
  RawDatasetRow,
  RiskLabel,
} from './types.ts';

export const RISK_LABELS: RiskLabel[] = ['Low', 'Moderate', 'High'];

export const SEVERE_EMERGENCY_SYMPTOMS = [
  'Loss of consciousness',
  'Breathing difficulty',
  'Confusion',
  'Tremors',
  'Excessive salivation',
] as const;

export const CHOLINERGIC_SYMPTOMS = [
  'Excessive salivation',
  'Excessive sweating',
  'Blurred vision',
  'Vomiting',
  'Muscle weakness',
  'Breathing difficulty',
  'Tremors',
  'Abdominal pain',
];

export const FEATURE_SPECS: FeatureSpec[] = [
  { key: 'age', label: 'Worker Age', unit: 'yrs' },
  { key: 'experience_years', label: 'Agricultural Experience', unit: 'yrs' },
  { key: 'cat_organophosphate', label: 'Organophosphate Exposure' },
  { key: 'cat_carbamate', label: 'Carbamate Exposure' },
  { key: 'cat_pyrethroid', label: 'Pyrethroid / Herbicide Class' },
  { key: 'exposure_duration_hours', label: 'Exposure Duration', unit: 'hrs' },
  { key: 'exposure_frequency_score', label: 'Exposure Frequency' },
  { key: 'hours_since_exposure', label: 'Time Since Exposure', unit: 'hrs' },
  { key: 'route_inhalation', label: 'Inhalation Route' },
  { key: 'route_ingestion', label: 'Ingestion Route' },
  { key: 'route_skin_eye', label: 'Skin / Eye Contact' },
  { key: 'ppe_protection_score', label: 'PPE Protection Score', unit: '0-4' },
  { key: 'enclosed_or_spill', label: 'Enclosed Space / Accidental Spill' },
  { key: 'symptom_count', label: 'Total Reported Symptoms' },
  { key: 'cholinergic_symptom_count', label: 'Cholinergic Symptom Count' },
  { key: 'respiratory_neuro_flag', label: 'Respiratory / Neurological Red Flag' },
  { key: 'symptom_severity_level', label: 'Symptom Severity Grade', unit: '1-3' },
];

// Deterministic PRNG (Mulberry32) so research evaluation is 100% reproducible
function createRng(seed: number) {
  let a = seed >>> 0;
  return function next(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rng: () => number, mean = 0, std = 1): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return mean + z * std;
}

const CATEGORIES = [
  'Organophosphates',
  'Carbamates',
  'Pyrethroids',
  'Herbicides',
  'Fungicides',
  'Other / Unknown',
];

const FREQUENCIES = ['First time', 'Occasional', 'Weekly', 'Daily'];

export function frequencyToScore(freq: string): number {
  const normalized = (freq || '').toLowerCase();
  if (normalized.includes('daily')) return 4;
  if (normalized.includes('weekly')) return 3;
  if (normalized.includes('occasional')) return 2;
  return 1;
}

export function severityToScore(sev: string): number {
  const normalized = (sev || '').toLowerCase();
  if (normalized.includes('severe')) return 3;
  if (normalized.includes('moderate')) return 2;
  return 1;
}

/**
 * Generates a clearly labeled Synthetic Demonstration Dataset (660 records)
 * with realistic class imbalance (52% Low, 30% Moderate, 18% High), realistic
 * missing values (~2%) and 8 intentional duplicate records to exercise the
 * preprocessing pipeline authentically.
 * NOTE: Strictly for academic ML demonstration — NOT clinically validated.
 */
export function generateSyntheticDemoDataset(count = 660, seed = 202604): RawDatasetRow[] {
  const rng = createRng(seed);
  const rows: RawDatasetRow[] = [];

  for (let i = 0; i < count; i++) {
    const r = rng();
    // Create slightly imbalanced cohort reflecting field surveillance
    const latentTier: RiskLabel = r < 0.50 ? 'Low' : r < 0.80 ? 'Moderate' : 'High';

    let category: string;
    let duration: number;
    let frequency: string;
    let hoursSince: number;
    let routeSkin: number;
    let routeInhalation: number;
    let routeIngestion: number;
    let routeEye: number;
    let ppeGloves: number;
    let ppeMask: number;
    let ppeClothing: number;
    let ppeGoggles: number;
    let enclosed: number;
    let spill: number;
    let symptomCount: number;
    let cholinergicCount: number;
    let respNeuro: number;
    let severityLevel: number;

    const age = Math.round(Math.max(18, Math.min(72, gaussian(rng, 41, 11))));
    const expYears = Math.round(Math.max(0, Math.min(age - 16, gaussian(rng, 12, 7))));

    if (latentTier === 'Low') {
      const catRoll = rng();
      category =
        catRoll < 0.30
          ? 'Herbicides'
          : catRoll < 0.55
            ? 'Fungicides'
            : catRoll < 0.80
              ? 'Pyrethroids'
              : catRoll < 0.92
                ? 'Other / Unknown'
                : 'Carbamates';
      duration = Number(Math.max(0.5, Math.min(6, gaussian(rng, 2.2, 1.3))).toFixed(1));
      frequency = rng() < 0.55 ? 'Occasional' : rng() < 0.85 ? 'First time' : 'Weekly';
      hoursSince = Number(Math.max(1, Math.min(72, gaussian(rng, 18, 12))).toFixed(1));
      routeSkin = rng() < 0.45 ? 1 : 0;
      routeInhalation = rng() < 0.25 ? 1 : 0;
      routeIngestion = rng() < 0.02 ? 1 : 0;
      routeEye = rng() < 0.12 ? 1 : 0;
      ppeGloves = rng() < 0.78 ? 1 : 0;
      ppeMask = rng() < 0.72 ? 1 : 0;
      ppeClothing = rng() < 0.65 ? 1 : 0;
      ppeGoggles = rng() < 0.52 ? 1 : 0;
      enclosed = rng() < 0.10 ? 1 : 0;
      spill = rng() < 0.08 ? 1 : 0;
      symptomCount = Math.max(0, Math.min(4, Math.round(gaussian(rng, 1.3, 1.0))));
      cholinergicCount = Math.min(symptomCount, rng() < 0.80 ? 0 : 1);
      respNeuro = rng() < 0.04 ? 1 : 0;
      severityLevel = rng() < 0.86 ? 1 : 2;
    } else if (latentTier === 'Moderate') {
      const catRoll = rng();
      category =
        catRoll < 0.34
          ? 'Carbamates'
          : catRoll < 0.62
            ? 'Organophosphates'
            : catRoll < 0.82
              ? 'Pyrethroids'
              : catRoll < 0.94
                ? 'Herbicides'
                : 'Fungicides';
      duration = Number(Math.max(1.5, Math.min(12, gaussian(rng, 5.2, 2.1))).toFixed(1));
      frequency = rng() < 0.50 ? 'Weekly' : rng() < 0.80 ? 'Occasional' : 'Daily';
      hoursSince = Number(Math.max(0.5, Math.min(36, gaussian(rng, 9, 6))).toFixed(1));
      routeSkin = rng() < 0.70 ? 1 : 0;
      routeInhalation = rng() < 0.65 ? 1 : 0;
      routeIngestion = rng() < 0.08 ? 1 : 0;
      routeEye = rng() < 0.30 ? 1 : 0;
      ppeGloves = rng() < 0.42 ? 1 : 0;
      ppeMask = rng() < 0.32 ? 1 : 0;
      ppeClothing = rng() < 0.35 ? 1 : 0;
      ppeGoggles = rng() < 0.20 ? 1 : 0;
      enclosed = rng() < 0.32 ? 1 : 0;
      spill = rng() < 0.28 ? 1 : 0;
      symptomCount = Math.max(2, Math.min(8, Math.round(gaussian(rng, 4.3, 1.4))));
      cholinergicCount = Math.max(0, Math.min(symptomCount, Math.round(gaussian(rng, 1.7, 0.9))));
      respNeuro = rng() < 0.22 ? 1 : 0;
      severityLevel = rng() < 0.20 ? 1 : rng() < 0.88 ? 2 : 3;
    } else {
      const catRoll = rng();
      category =
        catRoll < 0.58
          ? 'Organophosphates'
          : catRoll < 0.86
            ? 'Carbamates'
            : catRoll < 0.95
              ? 'Herbicides'
              : 'Other / Unknown';
      duration = Number(Math.max(3, Math.min(18, gaussian(rng, 8.6, 2.8))).toFixed(1));
      frequency = rng() < 0.55 ? 'Daily' : rng() < 0.88 ? 'Weekly' : 'Occasional';
      hoursSince = Number(Math.max(0.2, Math.min(20, gaussian(rng, 4.2, 3.2))).toFixed(1));
      routeSkin = rng() < 0.82 ? 1 : 0;
      routeInhalation = rng() < 0.84 ? 1 : 0;
      routeIngestion = rng() < 0.34 ? 1 : 0;
      routeEye = rng() < 0.40 ? 1 : 0;
      ppeGloves = rng() < 0.14 ? 1 : 0;
      ppeMask = rng() < 0.10 ? 1 : 0;
      ppeClothing = rng() < 0.12 ? 1 : 0;
      ppeGoggles = rng() < 0.08 ? 1 : 0;
      enclosed = rng() < 0.58 ? 1 : 0;
      spill = rng() < 0.62 ? 1 : 0;
      symptomCount = Math.max(4, Math.min(14, Math.round(gaussian(rng, 7.6, 2.0))));
      cholinergicCount = Math.max(2, Math.min(symptomCount, Math.round(gaussian(rng, 4.2, 1.3))));
      respNeuro = rng() < 0.78 ? 1 : 0;
      severityLevel = rng() < 0.15 ? 2 : 3;
    }

    // Add slight realistic label noise (~5%) near boundaries so models don't trivially hit 100%
    let finalLabel: RiskLabel = latentTier;
    const noiseRoll = rng();
    if (noiseRoll < 0.035 && latentTier === 'Moderate') {
      finalLabel = rng() < 0.5 ? 'Low' : 'High';
    } else if (noiseRoll < 0.02 && latentTier === 'Low') {
      finalLabel = 'Moderate';
    } else if (noiseRoll < 0.025 && latentTier === 'High') {
      finalLabel = 'Moderate';
    }

    rows.push({
      age: rng() < 0.015 ? null : age,
      experience_years: rng() < 0.02 ? null : expYears,
      pesticide_category: category,
      exposure_duration_hours: rng() < 0.015 ? null : duration,
      exposure_frequency: frequency,
      hours_since_exposure: rng() < 0.015 ? null : hoursSince,
      route_skin: routeSkin,
      route_inhalation: routeInhalation,
      route_ingestion: routeIngestion,
      route_eye: routeEye,
      ppe_gloves: ppeGloves,
      ppe_mask: ppeMask,
      ppe_clothing: ppeClothing,
      ppe_goggles: ppeGoggles,
      enclosed_environment: enclosed,
      accidental_spill: spill,
      symptom_count: symptomCount,
      cholinergic_symptom_count: cholinergicCount,
      respiratory_neuro_flag: respNeuro,
      symptom_severity_level: severityLevel,
      risk_label: finalLabel,
    });
  }

  // Inject 8 realistic duplicate entries so deduplication metrics are authentic
  for (let d = 0; d < 8; d++) {
    rows.push({ ...rows[d * 10] });
  }

  return rows;
}

export function encodeInputToVector(input: MLFeatureInput): number[] {
  const cat = input.pesticideCategory;
  const catOp = cat === 'Organophosphates' ? 1 : 0;
  const catCarb = cat === 'Carbamates' ? 1 : 0;
  const catPyrHerb = cat === 'Pyrethroids' || cat === 'Herbicides' ? 1 : 0;

  const routesLower = input.routes.map((r) => r.toLowerCase());
  const routeInhalation = routesLower.some((r) => r.includes('inhal')) ? 1 : 0;
  const routeIngestion = routesLower.some((r) => r.includes('ingest')) ? 1 : 0;
  const routeSkinEye = routesLower.some((r) => r.includes('skin') || r.includes('eye')) ? 1 : 0;

  const ppeScore = Math.min(4, input.ppeUsed.length);
  const enclosedOrSpill = input.enclosedEnvironment || input.accidentalSpill ? 1 : 0;

  const symptomCount = input.symptoms.length;
  const cholinergicCount = input.symptoms.filter((s) =>
    CHOLINERGIC_SYMPTOMS.some((cs) => cs.toLowerCase() === s.toLowerCase())
  ).length;
  const respNeuroFlag = input.symptoms.some((s) =>
    SEVERE_EMERGENCY_SYMPTOMS.some((es) => es.toLowerCase() === s.toLowerCase())
  )
    ? 1
    : 0;

  return [
    Math.max(1, Math.min(110, input.age)),
    Math.max(0, Math.min(80, input.experienceYears)),
    catOp,
    catCarb,
    catPyrHerb,
    Math.max(0, Math.min(168, input.exposureDurationHours)),
    frequencyToScore(input.exposureFrequency),
    Math.max(0, Math.min(336, input.hoursSinceExposure)),
    routeInhalation,
    routeIngestion,
    routeSkinEye,
    ppeScore,
    enclosedOrSpill,
    symptomCount,
    cholinergicCount,
    respNeuroFlag,
    severityToScore(input.symptomSeverity),
  ];
}

export function encodeRowToVector(
  row: RawDatasetRow,
  medians: { age: number; exp: number; duration: number; hoursSince: number }
): number[] {
  const cat = row.pesticide_category || 'Other / Unknown';
  const catOp = cat.toLowerCase().includes('organo') ? 1 : 0;
  const catCarb = cat.toLowerCase().includes('carbam') ? 1 : 0;
  const catPyrHerb =
    cat.toLowerCase().includes('pyreth') || cat.toLowerCase().includes('herbic') ? 1 : 0;

  const ppeScore =
    (row.ppe_gloves ? 1 : 0) +
    (row.ppe_mask ? 1 : 0) +
    (row.ppe_clothing ? 1 : 0) +
    (row.ppe_goggles ? 1 : 0);

  return [
    row.age ?? medians.age,
    row.experience_years ?? medians.exp,
    catOp,
    catCarb,
    catPyrHerb,
    row.exposure_duration_hours ?? medians.duration,
    frequencyToScore(row.exposure_frequency),
    row.hours_since_exposure ?? medians.hoursSince,
    row.route_inhalation ? 1 : 0,
    row.route_ingestion ? 1 : 0,
    row.route_skin || row.route_eye ? 1 : 0,
    ppeScore,
    row.enclosed_environment || row.accidental_spill ? 1 : 0,
    row.symptom_count,
    row.cholinergic_symptom_count,
    row.respiratory_neuro_flag ? 1 : 0,
    Math.max(1, Math.min(3, row.symptom_severity_level || 1)),
  ];
}

export function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export function deduplicateRows(rows: RawDatasetRow[]): {
  cleaned: RawDatasetRow[];
  duplicatesRemoved: number;
} {
  const seen = new Set<string>();
  const cleaned: RawDatasetRow[] = [];
  let duplicatesRemoved = 0;

  for (const r of rows) {
    const sig = JSON.stringify(r);
    if (seen.has(sig)) {
      duplicatesRemoved++;
    } else {
      seen.add(sig);
      cleaned.push(r);
    }
  }
  return { cleaned, duplicatesRemoved };
}

export function computeDatasetEDA(
  rows: RawDatasetRow[],
  meta: { datasetId: string; name: string; version: string; isSynthetic: boolean }
): DatasetEDA {
  const columns = Object.keys(rows[0] ?? {}) as (keyof RawDatasetRow)[];
  const missingValueCounts = columns.map((col) => {
    const missingCount = rows.filter(
      (r) => r[col] === null || r[col] === undefined || r[col] === ''
    ).length;
    return {
      column: String(col),
      missingCount,
      missingPercent: rows.length > 0 ? Number(((missingCount / rows.length) * 100).toFixed(2)) : 0,
    };
  });

  const { cleaned, duplicatesRemoved } = deduplicateRows(rows);
  const medians = {
    age: computeMedian(cleaned.map((r) => r.age).filter((v): v is number => v !== null)),
    exp: computeMedian(cleaned.map((r) => r.experience_years).filter((v): v is number => v !== null)),
    duration: computeMedian(
      cleaned.map((r) => r.exposure_duration_hours).filter((v): v is number => v !== null)
    ),
    hoursSince: computeMedian(
      cleaned.map((r) => r.hours_since_exposure).filter((v): v is number => v !== null)
    ),
  };

  const classDistribution = RISK_LABELS.map((label) => {
    const count = cleaned.filter((r) => r.risk_label === label).length;
    return {
      label,
      count,
      percentage: cleaned.length > 0 ? Number(((count / cleaned.length) * 100).toFixed(1)) : 0,
    };
  });

  const vectors = cleaned.map((r) => encodeRowToVector(r, medians));
  const labelNums = cleaned.map((r) => (r.risk_label === 'Low' ? 0 : r.risk_label === 'Moderate' ? 1 : 2));

  const summaryCols = [
    { idx: 0, column: 'age', label: 'Worker Age (yrs)' },
    { idx: 1, column: 'experience_years', label: 'Experience (yrs)' },
    { idx: 5, column: 'exposure_duration_hours', label: 'Exposure Duration (hrs)' },
    { idx: 7, column: 'hours_since_exposure', label: 'Time Since Exposure (hrs)' },
    { idx: 11, column: 'ppe_protection_score', label: 'PPE Score (0–4)' },
    { idx: 13, column: 'symptom_count', label: 'Symptom Count' },
    { idx: 14, column: 'cholinergic_symptom_count', label: 'Cholinergic Symptoms' },
    { idx: 16, column: 'symptom_severity_level', label: 'Severity Grade (1–3)' },
  ];

  const numericSummary = summaryCols.map(({ idx, column, label }) => {
    const vals = vectors.map((v) => v[idx]);
    const mean = vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length);
    const variance = vals.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, vals.length);
    return {
      column,
      label,
      min: Number(Math.min(...vals).toFixed(2)),
      max: Number(Math.max(...vals).toFixed(2)),
      mean: Number(mean.toFixed(2)),
      std: Number(Math.sqrt(variance).toFixed(2)),
      median: Number(computeMedian(vals).toFixed(2)),
    };
  });

  // Correlation matrix across 8 key numeric features + risk target
  const corrIndices = [0, 5, 11, 13, 14, 15, 16];
  const corrLabels = [
    'Age',
    'Duration',
    'PPE Score',
    'Symptoms',
    'Cholinergic',
    'Resp/Neuro',
    'Severity',
    'Risk Tier',
  ];
  const corrKeys = [
    'age',
    'exposure_duration_hours',
    'ppe_protection_score',
    'symptom_count',
    'cholinergic_symptom_count',
    'respiratory_neuro_flag',
    'symptom_severity_level',
    'risk_tier',
  ];
  const series = corrIndices.map((idx) => vectors.map((v) => v[idx]));
  series.push(labelNums);

  const pearson = (a: number[], b: number[]): number => {
    const n = a.length;
    if (n === 0) return 0;
    const ma = a.reduce((s, x) => s + x, 0) / n;
    const mb = b.reduce((s, x) => s + x, 0) / n;
    let num = 0;
    let da = 0;
    let db = 0;
    for (let i = 0; i < n; i++) {
      const xa = a[i] - ma;
      const xb = b[i] - mb;
      num += xa * xb;
      da += xa * xa;
      db += xb * xb;
    }
    const denom = Math.sqrt(da * db);
    return denom < 1e-9 ? 0 : Number((num / denom).toFixed(2));
  };

  const matrix = series.map((s1) => series.map((s2) => pearson(s1, s2)));

  // Feature distributions by risk class for charts
  const buildBins = (
    idx: number,
    edges: { range: string; min: number; max: number }[]
  ) =>
    edges.map((e) => {
      let Low = 0;
      let Moderate = 0;
      let High = 0;
      cleaned.forEach((row, i) => {
        const val = vectors[i][idx];
        if (val >= e.min && val <= e.max) {
          if (row.risk_label === 'Low') Low++;
          else if (row.risk_label === 'Moderate') Moderate++;
          else High++;
        }
      });
      return { range: e.range, Low, Moderate, High };
    });

  const featureDistributions = [
    {
      feature: 'exposure_duration_hours',
      label: 'Exposure Duration (Hours)',
      bins: buildBins(5, [
        { range: '0–2h', min: 0, max: 2 },
        { range: '2–5h', min: 2.01, max: 5 },
        { range: '5–8h', min: 5.01, max: 8 },
        { range: '8–12h', min: 8.01, max: 12 },
        { range: '12h+', min: 12.01, max: 999 },
      ]),
    },
    {
      feature: 'ppe_protection_score',
      label: 'PPE Equipment Count',
      bins: buildBins(11, [
        { range: '0 items', min: 0, max: 0 },
        { range: '1 item', min: 1, max: 1 },
        { range: '2 items', min: 2, max: 2 },
        { range: '3 items', min: 3, max: 3 },
        { range: '4 items', min: 4, max: 4 },
      ]),
    },
    {
      feature: 'symptom_count',
      label: 'Reported Symptoms Count',
      bins: buildBins(13, [
        { range: '0–1', min: 0, max: 1 },
        { range: '2–3', min: 2, max: 3 },
        { range: '4–5', min: 4, max: 5 },
        { range: '6–8', min: 6, max: 8 },
        { range: '9+', min: 9, max: 99 },
      ]),
    },
  ];

  const previewRows = rows.slice(0, 15).map((r) => ({ ...r }));

  return {
    datasetId: meta.datasetId,
    name: meta.name,
    version: meta.version,
    isSynthetic: meta.isSynthetic,
    uploadedAt: new Date().toISOString(),
    totalRows: rows.length,
    cleanedRows: cleaned.length,
    duplicateRowsRemoved: duplicatesRemoved,
    featureCount: FEATURE_SPECS.length,
    missingValueCounts,
    classDistribution,
    numericSummary,
    correlationMatrix: {
      features: corrKeys,
      labels: corrLabels,
      matrix,
    },
    featureDistributions,
    previewRows,
  };
}

export function parseCsvToDataset(
  csvText: string,
  columnMapping?: Record<string, string>
): { rows: RawDatasetRow[]; errors: string[]; headers: string[] } {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 25) {
    return {
      rows: [],
      errors: ['CSV must contain a header row and at least 24 data rows for stratified splitting.'],
      headers: [],
    };
  }

  const headers = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
  const mapCol = (target: string): number => {
    const mappedName = columnMapping?.[target] || target;
    const idx = headers.findIndex((h) => h.toLowerCase() === mappedName.toLowerCase());
    return idx;
  };

  const rows: RawDatasetRow[] = [];
  const errors: string[] = [];

  for (let i = 1; i < lines.length && rows.length < 5000; i++) {
    const parts = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    const getStr = (k: string, fallback = '') => {
      const idx = mapCol(k);
      return idx >= 0 && idx < parts.length ? parts[idx] : fallback;
    };
    const getNum = (k: string): number | null => {
      const val = getStr(k);
      if (val === '' || val.toLowerCase() === 'null' || val.toLowerCase() === 'nan') return null;
      const n = Number(val);
      return Number.isFinite(n) ? n : null;
    };

    const rawLabel = getStr('risk_label', 'Low').toLowerCase();
    let riskLabel: RiskLabel = 'Low';
    if (rawLabel.includes('high') || rawLabel === '2') riskLabel = 'High';
    else if (rawLabel.includes('mod') || rawLabel === '1') riskLabel = 'Moderate';
    else if (rawLabel.includes('low') || rawLabel === '0') riskLabel = 'Low';
    else {
      errors.push(`Row ${i + 1}: unrecognized risk_label "${rawLabel}"`);
      continue;
    }

    rows.push({
      age: getNum('age'),
      experience_years: getNum('experience_years'),
      pesticide_category: getStr('pesticide_category', 'Other / Unknown') || 'Other / Unknown',
      exposure_duration_hours: getNum('exposure_duration_hours'),
      exposure_frequency: getStr('exposure_frequency', 'Occasional') || 'Occasional',
      hours_since_exposure: getNum('hours_since_exposure'),
      route_skin: Number(getNum('route_skin') ?? 0) > 0 ? 1 : 0,
      route_inhalation: Number(getNum('route_inhalation') ?? 0) > 0 ? 1 : 0,
      route_ingestion: Number(getNum('route_ingestion') ?? 0) > 0 ? 1 : 0,
      route_eye: Number(getNum('route_eye') ?? 0) > 0 ? 1 : 0,
      ppe_gloves: Number(getNum('ppe_gloves') ?? 0) > 0 ? 1 : 0,
      ppe_mask: Number(getNum('ppe_mask') ?? 0) > 0 ? 1 : 0,
      ppe_clothing: Number(getNum('ppe_clothing') ?? 0) > 0 ? 1 : 0,
      ppe_goggles: Number(getNum('ppe_goggles') ?? 0) > 0 ? 1 : 0,
      enclosed_environment: Number(getNum('enclosed_environment') ?? 0) > 0 ? 1 : 0,
      accidental_spill: Number(getNum('accidental_spill') ?? 0) > 0 ? 1 : 0,
      symptom_count: Math.max(0, Math.round(getNum('symptom_count') ?? 0)),
      cholinergic_symptom_count: Math.max(0, Math.round(getNum('cholinergic_symptom_count') ?? 0)),
      respiratory_neuro_flag: Number(getNum('respiratory_neuro_flag') ?? 0) > 0 ? 1 : 0,
      symptom_severity_level: Math.max(1, Math.min(3, Math.round(getNum('symptom_severity_level') ?? 1))),
      risk_label: riskLabel,
    });
  }

  return { rows, errors: errors.slice(0, 10), headers };
}

export function exportDatasetToCsv(rows: RawDatasetRow[]): string {
  if (rows.length === 0) return '';
  const headers = Object.keys(rows[0]) as (keyof RawDatasetRow)[];
  const headerLine = headers.join(',');
  const body = rows
    .map((r) =>
      headers
        .map((h) => {
          const v = r[h];
          if (v === null || v === undefined) return '';
          const s = String(v);
          return s.includes(',') ? `"${s}"` : s;
        })
        .join(',')
    )
    .join('\n');
  return `${headerLine}\n${body}`;
}

export { CATEGORIES, FREQUENCIES };
