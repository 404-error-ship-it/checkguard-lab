import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Title,
  Tooltip,
} from "chart.js";

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend, Title);

ChartJS.defaults.color = "#475569";
ChartJS.defaults.borderColor = "rgba(15, 23, 42, 0.08)";
ChartJS.defaults.plugins.legend.labels.color = "#334155";
ChartJS.defaults.plugins.title.color = "#0f172a";

export function formatPct(rate: number, decimals = 2): string {
  return `${(rate * 100).toFixed(decimals)}%`;
}

export function formatErrorTypeLabel(key: string, map?: Record<string, string>): string {
  if (map && map[key]) return map[key];
  return key
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
