import React from 'react';
import { Sparkles, AlertTriangle, CheckCircle, Info, RefreshCw } from 'lucide-react';

export default function AIAnalysisCard({ analysis, loading, onRecheck }) {
  if (loading) {
    return (
      <div className="p-5 bg-blue-50/50 border border-blue-200 rounded-xl text-center">
        <Sparkles className="w-6 h-6 text-blue-600 animate-spin mx-auto mb-2" />
        <h4 className="text-sm font-semibold text-blue-900">
          Checking originality...
        </h4>
      </div>
    );
  }

  if (!analysis) return null;

  const {
    similarityScore = 0,
    riskLevel = 'LOW',
    similarProjects = [],
    matchingAreas = [],
    reasoning = '',
    improvementSuggestions = [],
  } = analysis;

  const isHighRisk = riskLevel === 'HIGH' || similarityScore >= 70;
  const isMedRisk = riskLevel === 'MEDIUM' || (similarityScore >= 40 && similarityScore < 70);

  return (
    <div
      className={`p-5 rounded-xl border ${
        isHighRisk
          ? 'bg-rose-50/60 border-rose-200'
          : isMedRisk
          ? 'bg-amber-50/60 border-amber-200'
          : 'bg-emerald-50/60 border-emerald-200'
      } shadow-xs space-y-4`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3 border-gray-200/60">
        <div className="flex items-center gap-3">
          <div
            className={`p-2 rounded-lg ${
              isHighRisk ? 'bg-rose-100 text-rose-700' : isMedRisk ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
            }`}
          >
            {isHighRisk ? (
              <AlertTriangle className="w-5 h-5" />
            ) : isMedRisk ? (
              <Info className="w-5 h-5" />
            ) : (
              <CheckCircle className="w-5 h-5" />
            )}
          </div>
          <div>
            <h4 className="text-sm font-bold text-gray-900 flex items-center gap-2">
              Originality Check
              <span className="text-xs font-semibold px-2 py-0.5 rounded bg-white/80 border border-gray-300 font-mono">
                {similarityScore}% Similarity
              </span>
            </h4>
            <p className="text-xs text-gray-600">
              Risk: <strong className="uppercase">{riskLevel}</strong>
            </p>
          </div>
        </div>

        {onRecheck && (
          <button
            type="button"
            onClick={onRecheck}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 shadow-2xs"
          >
            <RefreshCw className="w-3.5 h-3.5 text-gray-500" />
            Recheck
          </button>
        )}
      </div>

      {isHighRisk && (
        <div className="p-3 bg-rose-100 border border-rose-300 rounded-lg text-xs text-rose-900 font-medium">
          High similarity detected. Consider refining scope or methodology.
        </div>
      )}

      {reasoning && (
        <div className="bg-white p-4 rounded-lg border border-gray-200 text-xs">
          <div className="font-bold uppercase tracking-wider text-gray-500 mb-1">Summary</div>
          <p className="text-gray-800 leading-relaxed">{reasoning}</p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {similarProjects.length > 0 && (
          <div className="bg-white p-3.5 rounded-lg border border-gray-200 text-xs">
            <div className="font-bold text-gray-700 mb-1.5">Similar Projects (Past &amp; Live)</div>
            <ul className="list-disc pl-4 space-y-1 text-gray-800">
              {similarProjects.map((title, idx) => (
                <li key={idx} className="font-medium text-slate-800">
                  {title}
                </li>
              ))}
            </ul>
          </div>
        )}

        {matchingAreas.length > 0 && (
          <div className="bg-white p-3.5 rounded-lg border border-gray-200 text-xs">
            <div className="font-bold text-gray-700 mb-1.5">Overlap Areas</div>
            <ul className="list-disc pl-4 space-y-1 text-gray-800">
              {matchingAreas.map((area, idx) => (
                <li key={idx}>{area}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {improvementSuggestions.length > 0 && (
        <div className="bg-white p-4 rounded-lg border border-gray-200 text-xs">
          <div className="font-bold uppercase tracking-wider text-blue-700 mb-2 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            Suggestions
          </div>
          <ul className="space-y-1.5 text-gray-800">
            {improvementSuggestions.map((sug, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="font-bold text-blue-600 shrink-0">{idx + 1}.</span>
                <span>{sug}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
