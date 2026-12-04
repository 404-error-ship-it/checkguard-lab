import React, { useCallback, useEffect, useState } from "react";
import {
  Award,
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
import { MetricsBenchmarkView } from "@/components/MetricsBenchmarkView";
import { RecommendationView } from "@/components/RecommendationView";
import { AnalyticsView } from "@/components/AnalyticsView";
import GradientASCII from "@/components/GradientASCII";

type LabTab = "inspector" | "simulator" | "benchmark" | "recommend" | "analytics";

const TABS: Array<{ id: LabTab; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: "inspector", label: "Verify & Trace", icon: ShieldCheck },
  { id: "simulator", label: "Simulate & Blind Spots", icon: FlaskConical },
  { id: "benchmark", label: "Metrics & Benchmark", icon: Gauge },
  { id: "recommend", label: "Recommender", icon: Award },
  { id: "analytics", label: "History & Ledger", icon: Database },
];

function BarcodeMark() {
  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect x="0.5" y="0.5" width="31" height="31" rx="6" fill="#14171A" stroke="#14171A" />
      <rect x="6" y="7" width="2" height="18" fill="#F6F5F1" />
      <rect x="10" y="7" width="1.5" height="18" fill="#F6F5F1" />
      <rect x="13.5" y="7" width="3" height="18" fill="#F6F5F1" />
      <rect x="18.5" y="7" width="1.5" height="18" fill="#F6F5F1" />
      <rect x="22" y="7" width="4" height="18" fill="#3B82F6" />
    </svg>
  );
}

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
    <div className="relative min-h-screen bg-[#F6F5F1] text-[#14171A]">
      <div className="pointer-events-none fixed inset-0 z-0" aria-hidden="true">
        <GradientASCII
          colors={["#1d4ed8", "#60a5fa", "#0f766e", "#dbeafe"]}
          shape="horizon"
          characters=" =+xX0S8#@"
          cellSize={18}
          density={0.65}
          glyphOpacity={0.34}
          gradientOpacity={0.38}
          glow={0.05}
          grain={0.04}
          speed={0.6}
          lightMode={true}
        />
      </div>

      {/* Instrument Header */}
      <header className="sticky top-0 z-20 border-b border-[#DCDAD1] bg-white/90 backdrop-blur-sm">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="flex items-center gap-3">
              <BarcodeMark />
              <div>
                <h1 className="text-[16px] font-bold tracking-[-0.02em] text-[#14171A] sm:text-[18px]">
                  CheckGuard — Check-Digit Error Detection Lab
                </h1>
                <p className="text-xs text-[#525860]">
                  Arithmetic verification trace, transcription-error simulation &amp; statistical
                  benchmarking
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="gap-1.5 py-1">
                <Lock className="h-3 w-3 text-[#0F766E]" />
                In-memory · 0 raw numbers stored
              </Badge>
              {!bootLoading && !bootError && (
                <Badge variant="success" className="gap-1.5 py-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#0F766E]" />
                  {algorithms.length} Algorithms Ready
                </Badge>
              )}
            </div>
          </div>

          {/* Primary 5-Workspace Navigation */}
          <nav className="-mb-px flex gap-1 overflow-x-auto" aria-label="Laboratory Workspaces">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={isActive ? "page" : undefined}
                  className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-2.5 text-xs font-semibold transition-colors sm:text-[13px] ${
                    isActive
                      ? "border-[#1D4ED8] text-[#1D4ED8]"
                      : "border-transparent text-[#525860] hover:border-[#C8C5BA] hover:text-[#14171A]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Bench */}
      <main className="relative z-10 mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {bootLoading ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12" aria-busy="true">
            <div className="h-72 animate-pulse rounded-lg border border-[#DCDAD1] bg-white lg:col-span-5" />
            <div className="h-72 animate-pulse rounded-lg border border-[#DCDAD1] bg-white lg:col-span-7" />
          </div>
        ) : bootError ? (
          <div className="mx-auto max-w-lg rounded-lg border border-[#FECACA] bg-white p-6 text-center">
            <h2 className="text-sm font-semibold text-[#B91C1C]">
              Backend Connection Unavailable
            </h2>
            <p className="mt-1.5 text-xs text-[#525860]">{bootError}</p>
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
              <MetricsBenchmarkView
                algorithms={algorithms}
                errorTypes={errorTypes}
                selectedAlgorithm={selectedAlgorithm}
                onSelectAlgorithm={setSelectedAlgorithm}
                refreshToken={refreshToken}
                onExperimentSaved={() => setRefreshToken((n) => n + 1)}
              />
            )}
            {activeTab === "recommend" && (
              <RecommendationView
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
