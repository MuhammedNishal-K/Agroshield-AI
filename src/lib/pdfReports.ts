import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { AssessmentRecord } from '../types/app';
import type { ModelEvaluationMetrics } from '../../server/ml/types';

export function downloadAssessmentPdf(assessment: AssessmentRecord) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Brand Header Band
  doc.setFillColor(13, 59, 42);
  doc.rect(0, 0, pageWidth, 82, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('AgroShield AI', 40, 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Intelligent Pesticide Poisoning Risk Assessment Report', 40, 54);
  doc.text(`Ref: ${assessment.assessmentRef}  |  Generated: ${new Date().toLocaleString()}`, 40, 68);

  let y = 104;

  // Risk Banner
  const riskColor: [number, number, number] =
    assessment.predictedRisk === 'High'
      ? [220, 38, 38]
      : assessment.predictedRisk === 'Moderate'
        ? [217, 119, 6]
        : [22, 163, 74];

  doc.setFillColor(245, 248, 246);
  doc.setDrawColor(...riskColor);
  doc.setLineWidth(1.2);
  doc.roundedRect(40, y, pageWidth - 80, 56, 6, 6, 'FD');
  doc.setTextColor(...riskColor);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(`Predicted Classification: ${assessment.predictedRisk.toUpperCase()} RISK`, 56, y + 24);
  doc.setTextColor(51, 65, 85);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const probsText = `Probabilities — Low: ${((assessment.lowRiskProbability ?? 0) * 100).toFixed(1)}%  |  Moderate: ${((assessment.moderateRiskProbability ?? 0) * 100).toFixed(1)}%  |  High: ${((assessment.highRiskProbability ?? 0) * 100).toFixed(1)}%`;
  doc.text(probsText, 56, y + 42);
  y += 76;

  // Patient & Exposure Details Table
  autoTable(doc, {
    startY: y,
    head: [['Assessment Field', 'Recorded Value']],
    body: [
      ['Patient / Worker Code', assessment.patientCode || 'Anonymous Screening'],
      ['Patient Name', assessment.patientName || 'Not provided'],
      ['Demographics', `${assessment.age ?? 'N/A'} yrs · ${assessment.gender ?? 'N/A'} · ${assessment.district ?? 'N/A'}, ${assessment.state ?? 'N/A'}`],
      ['Pesticide Product & Active Ingredient', `${assessment.pesticideName || 'Unspecified'} (${assessment.activeIngredient || 'Unknown active ingredient'})`],
      ['Chemical Category', assessment.pesticideCategory],
      ['Exposure Duration & Frequency', `${assessment.exposureDurationHours ?? 0} hrs · ${assessment.exposureFrequency || 'N/A'}`],
      ['Exposure Routes', (assessment.exposureRoutes || []).join(', ') || 'None specified'],
      ['Protective Equipment (PPE)', (assessment.ppeUsed || []).join(', ') || 'None reported'],
      ['Reported Symptoms', (assessment.symptoms || []).join(', ') || 'None reported'],
      ['Symptom Severity Grade', assessment.symptomSeverity || 'Mild'],
      ['Emergency Triage Flag', assessment.emergencyTriggered ? 'TRIGGERED — URGENT MEDICAL CARE ADVISED' : 'Not triggered'],
      ['ML Model & Version', `${assessment.modelName} (${assessment.modelVersion})${assessment.isSyntheticModel ? ' [Synthetic Demo Cohort]' : ''}`],
    ],
    theme: 'grid',
    headStyles: { fillColor: [13, 59, 42], textColor: 255, fontSize: 9.5 },
    bodyStyles: { fontSize: 9, textColor: [30, 41, 59] },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 190 } },
    margin: { left: 40, right: 40 },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 480;
  y = finalY + 20;

  // SHAP Top Contributors if present
  const shapFactors = assessment.payloadSummary?.prediction?.shapContributions?.slice(0, 6) ?? [];
  if (shapFactors.length > 0) {
    autoTable(doc, {
      startY: y,
      head: [['Explainable AI Factor', 'Observed Value', 'Model Shift', 'Direction']],
      body: shapFactors.map((f) => [
        f.featureLabel,
        f.featureValue,
        `${f.contribution >= 0 ? '+' : ''}${(f.contribution * 100).toFixed(1)} pts`,
        f.direction === 'increases_risk' ? 'Increases risk' : f.direction === 'decreases_risk' ? 'Reduces risk' : 'Neutral',
      ]),
      theme: 'striped',
      headStyles: { fillColor: [20, 83, 45], textColor: 255, fontSize: 9 },
      bodyStyles: { fontSize: 8.5 },
      margin: { left: 40, right: 40 },
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 18;
  }

  if (assessment.doctorNotes) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text('Healthcare Professional Observations:', 40, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    const wrapped = doc.splitTextToSize(assessment.doctorNotes, pageWidth - 80);
    doc.text(wrapped, 40, y + 14);
    y += 14 + wrapped.length * 12 + 12;
  }

  // Mandatory Medical Disclaimer Box
  if (y > 720) {
    doc.addPage();
    y = 50;
  }
  doc.setFillColor(254, 243, 199);
  doc.setDrawColor(217, 119, 6);
  doc.roundedRect(40, y, pageWidth - 80, 64, 4, 4, 'FD');
  doc.setTextColor(120, 53, 15);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('MEDICAL & ACADEMIC DISCLAIMER', 52, y + 16);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  const disclaimer =
    'AgroShield AI is an academic supervised machine learning decision-support prototype and is NOT a clinically validated diagnostic system. Model probabilities reflect statistical associations rather than confirmed medical certainty. A Low-risk result never proves poisoning is absent. Seek immediate licensed medical attention for any acute or worsening symptoms (India Emergency: 108 / 112).';
  doc.text(doc.splitTextToSize(disclaimer, pageWidth - 104), 52, y + 30);

  doc.save(`AgroShield_Report_${assessment.assessmentRef}.pdf`);
}

export function downloadModelEvaluationPdf(models: ModelEvaluationMetrics[]) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'landscape' });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(13, 59, 42);
  doc.rect(0, 0, pageWidth, 68, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('AgroShield AI — Supervised ML Model Evaluation Report', 36, 32);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Generated: ${new Date().toLocaleString()}  |  Dataset: ${models[0]?.datasetName || 'N/A'}`, 36, 50);

  autoTable(doc, {
    startY: 86,
    head: [
      [
        'Algorithm',
        'Version',
        'Accuracy',
        'High-Risk Sensitivity',
        'Specificity',
        'Macro F1',
        'ROC-AUC (High)',
        '5-Fold CV Acc',
        'Train Time',
        'Status',
      ],
    ],
    body: models.map((m) => [
      m.modelName,
      m.version,
      `${(m.accuracy * 100).toFixed(1)}%`,
      `${(m.highRiskSensitivity * 100).toFixed(1)}%`,
      `${(m.highRiskSpecificity * 100).toFixed(1)}%`,
      `${(m.macroF1 * 100).toFixed(1)}%`,
      m.rocAucHighRisk.toFixed(3),
      `${(m.cvMeanAccuracy * 100).toFixed(1)}% ± ${(m.cvStdAccuracy * 100).toFixed(1)}%`,
      `${m.trainingDurationMs} ms`,
      m.isActive ? 'ACTIVE' : 'Standby',
    ]),
    theme: 'grid',
    headStyles: { fillColor: [13, 59, 42], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5 },
    margin: { left: 36, right: 36 },
  });

  const endY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 360) + 20;
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Note: Synthetic demonstration dataset metrics demonstrate leakage-free supervised learning methodology and do not establish clinical diagnostic validation.',
    36,
    endY
  );

  doc.save('AgroShield_ML_Evaluation_Report.pdf');
}

export function downloadCsvFile(filename: string, rows: Record<string, string | number | boolean | undefined>[]) {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const lines = [
    headers.join(','),
    ...rows.map((r) =>
      headers
        .map((h) => {
          const val = r[h] ?? '';
          const s = String(val).replace(/"/g, '""');
          return s.includes(',') || s.includes('\n') ? `"${s}"` : s;
        })
        .join(',')
    ),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
