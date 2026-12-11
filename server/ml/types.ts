export type RiskLabel = 'Low' | 'Moderate' | 'High';

export type AlgorithmId =
  | 'random_forest'
  | 'gradient_boosting'
  | 'logistic_regression'
  | 'decision_tree'
  | 'svm'
  | 'knn';

export type PesticideCategory =
  | 'Organophosphates'
  | 'Carbamates'
  | 'Pyrethroids'
  | 'Herbicides'
  | 'Fungicides'
  | 'Other / Unknown';

export interface MLFeatureInput {
  age: number;
  experienceYears: number;
  pesticideCategory: PesticideCategory;
  exposureDurationHours: number;
  exposureFrequency: 'First time' | 'Occasional' | 'Weekly' | 'Daily';
  hoursSinceExposure: number;
  routes: string[]; // Skin contact, Inhalation, Ingestion, Eye contact
  ppeUsed: string[]; // Gloves, Mask, Protective clothing, Safety goggles
  enclosedEnvironment: boolean;
  accidentalSpill: boolean;
  symptoms: string[];
  symptomSeverity: 'Mild' | 'Moderate' | 'Severe';
  cholinesteraseSuppressed?: boolean | null;
}

export interface RawDatasetRow {
  age: number | null;
  experience_years: number | null;
  pesticide_category: string;
  exposure_duration_hours: number | null;
  exposure_frequency: string;
  hours_since_exposure: number | null;
  route_skin: number;
  route_inhalation: number;
  route_ingestion: number;
  route_eye: number;
  ppe_gloves: number;
  ppe_mask: number;
  ppe_clothing: number;
  ppe_goggles: number;
  enclosed_environment: number;
  accidental_spill: number;
  symptom_count: number;
  cholinergic_symptom_count: number;
  respiratory_neuro_flag: number;
  symptom_severity_level: number; // 1=Mild, 2=Moderate, 3=Severe
  risk_label: RiskLabel;
}

export interface FeatureSpec {
  key: string;
  label: string;
  unit?: string;
}

export interface ShapContribution {
  featureKey: string;
  featureLabel: string;
  featureValue: string;
  contribution: number; // signed delta in High/Target risk probability space
  direction: 'increases_risk' | 'decreases_risk' | 'neutral';
  plainExplanation: string;
}

export interface PredictionResponse {
  predictedRisk: RiskLabel;
  probabilities: {
    Low: number;
    Moderate: number;
    High: number;
  };
  baseExpectedHighRisk: number;
  modelName: string;
  algorithmId: AlgorithmId;
  modelVersion: string;
  datasetSource: string;
  isSyntheticModel: boolean;
  timestamp: string;
  emergencyWarning: {
    triggered: boolean;
    reasons: string[];
    guidance: string;
  };
  shapContributions: ShapContribution[];
  humanSummary: string;
  modelLimitations: string[];
}

export interface PerClassMetrics {
  label: RiskLabel;
  precision: number;
  recall: number;
  specificity: number;
  f1: number;
  support: number;
}

export interface CurvePoint {
  x: number;
  y: number;
  threshold: number;
}

export interface ModelEvaluationMetrics {
  algorithmId: AlgorithmId;
  modelName: string;
  version: string;
  trainedAt: string;
  trainingDurationMs: number;
  trainSize: number;
  testSize: number;
  smoteApplied: boolean;
  hyperparameters: Record<string, number | string | boolean>;
  accuracy: number;
  macroPrecision: number;
  macroRecall: number;
  macroF1: number;
  highRiskSensitivity: number;
  highRiskSpecificity: number;
  rocAucHighRisk: number;
  prAucHighRisk: number;
  cvFoldScores: number[];
  cvMeanAccuracy: number;
  cvStdAccuracy: number;
  cvMeanHighRiskRecall: number;
  confusionMatrix: number[][]; // rows=actual [Low, Moderate, High], cols=predicted
  classificationReport: PerClassMetrics[];
  rocCurve: CurvePoint[];
  prCurve: CurvePoint[];
  featureImportance: { featureKey: string; featureLabel: string; importance: number }[];
  isActive: boolean;
  isSyntheticDataset: boolean;
  datasetName: string;
}

export interface DatasetEDA {
  datasetId: string;
  name: string;
  version: string;
  isSynthetic: boolean;
  uploadedAt: string;
  totalRows: number;
  cleanedRows: number;
  duplicateRowsRemoved: number;
  featureCount: number;
  missingValueCounts: { column: string; missingCount: number; missingPercent: number }[];
  classDistribution: { label: RiskLabel; count: number; percentage: number }[];
  numericSummary: {
    column: string;
    label: string;
    min: number;
    max: number;
    mean: number;
    std: number;
    median: number;
  }[];
  correlationMatrix: {
    features: string[];
    labels: string[];
    matrix: number[][];
  };
  featureDistributions: {
    feature: string;
    label: string;
    bins: { range: string; Low: number; Moderate: number; High: number }[];
  }[];
  previewRows: Record<string, string | number | null>[];
}

export interface TrainingConfig {
  algorithms?: AlgorithmId[];
  testSplitRatio?: number;
  useSmote?: boolean;
  nEstimators?: number;
  maxDepth?: number;
  learningRate?: number;
  kNeighbors?: number;
}
