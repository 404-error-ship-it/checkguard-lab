import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import "@/lib/chart";
import { AlgorithmInfo, ErrorTypeInfo, api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { InspectorView } from "@/components/InspectorView";
import { SimulatorView } from "@/components/SimulatorView";
import { MetricsBenchmarkView } from "@/components/MetricsBenchmarkView";
import { RecommendationView } from "@/components/RecommendationView";

type LabTab = "verify" | "simulate" | "benchmark" | "recommend";

const TABS: Array<{ id: LabTab; label: string }> = [
  { id: "verify", label: "Verify" },
  { id: "simulate", label: "Simulate" },
  { id: "benchmark", label: "Benchmark" },
  { id: "recommend", label: "Recommend" },
];

export function App() {
  const [activeTab, setActiveTab] = useState<LabTab>("verify");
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
          : "Unable to connect to the CheckGuard backend API."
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
    setActiveTab("simulate");
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#111827]">
      <header className="border-b border-neutral-200 bg-white">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6">
          <div className="py-3.5">
            <h1 className="text-base font-semibold tracking-tight text-neutral-900">
              CheckGuard
            </h1>
          </div>

          <nav className="-mb-px flex gap-1" aria-label="Primary workspaces">
            {TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={isActive ? "page" : undefined}
                  className={`border-b-2 px-3 py-3.5 text-[13px] font-medium transition-colors ${
                    isActive
                      ? "border-neutral-900 text-neutral-900"
                      : "border-transparent text-neutral-500 hover:text-neutral-900"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        {bootLoading ? (
          <div className="h-44 animate-pulse rounded-xl border border-neutral-200 bg-white" />
        ) : bootError ? (
          <div className="rounded-xl border border-rose-200 bg-white p-6 text-center">
            <p className="text-sm font-medium text-rose-700">{bootError}</p>
            <Button onClick={loadMetadata} size="sm" className="mt-4">
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </Button>
          </div>
        ) : (
          <>
            {activeTab === "verify" && (
              <InspectorView
                algorithms={algorithms}
                selectedAlgorithm={selectedAlgorithm}
                onSelectAlgorithm={setSelectedAlgorithm}
                onSendToSimulator={handleSendToSimulator}
              />
            )}
            {activeTab === "simulate" && (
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
          </>
        )}
      </main>

      <footer className="mx-auto max-w-4xl px-4 pb-8 text-center text-[11px] text-neutral-400 sm:px-6">
        Check-Digit Error Detection Lab · Submitted numbers are processed in memory and never
        logged or stored.
      </footer>
    </div>
  );
}

export default App;
