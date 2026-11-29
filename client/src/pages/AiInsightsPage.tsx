import React, { useEffect, useRef, useState } from 'react';
import { AppShell } from '../components/layout/AppShell';
import { useToast } from '../components/common/Toast';
import {
  Sparkles,
  ShieldCheck,
  RefreshCw,
  Lightbulb,
  AlertCircle,
  BrainCircuit,
  Lock
} from 'lucide-react';
import { insightsApi } from '../services/apiService';
import { InsightItem } from '../types';
import { ResourceStatus } from '../components/common/ResourceStatus';
import { EmptyState } from '../components/common/EmptyState';

const DISCLAIMER =
  'These insights are for informational purposes only and do not constitute professional financial advice.';

const currentMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

export const AiInsightsPage: React.FC = () => {
  const { showToast } = useToast();
  const [insights, setInsights] = useState<InsightItem[]>([]);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const generationInFlight = useRef(false);
  const [selectedMonth, setSelectedMonth] = useState(currentMonth());
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setLoadError(null);
    insightsApi.getInsights()
      .then((items) => {
        if (active) setInsights(items);
      })
      .catch((cause: unknown) => {
        if (active) setLoadError(cause instanceof Error ? cause.message : 'The server request failed.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [retryCount]);

  const handleRegenerate = async () => {
    if (generationInFlight.current) return;
    generationInFlight.current = true;
    setIsRegenerating(true);
    setGenerationError(null);
    try {
      const res = await insightsApi.generateInsights(selectedMonth);
      setInsights((items) => [
        res.insight,
        ...items.filter((item) => item.id !== res.insight.id),
      ]);
      showToast(
        res.insight.source === 'AI'
          ? 'AI spending analysis generated successfully.'
          : 'Rule-based spending analysis generated successfully.',
        'success',
      );
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not generate insights.';
      setGenerationError(message);
      showToast(message, 'error');
    } finally {
      setIsRegenerating(false);
      generationInFlight.current = false;
    }
  };

  return (
    <AppShell>
      {/* Page Header & Regenerate action */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-navy tracking-tight flex items-center gap-2">
            <span>AI Spending Insights</span>
            <Sparkles className="w-6 h-6 text-primary" />
          </h1>
          <p className="text-xs text-navy-muted mt-0.5">
            Personalized algorithmic & OpenAI observations derived strictly from aggregated category figures (FR-30 to FR-33).
          </p>
        </div>

        <ResourceStatus
          isLoading={isLoading}
          error={loadError}
          onRetry={() => setRetryCount((count) => count + 1)}
        />

        <button
          onClick={handleRegenerate}
          disabled={isRegenerating}
          className="px-6 py-2.5 bg-primary hover:bg-primary-hover text-white text-xs font-bold rounded-full shadow-comet-glow flex items-center gap-2 disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${isRegenerating ? 'animate-spin' : ''}`} />
          <span>{isRegenerating ? 'Analyzing Patterns...' : 'Regenerate Insights'}</span>
        </button>
      </div>

      <div className="flex items-center gap-3 bg-white border border-gray-100 rounded-3xl px-4 py-3 shadow-sm">
        <label htmlFor="insight-month" className="text-xs font-bold text-navy">
          Reporting month
        </label>
        <input
          id="insight-month"
          type="month"
          value={selectedMonth}
          onChange={(event) => event.target.value && setSelectedMonth(event.target.value)}
          disabled={isRegenerating}
          className="px-3 py-1.5 bg-[#F8F9FE] border border-gray-200 rounded-full text-xs font-semibold text-navy focus:outline-none disabled:opacity-60"
        />
      </div>

      {/* Mandatory Informational Disclaimer Banner (FR-33) */}
      <div className="p-4 bg-purple-50/70 border border-purple-200/60 rounded-3xl flex items-start gap-3 shadow-sm">
        <div className="w-8 h-8 rounded-full bg-primary text-white flex items-center justify-center flex-shrink-0 mt-0.5">
          <AlertCircle className="w-4 h-4" />
        </div>
        <div className="flex-1 text-xs">
          <span className="font-bold text-navy">Important Disclaimer (FR-33):</span>
          <p className="text-navy/70 mt-0.5">
            {insights[0]?.disclaimer || DISCLAIMER}
          </p>
        </div>
        <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 bg-white rounded-full text-[11px] font-bold text-primary shadow-sm border border-purple-100 flex-shrink-0">
          <Lock className="w-3.5 h-3.5 text-primary" />
          <span>Zero PII Sent (FR-31)</span>
        </div>
      </div>

      {generationError && (
        <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <span className="font-bold">Insight generation failed.</span> {generationError}
        </div>
      )}

      {/* Insights Cards Grid */}
      {!isLoading && !loadError && insights.length === 0 && (
        <EmptyState
          title="No saved insights"
          description="Select a reporting month, then generate your first live financial insight."
          actionLabel={isRegenerating ? 'Generating...' : 'Generate insight'}
          onAction={handleRegenerate}
        />
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {insights.map((item, index) => (
          <div
            key={item.id}
            className={`p-6 sm:p-7 rounded-4xl shadow-comet flex flex-col justify-between transition-all hover:scale-[1.01] ${
              index === 0
                ? 'bg-card-blue/50 border border-blue-100'
                : index === 1
                ? 'bg-card-lavender/50 border border-purple-100'
                : 'bg-white'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="w-10 h-10 rounded-2xl bg-white shadow-sm flex items-center justify-center text-primary">
                  {item.source === 'AI' ? (
                    <BrainCircuit className="w-5 h-5 stroke-[2.2]" />
                  ) : (
                    <Lightbulb className="w-5 h-5 stroke-[2.2] text-amber-500" />
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
                      item.source === 'AI'
                        ? 'bg-primary text-white shadow-comet-glow'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {item.source === 'AI' ? 'OpenAI GPT' : 'Rule Engine (FR-32)'}
                  </span>
                </div>
              </div>

              <p className="text-sm font-semibold text-navy leading-relaxed">
                "{item.text}"
              </p>
            </div>

            <div className="flex items-center justify-between pt-4 mt-4 border-t border-gray-100/80 text-[11px] text-navy-muted">
              <span>Period: {item.period}</span>
              <span>{new Date(item.createdAt).toLocaleDateString()}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Privacy Architecture Guarantee Card (FR-31) */}
      <div className="bg-white rounded-4xl p-6 sm:p-7 shadow-comet flex flex-col sm:flex-row items-center gap-6">
        <div className="w-14 h-14 rounded-3xl bg-emerald-100 text-emerald-600 flex items-center justify-center flex-shrink-0">
          <ShieldCheck className="w-7 h-7 stroke-[2]" />
        </div>
        <div className="flex-1 text-center sm:text-left">
          <h4 className="text-sm font-bold text-navy">
            Zero-PII Privacy Protection Pipeline (SRS FR-31)
          </h4>
          <p className="text-xs text-navy-muted mt-1 leading-relaxed">
            ExpenseAI sends only anonymized aggregate totals and opaque category/budget keys to the AI model. Names, email addresses, transaction descriptions, receipt images, vendor details, and individual records remain in the backend and are never sent externally.
          </p>
        </div>
      </div>
    </AppShell>
  );
};
