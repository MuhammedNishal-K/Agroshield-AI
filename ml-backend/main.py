"""
AgroShield AI — FastAPI Machine Learning & Explainable AI Backend
Run locally in VS Code:
  cd ml-backend
  pip install -r requirements.txt
  python train_pipeline.py
  uvicorn main:app --reload --port 8000
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

import joblib
import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from train_pipeline import ARTIFACTS_DIR, FEATURE_COLUMNS, RISK_LABELS, train_and_evaluate

try:
    import shap
    HAS_SHAP = True
except ImportError:
    HAS_SHAP = False

app = FastAPI(
    title="AgroShield AI — Supervised ML Backend",
    description="Supervised machine learning prediction, SHAP explainability, and model evaluation API for pesticide poisoning risk assessment.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)

SEVERE_SYMPTOMS = {
    "loss of consciousness",
    "breathing difficulty",
    "confusion",
    "tremors",
    "excessive salivation",
}
CHOLINERGIC_SYMPTOMS = {
    "excessive salivation",
    "excessive sweating",
    "blurred vision",
    "vomiting",
    "muscle weakness",
    "breathing difficulty",
    "tremors",
    "abdominal pain",
}


class PredictRequest(BaseModel):
    age: float = Field(..., ge=1, le=120)
    experienceYears: float = Field(..., ge=0, le=90)
    pesticideCategory: Literal[
        "Organophosphates",
        "Carbamates",
        "Pyrethroids",
        "Herbicides",
        "Fungicides",
        "Other / Unknown",
    ]
    exposureDurationHours: float = Field(..., ge=0, le=500)
    exposureFrequency: Literal["First time", "Occasional", "Weekly", "Daily"]
    hoursSinceExposure: float = Field(..., ge=0, le=720)
    routes: list[str] = Field(default_factory=list, max_length=10)
    ppeUsed: list[str] = Field(default_factory=list, max_length=10)
    enclosedEnvironment: bool = False
    accidentalSpill: bool = False
    symptoms: list[str] = Field(default_factory=list, max_length=25)
    symptomSeverity: Literal["Mild", "Moderate", "Severe"] = "Mild"


def _ensure_artifacts():
    model_file = ARTIFACTS_DIR / "active_model.joblib"
    metrics_file = ARTIFACTS_DIR / "model_metrics.json"
    if not model_file.exists() or not metrics_file.exists():
        train_and_evaluate()
    return joblib.load(model_file), json.loads(metrics_file.read_text())


@app.get("/api/health")
def health():
    _, meta = _ensure_artifacts()
    return {
        "status": "healthy",
        "activeAlgorithm": meta["activeAlgorithm"],
        "isSyntheticDataset": meta["isSyntheticDataset"],
        "shapAvailable": HAS_SHAP,
    }


@app.get("/api/ml/metrics")
def get_metrics():
    _, meta = _ensure_artifacts()
    return meta


@app.post("/api/ml/train")
def trigger_retrain():
    return train_and_evaluate()


@app.post("/api/ml/predict")
def predict(req: PredictRequest):
    try:
        pipe, meta = _ensure_artifacts()
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Model artifacts unavailable: {exc}")

    freq_map = {"First time": 1, "Occasional": 2, "Weekly": 3, "Daily": 4}
    sev_map = {"Mild": 1, "Moderate": 2, "Severe": 3}
    routes_lower = [r.lower() for r in req.routes]
    sym_lower = [s.lower() for s in req.symptoms]

    row = {
        "age": req.age,
        "experience_years": req.experienceYears,
        "cat_organophosphate": int(req.pesticideCategory == "Organophosphates"),
        "cat_carbamate": int(req.pesticideCategory == "Carbamates"),
        "cat_pyrethroid": int(req.pesticideCategory in {"Pyrethroids", "Herbicides"}),
        "exposure_duration_hours": req.exposureDurationHours,
        "exposure_frequency_score": freq_map[req.exposureFrequency],
        "hours_since_exposure": req.hoursSinceExposure,
        "route_inhalation": int(any("inhal" in r for r in routes_lower)),
        "route_ingestion": int(any("ingest" in r for r in routes_lower)),
        "route_skin_eye": int(any("skin" in r or "eye" in r for r in routes_lower)),
        "ppe_protection_score": min(4, len(req.ppeUsed)),
        "enclosed_or_spill": int(req.enclosedEnvironment or req.accidentalSpill),
        "symptom_count": len(req.symptoms),
        "cholinergic_symptom_count": sum(1 for s in sym_lower if s in CHOLINERGIC_SYMPTOMS),
        "respiratory_neuro_flag": int(any(s in SEVERE_SYMPTOMS for s in sym_lower)),
        "symptom_severity_level": sev_map[req.symptomSeverity],
    }

    df = pd.DataFrame([row], columns=FEATURE_COLUMNS)
    probs = pipe.predict_proba(df)[0]
    pred_idx = int(np.argmax(probs))

    emergency_reasons = [
        f"Severe symptom reported: {s}" for s in req.symptoms if s.lower() in SEVERE_SYMPTOMS
    ]
    if any("ingest" in r for r in routes_lower):
        emergency_reasons.append("Oral ingestion exposure requires urgent clinical evaluation")
    if req.symptomSeverity == "Severe":
        emergency_reasons.append("Severe symptom intensity selected")

    # SHAP explanation if TreeExplainer is compatible, else normalized feature delta
    shap_contribs = []
    clf = pipe.named_steps["clf"]
    if HAS_SHAP and hasattr(clf, "estimators_"):
        x_trans = pipe.named_steps["preprocess"].transform(df)
        explainer = shap.TreeExplainer(clf)
        sv = explainer.shap_values(x_trans)
        class_sv = sv[2][0] if isinstance(sv, list) else sv[0, :, 2]
        for col, val in zip(FEATURE_COLUMNS, class_sv):
            c_val = round(float(val), 4)
            shap_contribs.append(
                {
                    "featureKey": col,
                    "featureLabel": col.replace("_", " ").title(),
                    "featureValue": str(row[col]),
                    "contribution": c_val,
                    "direction": "increases_risk" if c_val > 0.005 else "decreases_risk" if c_val < -0.005 else "neutral",
                    "plainExplanation": f"{col.replace('_', ' ').title()} shifted the model high-risk log-odds by {c_val:+.3f}.",
                }
            )

    return {
        "predictedRisk": RISK_LABELS[pred_idx],
        "probabilities": {
            "Low": round(float(probs[0]), 4),
            "Moderate": round(float(probs[1]), 4),
            "High": round(float(probs[2]), 4),
        },
        "baseExpectedHighRisk": 0.18,
        "modelName": meta["activeAlgorithm"].replace("_", " ").title(),
        "algorithmId": meta["activeAlgorithm"],
        "modelVersion": f"{meta['activeAlgorithm']}_py_v1.0",
        "datasetSource": "Python Scikit-learn Synthetic Demonstration Cohort",
        "isSyntheticModel": meta["isSyntheticDataset"],
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "emergencyWarning": {
            "triggered": len(emergency_reasons) > 0,
            "reasons": emergency_reasons,
            "guidance": (
                "URGENT: Seek emergency medical care immediately (Call 108 / 112). Bring the pesticide container."
                if emergency_reasons
                else "Monitor for delayed symptom progression over 24–48 hours and seek care if symptoms worsen."
            ),
        },
        "shapContributions": sorted(shap_contribs, key=lambda d: abs(d["contribution"]), reverse=True),
        "humanSummary": f"Scikit-learn {meta['activeAlgorithm']} classified this profile as {RISK_LABELS[pred_idx]} Risk.",
        "modelLimitations": [
            "Trained on a synthetic academic demonstration dataset — NOT clinically validated.",
            "A Low-risk classification does not prove poisoning is absent.",
        ],
    }
