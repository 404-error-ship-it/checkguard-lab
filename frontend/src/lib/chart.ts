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

ChartJS.defaults.color = "#525860";
ChartJS.defaults.borderColor = "#ECEAE3";
ChartJS.defaults.font.family =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, system-ui, sans-serif';
ChartJS.defaults.plugins.legend.labels.color = "#3D4249";
ChartJS.defaults.plugins.title.color = "#14171A";

export const CHART_COLORS = {
  cobalt: "rgba(29, 78, 216, 0.88)",
  teal: "rgba(15, 118, 110, 0.88)",
  amber: "rgba(180, 83, 9, 0.85)",
  crimson: "rgba(185, 28, 28, 0.85)",
  slate: "rgba(82, 88, 96, 0.78)",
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
