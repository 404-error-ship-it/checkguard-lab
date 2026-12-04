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

ChartJS.defaults.color = "#94A3B8";
ChartJS.defaults.borderColor = "#1E2634";
ChartJS.defaults.font.family =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, system-ui, sans-serif';
ChartJS.defaults.plugins.legend.labels.color = "#CBD5E1";
ChartJS.defaults.plugins.title.color = "#F1F5F9";

export const CHART_COLORS = {
  cobalt: "rgba(59, 130, 246, 0.88)",
  teal: "rgba(16, 185, 129, 0.86)",
  amber: "rgba(245, 158, 11, 0.86)",
  crimson: "rgba(239, 68, 68, 0.86)",
  slate: "rgba(148, 163, 184, 0.72)",
};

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
