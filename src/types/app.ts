export type UserRole = 'farmer' | 'researcher_pending' | 'researcher' | 'doctor_pending' | 'doctor' | 'admin';
export type VerificationStatus = 'none' | 'pending' | 'verified' | 'rejected';
export type LanguageCode = 'en' | 'kn' | 'ml' | 'hi' | 'ta' | 'te';
export type RiskLevel = 'Low' | 'Moderate' | 'High';

export type NavModuleId =
  | 'overview'
  | 'new_assessment'
  | 'assessment_results'
  | 'assessment_history'
  | 'patients'
  | 'exposure_monitoring'
  | 'analytics'
  | 'ml_performance'
  | 'research_lab'
  | 'dataset_management'
  | 'pesticide_scanner'
  | 'ai_assistant'
  | 'knowledge_library'
  | 'reports'
  | 'notifications'
  | 'emergency'
  | 'academic_methodology'
  | 'settings'
  | 'help_support'
  | 'administration';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  verificationStatus: VerificationStatus;
  district?: string;
  state?: string;
  phone?: string;
  preferredLanguage: LanguageCode;
  organization?: string;
  licenseNumber?: string;
  photoURL?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PatientRecord {
  id: string;
  ownerId: string;
  patientCode: string;
  name: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other' | 'Prefer not to say';
  occupation: string;
  experienceYears?: number;
  district: string;
  state: string;
  medicalHistory?: string;
  priorExposureHistory?: string;
  consentGiven: boolean;
  clinicalNotes?: string;
  followUpDate?: string;
  lastRiskLevel?: 'None' | RiskLevel;
  createdAt: string;
  updatedAt: string;
  isDemo?: boolean;
}

export interface ShapFactor {
  featureKey: string;
  featureLabel: string;
  featureValue: string;
  contribution: number;
  direction: 'increases_risk' | 'decreases_risk' | 'neutral';
  plainExplanation: string;
}

export interface PredictionOutput {
  predictedRisk: RiskLevel;
  probabilities: {
    Low: number;
    Moderate: number;
    High: number;
  };
  baseExpectedHighRisk: number;
  modelName: string;
  algorithmId: string;
  modelVersion: string;
  datasetSource: string;
  isSyntheticModel: boolean;
  timestamp: string;
  emergencyWarning: {
    triggered: boolean;
    reasons: string[];
    guidance: string;
  };
  shapContributions: ShapFactor[];
  humanSummary: string;
  modelLimitations: string[];
}

export interface ClinicalMeasurements {
  heartRateBpm?: number | null;
  systolicBp?: number | null;
  diastolicBp?: number | null;
  respiratoryRate?: number | null;
  temperatureC?: number | null;
  oxygenSaturationPct?: number | null;
  cholinesteraseLevel?: string;
  labFindings?: string;
  clinicalObservations?: string;
}

export interface AssessmentDraft {
  patientId?: string;
  patientCode: string;
  patientName: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other' | 'Prefer not to say';
  occupation: string;
  experienceYears: number;
  district: string;
  state: string;
  medicalHistory: string;
  priorExposureHistory: string;

  pesticideName: string;
  activeIngredient: string;
  pesticideCategory:
    | 'Organophosphates'
    | 'Carbamates'
    | 'Pyrethroids'
    | 'Herbicides'
    | 'Fungicides'
    | 'Other / Unknown';
  exposureDurationHours: number;
  exposureFrequency: 'First time' | 'Occasional' | 'Weekly' | 'Daily';
  hoursSinceExposure: number;
  exposureRoutes: string[];
  ppeUsed: string[];
  exposureEnvironment: 'Open field' | 'Greenhouse / Enclosed' | 'Storage room' | 'Mixing / Loading area';
  accidentalSpill: boolean;
  accidentalDetails: string;

  symptoms: string[];
  otherSymptoms: string;
  symptomOnsetHours: number;
  symptomDurationHours: number;
  symptomSeverity: 'Mild' | 'Moderate' | 'Severe';

  clinical: ClinicalMeasurements;
}

export interface AssessmentRecord {
  id: string;
  ownerId: string;
  patientId?: string;
  patientCode?: string;
  patientName?: string;
  assessmentRef: string;
  age?: number;
  gender?: string;
  district?: string;
  state?: string;
  pesticideName?: string;
  activeIngredient?: string;
  pesticideCategory: string;
  exposureDurationHours?: number;
  exposureFrequency?: string;
  exposureRoutes?: string[];
  ppeUsed?: string[];
  symptoms?: string[];
  symptomSeverity?: 'Mild' | 'Moderate' | 'Severe';
  predictedRisk: RiskLevel;
  highRiskProbability?: number;
  moderateRiskProbability?: number;
  lowRiskProbability?: number;
  modelName: string;
  modelVersion: string;
  emergencyTriggered: boolean;
  isSyntheticModel?: boolean;
  isDemo?: boolean;
  status: 'completed' | 'reviewed' | 'archived';
  doctorNotes?: string;
  payloadSummary?: {
    prediction?: PredictionOutput;
    clinical?: ClinicalMeasurements;
    occupation?: string;
    experienceYears?: number;
    exposureEnvironment?: string;
    accidentalSpill?: boolean;
    hoursSinceExposure?: number;
    symptomOnsetHours?: number;
  };
  createdAt: string;
  updatedAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  category: 'assessment' | 'high_risk_alert' | 'follow_up' | 'safety' | 'system';
  message: string;
  read: boolean;
  createdAt: string;
}

export interface FeedbackRecord {
  id: string;
  userId: string;
  name: string;
  email: string;
  category: 'general' | 'bug' | 'clinical_feedback' | 'research_inquiry';
  message: string;
  status: 'open' | 'reviewed' | 'resolved';
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorId: string;
  actorEmail: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  summary: string;
  createdAt: string;
}

export interface KnowledgeArticle {
  id: string;
  title: string;
  category: string;
  summary: string;
  content: string;
  sourceReference: string;
  readMinutes: number;
  updatedAt: string;
}

export interface LabelScanOutput {
  readable: boolean;
  confidenceNote: string;
  productName: string;
  activeIngredient: string;
  manufacturer: string;
  suggestedCategory:
    | 'Organophosphates'
    | 'Carbamates'
    | 'Pyrethroids'
    | 'Herbicides'
    | 'Fungicides'
    | 'Other / Unknown';
  hazardSignalWord: string;
  warnings: string[];
  safetyInstructions: string[];
  extractedRawText: string;
  verificationNotice: string;
  scannedAt?: string;
}
