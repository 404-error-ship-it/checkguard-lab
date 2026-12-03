import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Award,
  BarChart3,
  Database,
  FlaskConical,
  Gauge,
  Lock,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import "@/lib/chart";
import { AlgorithmInfo, ErrorTypeInfo, api } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { InspectorView } from "@/components/InspectorView";
import { SimulatorView } from "@/components/SimulatorView";
import { BenchmarkView } from "@/components/BenchmarkView";
import { AnalyticsView } from "@/components/AnalyticsView";
import { RecommendationView } from "@/components/RecommendationView";
import { MetricsView } from "@/components/MetricsView";

type LabTab =
  | "inspector"
  | "simulator"
  | "benchmark"
  | "recommend"
  | "metrics"
  | "analytics";

const TABS: Array<{ id: LabTab; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: "inspector", label: "Inspector & Calculator", icon: ShieldCheck },
  { id: "simulator", label: "Simulator & Blind Spots", icon: FlaskConical },
  { id: "benchmark", label: "Bulk Benchmark", icon: BarChart3 },
  { id: "recommend", label: "Recommender", icon: Award },
  { id: "metrics", label: "Confidence & Metrics", icon: Gauge },
  { id: "analytics", label: "History & Analytics", icon: Database },
];

export function App() {
  const [activeTab, setActiveTab] = useState<LabTab>("inspector");
  const [algorithms, setAlgorithms] = useState<AlgorithmInfo[]>([]);
  const [errorTypes, setErrorTypes] = useState<ErrorTypeInfo[]>([]);
  const [selectedAlgorithm, setSelectedAlgorithm] = useState<string>("luhn");
  const [handoffNumber, setHandoffNumber] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<number>(0);

  const [bootLoading, setBootLoading] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);

  const loadMetadata = useCallback(async () => {
    setBootLoading(true);
    setBootError(null);
    try {
      const data = await api.getAlgorithms();
      setAlgorithms(data.algorithms);
      setErrorTypes(data.error_types);
      if (data.algorithms.length > 0) {
        setSelectedAlgorithm((prev) =>
          data.algorithms.some((a) => a.key === prev) ? prev : data.algorithms[0].key
        );
      }
    } catch (err) {
      setBootError(
        err instanceof Error
          ? err.message
          : "Unable to reach the FastAPI backend at /api/v1"
      );
    } finally {
      setBootLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  const handleSendToSimulator = (algo: string, number: string) => {
    setSelectedAlgorithm(algo);
    setHandoffNumber(number);
    setActiveTab("simulator");
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors">
      {/* Top Laboratory Bar */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3 py-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm">
                <Activity className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                  Check-Digit Error Detection Lab
                </h1>
                <p className="text-xs text-slate-500">
                  Interactive arithmetic trace, transcription-error simulator &amp; Mod-10 benchmark
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="gap-1.5 py-1 text-[11px] text-slate-600">
                <Lock className="h-3 w-3 text-emerald-600" />
                Zero raw-number persistence
              </Badge>
              {!bootLoading && !bootError && (
                <Badge variant="success" className="gap-1.5 py-1 text-[11px]">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                  {algorithms.length} Algorithms Ready
                </Badge>
              )}
            </div>
          </div>

          {/* Navigation Tabs */}
          <nav className="-mb-px flex gap-1 overflow-x-auto" aria-label="Laboratory Views">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-2.5 text-xs font-semibold transition-colors sm:text-sm ${
                    isActive
                      ? "border-blue-600 text-blue-600"
                      : "border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {bootLoading ? (
          <div className="flex min-h-[320px] items-center justify-center rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center gap-2.5 text-sm text-slate-500">
              <RefreshCw className="h-4 w-4 animate-spin text-blue-600" />
              Loading algorithm registry from backend...
            </div>
          </div>
        ) : bootError ? (
          <div className="mx-auto max-w-lg rounded-xl border border-rose-200 bg-white p-6 text-center shadow-sm">
            <h2 className="text-sm font-semibold text-rose-700">
              Backend Connection Unavailable
            </h2>
            <p className="mt-1.5 text-xs text-slate-600">{bootError}</p>
            <p className="mt-2 font-mono text-[11px] text-slate-500">
              Start FastAPI: uvicorn app.main:app --reload --port 8000
            </p>
            <Button onClick={loadMetadata} size="sm" className="mt-4">
              <RefreshCw className="h-3.5 w-3.5" />
              Retry Connection
            </Button>
          </div>
        ) : (
          <>
            {activeTab === "inspector" && (
              <InspectorView
                algorithms={algorithms}
                selectedAlgorithm={selectedAlgorithm}
                onSelectAlgorithm={setSelectedAlgorithm}
                onSendToSimulator={handleSendToSimulator}
              />
            )}
            {activeTab === "simulator" && (
              <SimulatorView
                algorithms={algorithms}
                errorTypes={errorTypes}
                selectedAlgorithm={selectedAlgorithm}
                onSelectAlgorithm={setSelectedAlgorithm}
                initialNumber={handoffNumber}
              />
            )}
            {activeTab === "benchmark" && (
              <BenchmarkView
                algorithms={algorithms}
                errorTypes={errorTypes}
                selectedAlgorithm={selectedAlgorithm}
                onSelectAlgorithm={setSelectedAlgorithm}
                onExperimentSaved={() => setRefreshToken((n) => n + 1)}
              />
            )}
            {activeTab === "recommend" && (
              <RecommendationView
                onExperimentSaved={() => setRefreshToken((n) => n + 1)}
              />
            )}
            {activeTab === "metrics" && (
              <MetricsView
                algorithms={algorithms}
                selectedAlgorithm={selectedAlgorithm}
                onSelectAlgorithm={setSelectedAlgorithm}
                refreshToken={refreshToken}
                onExperimentSaved={() => setRefreshToken((n) => n + 1)}
              />
            )}
            {activeTab === "analytics" && (
              <AnalyticsView
                algorithms={algorithms}
                errorTypes={errorTypes}
                refreshToken={refreshToken}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}

export default App;
