import React, { useState } from 'react';
import {
  Camera,
  Upload,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  ClipboardPlus,
  Image as ImageIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../contexts/AppContext';
import type { LabelScanOutput } from '../types/app';

const SAMPLE_IMAGE_URL = '/src/assets/images/pesticide_label_sample_1796467051823.jpg';

export function PesticideScannerPage() {
  const { setDraft, setActiveModule } = useApp();
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<LabelScanOutput | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [history, setHistory] = useState<LabelScanOutput[]>([]);

  const processBase64 = async (base64: string, mimeType: 'image/jpeg' | 'image/png' | 'image/webp') => {
    setScanning(true);
    setErrorMsg('');
    setResult(null);
    try {
      const res = await fetch('/api/ai/scan-label', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: base64, mimeType }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not scan pesticide label.');
      const stamped: LabelScanOutput = { ...data, scannedAt: new Date().toISOString() };
      setResult(stamped);
      setHistory((prev) => [stamped, ...prev].slice(0, 6));
      if (!stamped.readable) {
        toast.warning('Label was partially unreadable. Please verify or retake in brighter lighting.');
      } else {
        toast.success('Label details extracted. Verify carefully before auto-filling.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Label scan service error.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setScanning(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error('Please upload a JPEG, PNG, or WebP photograph of the pesticide label.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image exceeds 5 MB. Please crop or capture a smaller photo.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setPreviewUrl(dataUrl);
      const base64 = dataUrl.split(',')[1] || '';
      processBase64(base64, file.type as 'image/jpeg' | 'image/png' | 'image/webp');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleScanSample = async () => {
    try {
      const resp = await fetch(SAMPLE_IMAGE_URL);
      const blob = await resp.blob();
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        setPreviewUrl(dataUrl);
        const base64 = dataUrl.split(',')[1] || '';
        processBase64(base64, 'image/jpeg');
      };
      reader.readAsDataURL(blob);
    } catch {
      toast.error('Could not load sample bottle image.');
    }
  };

  const applyToAssessment = () => {
    if (!result) return;
    setDraft((prev) => ({
      ...prev,
      pesticideName: result.productName !== 'Unreadable / Verify manually' ? result.productName : prev.pesticideName,
      activeIngredient:
        result.activeIngredient !== 'Unreadable / Verify manually'
          ? result.activeIngredient
          : prev.activeIngredient,
      pesticideCategory: result.suggestedCategory,
    }));
    toast.success('Verified label fields pre-filled into the Risk Assessment Wizard.');
    setActiveModule('new_assessment');
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Server-Side Gemini Vision OCR · Strictly Educational Extraction (Verify Before Use)
        </p>
        <h2 className="text-2xl font-bold tracking-tight mt-1">Intelligent Pesticide Label Scanner</h2>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Capture & Preview */}
        <div className="lg:col-span-5 p-6 rounded-2xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 space-y-4">
          <div className="aspect-[4/3] rounded-xl overflow-hidden border border-dashed border-slate-300 dark:border-emerald-900 bg-[#F8FAF9] dark:bg-[#0B1712] flex items-center justify-center">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="Uploaded pesticide product label preview"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            ) : (
              <div className="text-center p-6 space-y-2">
                <ImageIcon className="w-8 h-8 mx-auto text-slate-400" />
                <p className="text-xs text-slate-500">
                  Upload or capture a clear photo of the pesticide bottle or sachet label in good daylight.
                </p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0D3B2A] hover:bg-[#14533C] dark:bg-emerald-600 rounded-lg cursor-pointer">
              <Upload className="w-4 h-4" />
              <span>Upload Photo</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFileChange} className="hidden" />
            </label>
            <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-emerald-900 hover:border-emerald-600 cursor-pointer">
              <Camera className="w-4 h-4" />
              <span>Use Camera</span>
              <input type="file" accept="image/*" capture="environment" onChange={handleFileChange} className="hidden" />
            </label>
          </div>

          <button
            type="button"
            disabled={scanning}
            onClick={handleScanSample}
            className="w-full py-2 text-xs font-medium text-emerald-800 dark:text-emerald-400 hover:underline cursor-pointer"
          >
            Test scanner with reference sample container image
          </button>

          {scanning && (
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Extracting chemical name, active ingredient, and safety warnings...</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-200">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Right Extracted Output */}
        <div className="lg:col-span-7 space-y-6">
          <div className="p-6 rounded-2xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 space-y-5">
            <h3 className="text-base font-bold">Extracted Label Information</h3>

            {!result ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Scan a pesticide label to automatically identify product names, active ingredients,
                hazard signal words, and protective equipment warnings. You will always review and
                confirm extracted text before it fills the Risk Assessment form.
              </p>
            ) : (
              <>
                <div className="p-3.5 rounded-xl border border-amber-300 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>{result.verificationNotice}</span>
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="p-3.5 rounded-xl bg-[#F8FAF9] dark:bg-[#0B1712]">
                    <dt className="text-slate-400">Product Name</dt>
                    <dd className="font-bold text-sm mt-0.5">{result.productName}</dd>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#F8FAF9] dark:bg-[#0B1712]">
                    <dt className="text-slate-400">Active Ingredient</dt>
                    <dd className="font-bold text-sm mt-0.5">{result.activeIngredient}</dd>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#F8FAF9] dark:bg-[#0B1712]">
                    <dt className="text-slate-400">Suggested Chemical Category</dt>
                    <dd className="font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5">
                      {result.suggestedCategory}
                    </dd>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#F8FAF9] dark:bg-[#0B1712]">
                    <dt className="text-slate-400">Manufacturer / Signal Word</dt>
                    <dd className="font-medium mt-0.5">
                      {result.manufacturer} · <strong className="text-red-700 dark:text-red-400">{result.hazardSignalWord}</strong>
                    </dd>
                  </div>
                </dl>

                {result.warnings.length > 0 && (
                  <div className="space-y-1.5 text-xs">
                    <div className="font-semibold text-red-700 dark:text-red-400">Hazard Warnings</div>
                    {result.warnings.map((w, i) => (
                      <div key={i} className="text-slate-600 dark:text-slate-300">• {w}</div>
                    ))}
                  </div>
                )}

                {result.safetyInstructions.length > 0 && (
                  <div className="space-y-1.5 text-xs">
                    <div className="font-semibold text-emerald-700 dark:text-emerald-400">Safety Instructions</div>
                    {result.safetyInstructions.map((s, i) => (
                      <div key={i} className="text-slate-600 dark:text-slate-300">• {s}</div>
                    ))}
                  </div>
                )}

                <div className="pt-2 border-t border-slate-100 dark:border-emerald-950 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{result.confidenceNote}</span>
                  </div>
                  <button
                    type="button"
                    onClick={applyToAssessment}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0D3B2A] hover:bg-[#14533C] dark:bg-emerald-600 rounded-lg cursor-pointer"
                  >
                    <ClipboardPlus className="w-4 h-4" />
                    <span>Confirm &amp; Fill Assessment Form</span>
                  </button>
                </div>
              </>
            )}
          </div>

          {history.length > 0 && (
            <div className="p-5 rounded-2xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 space-y-2.5">
              <h4 className="text-xs font-bold">Session Scan History</h4>
              <div className="divide-y divide-slate-100 dark:divide-emerald-950/60 text-xs">
                {history.map((h, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setResult(h)}
                    className="w-full py-2 flex justify-between text-left hover:text-emerald-700 cursor-pointer"
                  >
                    <span className="font-medium">{h.productName} ({h.activeIngredient})</span>
                    <span className="text-slate-400">{h.suggestedCategory}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
