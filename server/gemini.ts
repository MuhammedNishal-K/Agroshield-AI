import { ApiError, GoogleGenAI, Type } from '@google/genai';

export const GEMINI_CHAT_TIMEOUT_MS = 20_000;
export const GEMINI_SCAN_TIMEOUT_MS = 30_000;

export type GeminiErrorCode = 'config' | 'timeout' | 'quota' | 'provider' | 'parse';

export class GeminiServiceError extends Error {
  readonly code: GeminiErrorCode;
  readonly upstreamStatus?: number;

  constructor(code: GeminiErrorCode, message: string, upstreamStatus?: number) {
    super(message);
    this.name = 'GeminiServiceError';
    this.code = code;
    this.upstreamStatus = upstreamStatus;
  }
}

export interface GeminiCallOptions {
  timeoutMs?: number;
  client?: GoogleGenAI;
}

function extractUpstreamStatus(err: unknown): number | undefined {
  if (err instanceof ApiError && typeof err.status === 'number') {
    return err.status;
  }
  if (typeof err === 'object' && err !== null && 'status' in err) {
    const status = (err as { status?: unknown }).status;
    if (typeof status === 'number' && Number.isFinite(status)) {
      return status;
    }
  }
  return undefined;
}

export function classifyGeminiError(err: unknown, timedOut = false): GeminiServiceError {
  if (err instanceof GeminiServiceError) {
    return err;
  }

  const name = err instanceof Error ? err.name : '';
  const rawMessage = err instanceof Error ? err.message : '';
  const upstreamStatus = extractUpstreamStatus(err);

  if (
    timedOut ||
    name === 'TimeoutError' ||
    name === 'AbortError' ||
    /\b(ETIMEDOUT|UND_ERR_HEADERS_TIMEOUT|UND_ERR_BODY_TIMEOUT)\b/i.test(rawMessage)
  ) {
    return new GeminiServiceError('timeout', 'Upstream Gemini request timed out.', 504);
  }

  if (
    upstreamStatus === 429 ||
    /\b(RESOURCE_EXHAUSTED|RATE_LIMIT_EXCEEDED)\b/i.test(rawMessage)
  ) {
    return new GeminiServiceError('quota', 'Upstream Gemini quota or rate limit exceeded.', 429);
  }

  if (
    upstreamStatus === 401 ||
    upstreamStatus === 403 ||
    /\b(API_KEY_INVALID|API key not valid|PERMISSION_DENIED)\b/i.test(rawMessage)
  ) {
    return new GeminiServiceError(
      'config',
      'Upstream Gemini configuration or authentication error.',
      upstreamStatus
    );
  }

  return new GeminiServiceError('provider', 'Upstream Gemini request failed.', upstreamStatus);
}

export function formatSafeGeminiLogMeta(err: unknown): string {
  const classified = classifyGeminiError(err);
  const parts = [`code=${classified.code}`];
  if (typeof classified.upstreamStatus === 'number') {
    parts.push(`upstreamStatus=${classified.upstreamStatus}`);
  }
  return parts.join(' ');
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiServiceError('config', 'Gemini API key is not configured.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function runWithUpstreamTimeout<T>(
  timeoutMs: number,
  operation: (signal: AbortSignal) => Promise<T>
): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      timedOut = true;
      controller.abort(new GeminiServiceError('timeout', 'Upstream Gemini request timed out.', 504));
      reject(new GeminiServiceError('timeout', 'Upstream Gemini request timed out.', 504));
    }, timeoutMs);
  });

  const opPromise = Promise.resolve().then(() => operation(controller.signal));
  // Prevent unhandled rejection if the timeout wins while opPromise rejects later
  opPromise.catch(() => {});

  try {
    return await Promise.race([opPromise, timeoutPromise]);
  } catch (err: unknown) {
    throw classifyGeminiError(err, timedOut || controller.signal.aborted);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English',
  kn: 'Kannada (ಕನ್ನಡ)',
  ml: 'Malayalam (മലയാളം)',
  hi: 'Hindi (हिन्दी)',
  ta: 'Tamil (தமிழ்)',
  te: 'Telugu (తెలుగు)',
};

export interface SafetyChatRequest {
  message: string;
  language?: string;
  history?: { role: 'user' | 'model'; text: string }[];
  simpleMode?: boolean;
}

export async function runSafetyAssistantChat(
  req: SafetyChatRequest,
  options: GeminiCallOptions = {}
): Promise<string> {
  const ai = options.client ?? getGeminiClient();
  const timeoutMs = options.timeoutMs ?? GEMINI_CHAT_TIMEOUT_MS;
  const langName = LANGUAGE_NAMES[req.language || 'en'] || 'English';

  const systemInstruction = [
    'You are the AgroShield AI Educational Pesticide Safety Assistant.',
    `Respond clearly and empathetically in ${langName}.`,
    req.simpleMode
      ? 'Use very simple, short sentences suitable for rural agricultural workers without medical jargon.'
      : 'Use clear, well-structured language suitable for farmers, rural health workers, and researchers.',
    'STRICT SAFETY GUARDRAILS:',
    '1. You MUST NOT diagnose pesticide poisoning, prescribe medications, recommend antidote dosages, or replace a licensed doctor.',
    '2. If the user mentions severe symptoms (unconsciousness, breathing difficulty, seizures, tremors, chest pain, ingestion), IMMEDIATELY instruct them to call emergency services (108 / 112 in India) or go to the nearest hospital with the pesticide container.',
    '3. Never recommend unverified home remedies (such as inducing vomiting with salt water or drinking milk).',
    '4. You are strictly an educational assistant separate from AgroShield AI supervised machine learning risk models.',
    '5. Base guidance on recognized WHO, FAO, and ICMR agricultural chemical safety principles (PPE, ventilation, decontamination with soap and water, safe storage, label reading).',
    'Keep answers concise, practical, and under 220 words unless explaining a multi-step safety protocol.',
  ].join('\n');

  const formattedHistory = (req.history || []).slice(-8).map((m) => ({
    role: m.role,
    parts: [{ text: m.text.slice(0, 1000) }],
  }));

  const response = await runWithUpstreamTimeout(timeoutMs, (signal) =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [
        ...formattedHistory,
        { role: 'user', parts: [{ text: req.message.slice(0, 1500) }] },
      ],
      config: {
        systemInstruction,
        abortSignal: signal,
        httpOptions: {
          timeout: timeoutMs,
        },
      },
    })
  );

  return (
    response.text?.trim() ||
    'I could not generate a response at this moment. Please consult official pesticide safety labels or contact a local healthcare provider.'
  );
}

export interface LabelScanResult {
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
}

const ALLOWED_LABEL_CATEGORIES = new Set<LabelScanResult['suggestedCategory']>([
  'Organophosphates',
  'Carbamates',
  'Pyrethroids',
  'Herbicides',
  'Fungicides',
  'Other / Unknown',
]);

export const LABEL_VERIFICATION_NOTICE =
  'Automated label extraction may contain OCR or classification errors. Always verify the product name, active ingredient, and toxicity band directly against the physical container label before submitting an assessment.';

function sanitizeScanString(value: unknown, fallback: string, maxLength = 300): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLength);
}

function sanitizeScanStringArray(value: unknown, maxItems = 20, maxLength = 300): string[] {
  if (!Array.isArray(value)) return [];
  const items: string[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string') continue;
    const trimmed = entry.trim();
    if (!trimmed) continue;
    items.push(trimmed.slice(0, maxLength));
    if (items.length >= maxItems) break;
  }
  return items;
}

export function normalizeLabelScanResult(rawJson: string): LabelScanResult {
  const trimmed = rawJson.trim();
  if (!trimmed) {
    throw new GeminiServiceError('parse', 'Empty label scan response.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new GeminiServiceError('parse', 'Malformed JSON in label scan response.');
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new GeminiServiceError('parse', 'Unexpected non-object label scan response.');
  }

  const record = parsed as Record<string, unknown>;
  const rawCategory = typeof record.suggestedCategory === 'string' ? record.suggestedCategory.trim() : '';
  const safeCategory: LabelScanResult['suggestedCategory'] = ALLOWED_LABEL_CATEGORIES.has(
    rawCategory as LabelScanResult['suggestedCategory']
  )
    ? (rawCategory as LabelScanResult['suggestedCategory'])
    : 'Other / Unknown';

  return {
    readable: typeof record.readable === 'boolean' ? record.readable : false,
    confidenceNote: sanitizeScanString(
      record.confidenceNote,
      'Label quality could not be confirmed. Verify all fields against the physical container.',
      400
    ),
    productName: sanitizeScanString(record.productName, 'Unreadable / Verify manually', 200),
    activeIngredient: sanitizeScanString(record.activeIngredient, 'Unreadable / Verify manually', 200),
    manufacturer: sanitizeScanString(record.manufacturer, 'Unreadable / Verify manually', 200),
    suggestedCategory: safeCategory,
    hazardSignalWord: sanitizeScanString(record.hazardSignalWord, 'Unknown / Verify label', 120),
    warnings: sanitizeScanStringArray(record.warnings),
    safetyInstructions: sanitizeScanStringArray(record.safetyInstructions),
    extractedRawText: sanitizeScanString(record.extractedRawText, '', 4000),
    verificationNotice: LABEL_VERIFICATION_NOTICE,
  };
}

export async function scanPesticideLabel(
  base64Image: string,
  mimeType: string,
  options: GeminiCallOptions = {}
): Promise<LabelScanResult> {
  const ai = options.client ?? getGeminiClient();
  const timeoutMs = options.timeoutMs ?? GEMINI_SCAN_TIMEOUT_MS;

  const prompt = `Analyze this agricultural pesticide product label image carefully.
Extract all visible label details into the JSON schema.
Classify suggestedCategory strictly as one of:
"Organophosphates", "Carbamates", "Pyrethroids", "Herbicides", "Fungicides", or "Other / Unknown".
If the image is blurry, dark, or does not show a pesticide/chemical label, set readable to false and explain why in confidenceNote.
Do NOT invent active ingredients that are not legible on the label — use "Unreadable / Verify manually" when uncertain.`;

  const response = await runWithUpstreamTimeout(timeoutMs, (signal) =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: base64Image,
            },
          },
          { text: prompt },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        abortSignal: signal,
        httpOptions: {
          timeout: timeoutMs,
        },
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            readable: { type: Type.BOOLEAN },
            confidenceNote: { type: Type.STRING },
            productName: { type: Type.STRING },
            activeIngredient: { type: Type.STRING },
            manufacturer: { type: Type.STRING },
            suggestedCategory: { type: Type.STRING },
            hazardSignalWord: { type: Type.STRING },
            warnings: { type: Type.ARRAY, items: { type: Type.STRING } },
            safetyInstructions: { type: Type.ARRAY, items: { type: Type.STRING } },
            extractedRawText: { type: Type.STRING },
          },
          required: [
            'readable',
            'confidenceNote',
            'productName',
            'activeIngredient',
            'manufacturer',
            'suggestedCategory',
            'hazardSignalWord',
            'warnings',
            'safetyInstructions',
            'extractedRawText',
          ],
        },
      },
    })
  );

  return normalizeLabelScanResult(response.text ?? '');
}
