import dotenv from 'dotenv';
dotenv.config();

import fs from 'fs';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRemoteJWKSet, jwtVerify, type JWTPayload, type JWTVerifyGetKey } from 'jose';
import { z } from 'zod';
import { mlEngine } from './server/ml/engine.ts';
import { parseCsvToDataset } from './server/ml/dataset.ts';
import {
  classifyGeminiError,
  formatSafeGeminiLogMeta,
  runSafetyAssistantChat,
  scanPesticideLabel,
  type LabelScanResult,
  type SafetyChatRequest,
} from './server/gemini.ts';
import type { AlgorithmId, MLFeatureInput } from './server/ml/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ==================== FIREBASE ID TOKEN VERIFICATION ====================
const FIREBASE_JWKS_URL = new URL(
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
);
const FIREBASE_JWKS = createRemoteJWKSet(FIREBASE_JWKS_URL, {
  cacheMaxAge: 60 * 60 * 1000, // 1 hour cached JWKS; jose also respects cooldown & key rotation
  cooldownDuration: 30_000,
  timeoutDuration: 5_000,
});

const BOOTSTRAPPED_ADMIN_EMAIL = 'nishalm12f@gmail.com';
const FIRESTORE_DOC_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const FIRESTORE_REST_TIMEOUT_MS = 5_000;

export function resolveFirebaseConfig(
  envProjectIdRaw: string | undefined = process.env.FIREBASE_PROJECT_ID,
  configPath: string = path.resolve(__dirname, 'firebase-applet-config.json')
): { projectId: string | null; databaseId: string | null } {
  let configProjectId: string | null = null;
  let configDatabaseId: string | null = null;

  try {
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: unknown; firestoreDatabaseId?: unknown };
    if (typeof parsed.projectId === 'string') {
      const candidate = parsed.projectId.trim();
      if (candidate && /^[a-z0-9-]+$/.test(candidate)) {
        configProjectId = candidate;
      }
    }
    if (typeof parsed.firestoreDatabaseId === 'string') {
      const dbCandidate = parsed.firestoreDatabaseId.trim();
      if (dbCandidate && /^(\(default\)|[a-z0-9-]+)$/.test(dbCandidate)) {
        configDatabaseId = dbCandidate;
      }
    }
  } catch (err) {
    console.error(
      'Failed to read Firebase configuration from firebase-applet-config.json:',
      err instanceof Error ? err.message : 'unknown error'
    );
    return { projectId: null, databaseId: null };
  }

  if (!configProjectId) {
    console.error('firebase-applet-config.json does not contain a valid projectId. Failing closed.');
    return { projectId: null, databaseId: null };
  }

  const envProjectId = envProjectIdRaw?.trim();
  if (envProjectId) {
    if (envProjectId !== configProjectId) {
      console.error(
        'FIREBASE_PROJECT_ID environment variable does not match firebase-applet-config.json. Failing closed.'
      );
      return { projectId: null, databaseId: null };
    }
  }

  return { projectId: configProjectId, databaseId: configDatabaseId };
}

const resolvedFirebaseConfig = resolveFirebaseConfig();
export const FIREBASE_PROJECT_ID = resolvedFirebaseConfig.projectId;
export const FIREBASE_DATABASE_ID = resolvedFirebaseConfig.databaseId;
if (!FIREBASE_PROJECT_ID) {
  console.error('Firebase projectId could not be resolved safely. Authenticated routes will fail closed.');
}
if (!FIREBASE_DATABASE_ID) {
  console.error('Firebase firestoreDatabaseId could not be resolved safely. Role-authorized routes will fail closed.');
}

export interface VerifiedFirebaseTokenClaims {
  uid: string;
  sub: string;
  iss: string;
  aud: string;
  iat: number;
  exp: number;
  authTime: number;
  email?: string;
  emailVerified: boolean;
  name?: string;
  picture?: string;
  signInProvider?: string;
  rawPayload: JWTPayload;
}

export type AuthorizedBackendRole = 'admin' | 'researcher';

declare global {
  namespace Express {
    interface Request {
      authUser?: VerifiedFirebaseTokenClaims;
      authRole?: AuthorizedBackendRole;
    }
  }
}

export async function verifyFirebaseIdToken(
  token: string,
  jwks: JWTVerifyGetKey = FIREBASE_JWKS,
  projectId: string | null = FIREBASE_PROJECT_ID
): Promise<VerifiedFirebaseTokenClaims> {
  if (!projectId) {
    throw new Error('FIREBASE_PROJECT_ID_UNAVAILABLE');
  }
  if (!token || token.length > 8192) {
    throw new Error('INVALID_TOKEN_LENGTH');
  }

  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  const { payload, protectedHeader } = await jwtVerify(token, jwks, {
    issuer: expectedIssuer,
    audience: projectId,
    algorithms: ['RS256'],
  });

  if (typeof protectedHeader.kid !== 'string' || protectedHeader.kid.trim().length === 0) {
    throw new Error('MISSING_TOKEN_KID');
  }
  if (typeof payload.sub !== 'string' || payload.sub.trim().length === 0 || payload.sub.length > 128) {
    throw new Error('INVALID_TOKEN_SUB');
  }
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) {
    throw new Error('MISSING_TOKEN_EXP');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.iat !== 'number' || !Number.isFinite(payload.iat) || payload.iat > nowSec + 60) {
    throw new Error('INVALID_TOKEN_IAT');
  }

  const authTime = (payload as Record<string, unknown>).auth_time;
  if (typeof authTime !== 'number' || !Number.isFinite(authTime) || authTime > nowSec + 60) {
    throw new Error('INVALID_TOKEN_AUTH_TIME');
  }

  const firebaseClaim = (payload as Record<string, unknown>).firebase;
  const signInProvider =
    firebaseClaim && typeof firebaseClaim === 'object' && typeof (firebaseClaim as Record<string, unknown>).sign_in_provider === 'string'
      ? ((firebaseClaim as Record<string, unknown>).sign_in_provider as string)
      : undefined;

  return {
    uid: payload.sub,
    sub: payload.sub,
    iss: expectedIssuer,
    aud: projectId,
    iat: payload.iat,
    exp: payload.exp,
    authTime,
    email: typeof payload.email === 'string' ? payload.email : undefined,
    emailVerified: payload.email_verified === true,
    name: typeof payload.name === 'string' ? payload.name : undefined,
    picture: typeof payload.picture === 'string' ? payload.picture : undefined,
    signInProvider,
    rawPayload: payload,
  };
}

const app = express();
const PORT = 3000;

// ==================== SECURITY & RATE LIMITING ====================
app.disable('x-powered-by');
app.use(express.json({ limit: '8mb' }));

// Fixed-window in-memory rate limiter (single-instance) with bounded lazy cleanup of expired buckets
export interface RateLimitBucket {
  count: number;
  resetAt: number;
}

export interface RateLimitOptions {
  scope?: 'ip' | 'user';
  store?: Map<string, RateLimitBucket>;
  maxBuckets?: number;
  cleanupIntervalOps?: number;
  nowFn?: () => number;
}

const DEFAULT_MAX_RATE_BUCKETS = 10_000;
const DEFAULT_CLEANUP_INTERVAL_OPS = 100;
const rateBuckets = new Map<string, RateLimitBucket>();

function pruneExpiredBuckets(store: Map<string, RateLimitBucket>, now: number): void {
  for (const [key, bucket] of store.entries()) {
    if (now > bucket.resetAt) {
      store.delete(key);
    }
  }
}

export function rateLimit(maxRequests: number, windowMs: number, options: RateLimitOptions = {}) {
  const scope = options.scope ?? 'ip';
  const store = options.store ?? rateBuckets;
  const maxBuckets = options.maxBuckets ?? DEFAULT_MAX_RATE_BUCKETS;
  const cleanupIntervalOps = options.cleanupIntervalOps ?? DEFAULT_CLEANUP_INTERVAL_OPS;
  const nowFn = options.nowFn ?? Date.now;
  let opsSinceCleanup = 0;

  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const routeKey = `${req.baseUrl || ''}${req.path}`;
    let key: string;
    if (scope === 'user') {
      const uid = req.authUser?.uid;
      if (!uid) {
        return res.status(401).json({ error: 'Authentication required.' });
      }
      key = `user:${uid}:${routeKey}`;
    } else {
      key = `ip:${req.ip || 'local'}:${routeKey}`;
    }

    const now = nowFn();
    opsSinceCleanup++;
    if (opsSinceCleanup >= cleanupIntervalOps || store.size >= maxBuckets) {
      pruneExpiredBuckets(store, now);
      opsSinceCleanup = 0;
    }

    const bucket = store.get(key);
    if (!bucket || now > bucket.resetAt) {
      if (!bucket && store.size >= maxBuckets) {
        pruneExpiredBuckets(store, now);
        if (store.size >= maxBuckets) {
          const retryAfterSec = Math.max(1, Math.ceil(windowMs / 1000));
          res.setHeader('Retry-After', String(retryAfterSec));
          return res.status(429).json({
            error: 'Too many requests. Please wait a moment before trying again.',
          });
        }
      }
      store.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (bucket.count >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: 'Too many requests. Please wait a moment before trying again.',
      });
    }

    bucket.count++;
    return next();
  };
}

export function rateLimitByUser(
  maxRequests: number,
  windowMs: number,
  options: Omit<RateLimitOptions, 'scope'> = {}
) {
  return rateLimit(maxRequests, windowMs, { ...options, scope: 'user' });
}

let trainingInProgress = false;

export function isTrainingInProgress(): boolean {
  return trainingInProgress;
}

export function runWithTrainingLock<T>(
  fn: () => T
): { acquired: true; value: T } | { acquired: false } {
  if (trainingInProgress) {
    return { acquired: false };
  }
  trainingInProgress = true;
  try {
    return { acquired: true, value: fn() };
  } finally {
    trainingInProgress = false;
  }
}

export const GEMINI_CHAT_MAX_CONCURRENCY = 6;
export const GEMINI_SCAN_MAX_CONCURRENCY = 3;

export interface ConcurrencyGate {
  readonly maxConcurrent: number;
  getActiveCount(): number;
  run<T>(fn: () => Promise<T>): Promise<{ acquired: true; value: T } | { acquired: false }>;
}

export function createConcurrencyGate(maxConcurrent: number): ConcurrencyGate {
  let active = 0;
  return {
    maxConcurrent,
    getActiveCount: () => active,
    async run<T>(fn: () => Promise<T>): Promise<{ acquired: true; value: T } | { acquired: false }> {
      if (active >= maxConcurrent) {
        return { acquired: false };
      }
      active++;
      try {
        const value = await fn();
        return { acquired: true, value };
      } finally {
        active = Math.max(0, active - 1);
      }
    },
  };
}

export const geminiChatConcurrency = createConcurrencyGate(GEMINI_CHAT_MAX_CONCURRENCY);
export const geminiScanConcurrency = createConcurrencyGate(GEMINI_SCAN_MAX_CONCURRENCY);

export interface MappedGeminiHttpError {
  status: 429 | 502 | 503 | 504;
  error: string;
  retryAfterSec?: number;
}

export function mapGeminiErrorToHttpResponse(
  err: unknown,
  context: 'chat' | 'scan'
): MappedGeminiHttpError {
  const classified = classifyGeminiError(err);
  switch (classified.code) {
    case 'config':
      return {
        status: 503,
        error:
          context === 'chat'
            ? 'AI Safety Assistant is temporarily unavailable. Please try again later.'
            : 'Pesticide Label Scanner is temporarily unavailable. Please try again later.',
      };
    case 'timeout':
      return {
        status: 504,
        error:
          context === 'chat'
            ? 'AI Safety Assistant took too long to respond. Please try again.'
            : 'Pesticide Label Scanner timed out while analyzing the image. Please try again.',
      };
    case 'quota':
      return {
        status: 429,
        retryAfterSec: 30,
        error: 'AI service is temporarily busy due to high demand. Please wait a moment and try again.',
      };
    case 'parse':
    case 'provider':
    default:
      return {
        status: 502,
        error:
          context === 'chat'
            ? 'AI Safety Assistant could not complete the request. Please try again.'
            : 'Pesticide Label Scanner could not process the image. Please try again.',
      };
  }
}

// Verify Firebase ID token cryptographically using cached Google public signing keys
export async function requireBearerToken(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> {
  if (!FIREBASE_PROJECT_ID) {
    res.status(503).json({ error: 'Authentication service is temporarily unavailable.' });
    return;
  }

  const header = req.headers.authorization;
  const match = typeof header === 'string' ? /^Bearer\s+(\S+)$/i.exec(header.trim()) : null;
  if (!match) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const token = match[1];
  try {
    req.authUser = await verifyFirebaseIdToken(token);
    res.locals.verifiedIdToken = token;
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
        ? (err as { code: string }).code
        : err instanceof Error
          ? err.name
          : 'AUTH_VERIFICATION_FAILED';
    console.warn(`Firebase ID token verification rejected request (${code})`);
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
    return;
  }

  next();
}

type FirestoreLookupResult =
  | { status: 'found'; fields: Record<string, unknown> }
  | { status: 'not_found' }
  | { status: 'unauthorized' }
  | { status: 'forbidden' }
  | { status: 'upstream_error'; reason: string };

function getFirestoreStringField(fields: Record<string, unknown>, key: string): string | undefined {
  const entry = fields[key];
  if (entry && typeof entry === 'object' && 'stringValue' in entry) {
    const value = (entry as { stringValue?: unknown }).stringValue;
    return typeof value === 'string' ? value : undefined;
  }
  return undefined;
}

async function fetchFirestoreDocument(
  collection: 'admins' | 'users',
  uid: string,
  idToken: string,
  projectId: string,
  databaseId: string,
  fetchFn: typeof fetch = fetch
): Promise<FirestoreLookupResult> {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents/${collection}/${encodeURIComponent(uid)}`;
  try {
    const response = await fetchFn(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(FIRESTORE_REST_TIMEOUT_MS),
    });

    if (response.status === 200) {
      const body = (await response.json()) as { fields?: unknown };
      if (!body || typeof body !== 'object' || !body.fields || typeof body.fields !== 'object') {
        return { status: 'upstream_error', reason: 'INVALID_FIRESTORE_DOCUMENT_SHAPE' };
      }
      return { status: 'found', fields: body.fields as Record<string, unknown> };
    }
    if (response.status === 404) {
      return { status: 'not_found' };
    }
    if (response.status === 401) {
      return { status: 'unauthorized' };
    }
    if (response.status === 403) {
      return { status: 'forbidden' };
    }
    return { status: 'upstream_error', reason: `HTTP_${response.status}` };
  } catch (err: unknown) {
    const reason = err instanceof Error ? err.name : 'NETWORK_ERROR';
    return { status: 'upstream_error', reason };
  }
}

export type RoleAuthorizationDecision =
  | { ok: true; role: AuthorizedBackendRole }
  | { ok: false; httpStatus: 401 | 403 | 503; error: string };

export async function authorizeVerifiedResearcherOrAdmin(
  authUser: VerifiedFirebaseTokenClaims | undefined,
  idToken: string | undefined,
  options?: {
    projectId?: string | null;
    databaseId?: string | null;
    fetchFn?: typeof fetch;
  }
): Promise<RoleAuthorizationDecision> {
  if (!authUser) {
    return { ok: false, httpStatus: 401, error: 'Authentication required.' };
  }
  if (authUser.emailVerified !== true) {
    return {
      ok: false,
      httpStatus: 403,
      error: 'A verified email address is required for this operation.',
    };
  }
  if (!FIRESTORE_DOC_ID_PATTERN.test(authUser.uid)) {
    return {
      ok: false,
      httpStatus: 403,
      error: 'Verified Researcher or Administrator privileges are required for this operation.',
    };
  }

  // Mirror firestore.rules isAdmin() bootstrap identity
  if (authUser.email === BOOTSTRAPPED_ADMIN_EMAIL) {
    return { ok: true, role: 'admin' };
  }

  const projectId = options?.projectId !== undefined ? options.projectId : FIREBASE_PROJECT_ID;
  const databaseId = options?.databaseId !== undefined ? options.databaseId : FIREBASE_DATABASE_ID;
  const fetchFn = options?.fetchFn ?? fetch;

  if (!projectId || !databaseId) {
    return {
      ok: false,
      httpStatus: 503,
      error: 'Authorization service is temporarily unavailable.',
    };
  }
  if (!idToken) {
    return { ok: false, httpStatus: 401, error: 'Authentication required.' };
  }

  // Mirror firestore.rules isAdmin() registry check: /admins/{uid}
  const adminDoc = await fetchFirestoreDocument(
    'admins',
    authUser.uid,
    idToken,
    projectId,
    databaseId,
    fetchFn
  );
  if (adminDoc.status === 'found') {
    const adminDocUid = getFirestoreStringField(adminDoc.fields, 'uid');
    if (adminDocUid === authUser.uid) {
      return { ok: true, role: 'admin' };
    }
  } else if (adminDoc.status === 'unauthorized') {
    return { ok: false, httpStatus: 401, error: 'Invalid or expired authentication token.' };
  } else if (adminDoc.status === 'forbidden') {
    return {
      ok: false,
      httpStatus: 403,
      error: 'Verified Researcher or Administrator privileges are required for this operation.',
    };
  } else if (adminDoc.status === 'upstream_error') {
    console.warn(`Firestore admin lookup failed (${adminDoc.reason})`);
    return {
      ok: false,
      httpStatus: 503,
      error: 'Authorization verification is temporarily unavailable.',
    };
  }

  // Mirror firestore.rules isResearcher(): /users/{uid} with role == 'researcher' && verificationStatus == 'verified'
  const userDoc = await fetchFirestoreDocument(
    'users',
    authUser.uid,
    idToken,
    projectId,
    databaseId,
    fetchFn
  );
  if (userDoc.status === 'found') {
    const docUid = getFirestoreStringField(userDoc.fields, 'uid');
    const role = getFirestoreStringField(userDoc.fields, 'role');
    const verificationStatus = getFirestoreStringField(userDoc.fields, 'verificationStatus');
    if (docUid === authUser.uid && role === 'researcher' && verificationStatus === 'verified') {
      return { ok: true, role: 'researcher' };
    }
    return {
      ok: false,
      httpStatus: 403,
      error: 'Verified Researcher or Administrator privileges are required for this operation.',
    };
  }
  if (userDoc.status === 'not_found' || userDoc.status === 'forbidden') {
    return {
      ok: false,
      httpStatus: 403,
      error: 'Verified Researcher or Administrator privileges are required for this operation.',
    };
  }
  if (userDoc.status === 'unauthorized') {
    return { ok: false, httpStatus: 401, error: 'Invalid or expired authentication token.' };
  }

  console.warn(`Firestore user profile lookup failed (${userDoc.reason})`);
  return {
    ok: false,
    httpStatus: 503,
    error: 'Authorization verification is temporarily unavailable.',
  };
}

// Enforce verified Researcher or Admin authorization using authoritative Firestore records
export async function requireVerifiedResearcherOrAdmin(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> {
  const idToken =
    typeof res.locals?.verifiedIdToken === 'string' ? res.locals.verifiedIdToken : undefined;
  let decision: RoleAuthorizationDecision;
  try {
    decision = await authorizeVerifiedResearcherOrAdmin(req.authUser, idToken);
  } catch (err: unknown) {
    const reason = err instanceof Error ? err.name : 'AUTHZ_ERROR';
    console.warn(`Backend authorization check failed unexpectedly (${reason})`);
    res.status(503).json({ error: 'Authorization verification is temporarily unavailable.' });
    return;
  }

  if (!decision.ok) {
    res.status(decision.httpStatus).json({ error: decision.error });
    return;
  }

  req.authRole = decision.role;
  next();
}

// ==================== VALIDATION SCHEMAS ====================
const PredictSchema = z.object({
  age: z.number().min(1).max(120),
  experienceYears: z.number().min(0).max(90),
  pesticideCategory: z.enum([
    'Organophosphates',
    'Carbamates',
    'Pyrethroids',
    'Herbicides',
    'Fungicides',
    'Other / Unknown',
  ]),
  exposureDurationHours: z.number().min(0).max(500),
  exposureFrequency: z.enum(['First time', 'Occasional', 'Weekly', 'Daily']),
  hoursSinceExposure: z.number().min(0).max(720),
  routes: z.array(z.string().max(60)).max(10),
  ppeUsed: z.array(z.string().max(60)).max(10),
  enclosedEnvironment: z.boolean(),
  accidentalSpill: z.boolean(),
  symptoms: z.array(z.string().max(80)).max(25),
  symptomSeverity: z.enum(['Mild', 'Moderate', 'Severe']),
  cholinesteraseSuppressed: z.boolean().nullable().optional(),
});

const TrainSchema = z.object({
  algorithms: z
    .array(
      z.enum([
        'random_forest',
        'gradient_boosting',
        'logistic_regression',
        'decision_tree',
        'svm',
        'knn',
      ])
    )
    .min(1)
    .max(6)
    .optional(),
  testSplitRatio: z.number().min(0.15).max(0.35).optional(),
  useSmote: z.boolean().optional(),
  nEstimators: z.number().int().min(10).max(80).optional(),
  maxDepth: z.number().int().min(2).max(12).optional(),
  learningRate: z.number().min(0.05).max(0.6).optional(),
  kNeighbors: z.number().int().min(3).max(15).optional(),
});

const ChatSchema = z.object({
  message: z.string().min(1).max(1500),
  language: z.enum(['en', 'kn', 'ml', 'hi', 'ta', 'te']).optional(),
  simpleMode: z.boolean().optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'model']),
        text: z.string().max(1500),
      })
    )
    .max(12)
    .optional(),
});

const ScanLabelSchema = z.object({
  imageBase64: z.string().min(100).max(7_500_000),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
});

const CsvUploadSchema = z.object({
  csvText: z.string().min(50).max(2_000_000),
  datasetName: z.string().min(2).max(120),
  isSynthetic: z.boolean().optional(),
  columnMapping: z.record(z.string(), z.string()).optional(),
});

// ==================== API ROUTES ====================

app.get('/api/health', (_req, res) => {
  const eda = mlEngine.getDatasetEDA();
  const initStatus = mlEngine.getInitStatus();
  const active = mlEngine.isReady() ? mlEngine.getActiveModelMetrics() : null;
  const isFailed = initStatus.state === 'failed';

  res.status(isFailed ? 503 : 200).json({
    status: isFailed ? 'degraded' : 'healthy',
    service: 'AgroShield AI Full-Stack Server',
    mlBackendMode: process.env.ML_BACKEND_URL ? 'external_fastapi_configured' : 'embedded_supervised_ml',
    activeModel: active
      ? {
          name: active.modelName,
          version: active.version,
          highRiskSensitivity: active.highRiskSensitivity,
          isSyntheticDataset: active.isSyntheticDataset,
        }
      : isFailed
        ? {
            name: 'ML Initialization Failed',
            version: 'init_failed',
            highRiskSensitivity: 0,
            isSyntheticDataset: eda.isSynthetic,
          }
        : {
            name: 'Initializing ML Suite',
            version: 'warming_up',
            highRiskSensitivity: 0,
            isSyntheticDataset: eda.isSynthetic,
          },
    dataset: {
      name: eda.name,
      cleanedRows: eda.cleanedRows,
      isSynthetic: eda.isSynthetic,
    },
    ...(isFailed
      ? { mlError: 'Initial ML model warmup failed. Administrator model retraining is required.' }
      : {}),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    timestamp: new Date().toISOString(),
  });
});

// Supervised ML Prediction + SHAP Explainability
app.post('/api/ml/predict', rateLimit(60, 60_000), async (req, res) => {
  try {
    const parsed = PredictSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Invalid assessment input payload.',
        details: parsed.error.flatten(),
      });
    }

    // Optional external Python FastAPI forwarding if configured via safe allowlisted env var
    const externalUrl = process.env.ML_BACKEND_URL;
    if (externalUrl && /^https?:\/\/(localhost|127\.0\.0\.1|[a-zA-Z0-9.-]+)(:\d+)?$/.test(externalUrl)) {
      try {
        const extRes = await fetch(`${externalUrl}/api/ml/predict`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(parsed.data),
          signal: AbortSignal.timeout(4000),
        });
        if (extRes.ok) {
          const extJson = await extRes.json();
          return res.json(extJson);
        }
      } catch {
        // Fallback to embedded genuine TypeScript supervised ML engine if external FastAPI is offline
      }
    }

    const result = mlEngine.predict(parsed.data as MLFeatureInput);
    return res.json(result);
  } catch (err) {
    console.error('ML predict error:', err);
    return res.status(503).json({
      error: 'Supervised machine learning prediction service encountered an error. No fallback guess was generated.',
    });
  }
});

// All trained models & benchmark metrics
app.get('/api/ml/metrics', (_req, res) => {
  try {
    const eda = mlEngine.getDatasetEDA();
    return res.json({
      activeModel: mlEngine.getActiveModelMetrics(),
      models: mlEngine.getAllModels(),
      dataset: {
        ...eda,
        previewRows: [],
      },
    });
  } catch (err) {
    console.error('ML metrics error:', err);
    return res.status(503).json({
      error: 'Supervised machine learning benchmark models are currently unavailable.',
    });
  }
});

// Dataset EDA & cleaned CSV export (Verified Researcher / Admin)
app.get(
  '/api/ml/dataset',
  rateLimit(30, 60_000),
  requireBearerToken,
  requireVerifiedResearcherOrAdmin,
  rateLimitByUser(30, 60_000),
  (_req, res) => {
    try {
      return res.json(mlEngine.getDatasetEDA());
    } catch (err) {
      console.error('ML dataset EDA error:', err);
      return res.status(503).json({
        error: 'Dataset exploratory analysis is currently unavailable.',
      });
    }
  }
);

app.get(
  '/api/ml/dataset/export',
  rateLimit(30, 60_000),
  requireBearerToken,
  requireVerifiedResearcherOrAdmin,
  rateLimitByUser(10, 60_000),
  (_req, res) => {
    try {
      const csv = mlEngine.exportCleanedCsv();
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="agroshield_cleaned_dataset.csv"');
      return res.send(csv);
    } catch (err) {
      console.error('ML dataset export error:', err);
      return res.status(503).json({
        error: 'Dataset export is currently unavailable.',
      });
    }
  }
);

// Upload custom CSV dataset (Researcher / Admin)
app.post(
  '/api/ml/dataset/upload',
  rateLimit(30, 60_000),
  requireBearerToken,
  requireVerifiedResearcherOrAdmin,
  rateLimitByUser(5, 60_000),
  (req, res) => {
    const parsed = CsvUploadSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid CSV upload payload.', details: parsed.error.flatten() });
    }
    const { rows, errors, headers } = parseCsvToDataset(
      parsed.data.csvText,
      parsed.data.columnMapping
    );
    if (rows.length < 24) {
      return res.status(400).json({
        error: errors[0] || 'Uploaded CSV needs at least 24 valid rows with a recognized risk_label column.',
        headers,
        errors,
      });
    }
    try {
      const eda = mlEngine.loadCustomDataset(
        rows,
        parsed.data.datasetName,
        parsed.data.isSynthetic ?? false
      );
      return res.json({ eda, warnings: errors });
    } catch (err) {
      console.error('ML dataset upload error:', err);
      return res.status(503).json({
        error: 'Unable to stage dataset while baseline ML initialization is unavailable.',
      });
    }
  }
);

app.post(
  '/api/ml/dataset/reset',
  rateLimit(30, 60_000),
  requireBearerToken,
  requireVerifiedResearcherOrAdmin,
  rateLimitByUser(2, 60_000),
  (_req, res) => {
    try {
      const eda = mlEngine.resetToSyntheticDemo();
      return res.json({ eda });
    } catch (err) {
      console.error('ML dataset reset error:', err);
      return res.status(503).json({
        error: 'Unable to reset dataset while baseline ML initialization is unavailable.',
      });
    }
  }
);

// Train & benchmark supervised models live
app.post(
  '/api/ml/train',
  rateLimit(30, 60_000),
  requireBearerToken,
  requireVerifiedResearcherOrAdmin,
  rateLimitByUser(2, 5 * 60_000),
  (req, res) => {
    const parsed = TrainSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid training hyperparameters.', details: parsed.error.flatten() });
    }
    if (isTrainingInProgress() || mlEngine.getInitStatus().state === 'initializing') {
      return res.status(409).json({
        error: 'A model training job is already in progress. Please wait until it finishes before starting another.',
      });
    }
    try {
      const run = runWithTrainingLock(() =>
        mlEngine.trainBenchmarkSuite({
          ...parsed.data,
          algorithms: parsed.data.algorithms as AlgorithmId[] | undefined,
        })
      );
      if (!run.acquired) {
        return res.status(409).json({
          error: 'A model training job is already in progress. Please wait until it finishes before starting another.',
        });
      }
      return res.json({
        trained: run.value,
        activeModel: mlEngine.getActiveModelMetrics(),
        allModels: mlEngine.getAllModels(),
      });
    } catch (err) {
      console.error('ML training error:', err);
      return res.status(500).json({ error: 'Model training failed. Verify dataset class diversity and try again.' });
    }
  }
);

// Activate / rollback model version
app.post(
  '/api/ml/models/activate',
  rateLimit(30, 60_000),
  requireBearerToken,
  requireVerifiedResearcherOrAdmin,
  rateLimitByUser(10, 60_000),
  (req, res) => {
    const versionId = typeof req.body?.versionId === 'string' ? req.body.versionId.slice(0, 80) : '';
    if (!versionId) {
      return res.status(400).json({ error: 'Missing versionId.' });
    }
    try {
      const activated = mlEngine.activateModel(versionId);
      if (!activated) {
        return res.status(404).json({ error: 'Requested model version was not found.' });
      }
      return res.json({ activeModel: activated, allModels: mlEngine.getAllModels() });
    } catch (err) {
      console.error('ML model activation error:', err);
      return res.status(503).json({
        error: 'Model activation is currently unavailable because ML initialization failed.',
      });
    }
  }
);

// ==================== GEMINI EDUCATIONAL AI ROUTES ====================

export function createGeminiChatHandler(
  chatRunner: (req: SafetyChatRequest) => Promise<string> = runSafetyAssistantChat,
  gate: ConcurrencyGate = geminiChatConcurrency
) {
  return async (req: express.Request, res: express.Response) => {
    const parsed = ChatSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid chat message payload.' });
    }
    try {
      const execution = await gate.run(() => chatRunner(parsed.data));
      if (!execution.acquired) {
        res.setHeader('Retry-After', '5');
        return res.status(503).json({
          error: 'AI Safety Assistant is currently handling high traffic. Please try again in a few seconds.',
        });
      }
      return res.json({ reply: execution.value });
    } catch (err: unknown) {
      console.error('Gemini chat error:', formatSafeGeminiLogMeta(err));
      const mapped = mapGeminiErrorToHttpResponse(err, 'chat');
      if (mapped.retryAfterSec !== undefined) {
        res.setHeader('Retry-After', String(mapped.retryAfterSec));
      }
      return res.status(mapped.status).json({ error: mapped.error });
    }
  };
}

export function createGeminiScanLabelHandler(
  scanRunner: (imageBase64: string, mimeType: string) => Promise<LabelScanResult> = scanPesticideLabel,
  gate: ConcurrencyGate = geminiScanConcurrency
) {
  return async (req: express.Request, res: express.Response) => {
    const parsed = ScanLabelSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid label image payload. Upload a JPEG, PNG, or WebP image.' });
    }
    try {
      const execution = await gate.run(() =>
        scanRunner(parsed.data.imageBase64, parsed.data.mimeType)
      );
      if (!execution.acquired) {
        res.setHeader('Retry-After', '10');
        return res.status(503).json({
          error: 'Pesticide Label Scanner is currently busy. Please try again in a few seconds.',
        });
      }
      return res.json(execution.value);
    } catch (err: unknown) {
      console.error('Gemini scan-label error:', formatSafeGeminiLogMeta(err));
      const mapped = mapGeminiErrorToHttpResponse(err, 'scan');
      if (mapped.retryAfterSec !== undefined) {
        res.setHeader('Retry-After', String(mapped.retryAfterSec));
      }
      return res.status(mapped.status).json({ error: mapped.error });
    }
  };
}

app.post('/api/ai/chat', rateLimit(25, 60_000), createGeminiChatHandler());

app.post('/api/ai/scan-label', rateLimit(15, 60_000), createGeminiScanLabelHandler());

// ==================== VITE / STATIC SERVER ====================

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AgroShield AI server running at http://0.0.0.0:${PORT}`);
    setTimeout(() => {
      if (mlEngine.getInitStatus().state !== 'uninitialized') return;
      try {
        mlEngine.ensureInitialized();
      } catch (err) {
        console.error('Deferred ML warmup failed:', err);
      }
    }, 100);
  });
}

if (process.env.DISABLE_SERVER_LISTEN !== '1') {
  startServer();
}
