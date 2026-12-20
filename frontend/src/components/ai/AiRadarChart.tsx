import {
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
} from "recharts";
import type { ScoreBreakdown } from "../../services/ai-recommendation.service";
import { activePerformanceAxes } from "./matching-settings";
type Dataset = {
  name: string;
  scores: ScoreBreakdown;
  color: string;
  fillColor?: string;
};
export function AiRadarChart({
  scores,
  size = 180,
  color = "#B88E4F",
  fillColor = "rgba(197,155,88,.22)",
  showLabels = true,
  expanded = false,
  className = "",
}: {
  scores: ScoreBreakdown;
  size?: number;
  color?: string;
  fillColor?: string;
  showLabels?: boolean;
  expanded?: boolean;
  className?: string;
}) {
  return (
    <MultiAiRadarChart
      datasets={[{ name: "Điểm tiêu chí", scores, color, fillColor }]}
      size={size}
      expanded={expanded}
      showLabels={showLabels}
      className={className}
    />
  );
}
export function MultiAiRadarChart({
  datasets,
  size = 280,
  showLabels = true,
  expanded = false,
  className = "",
}: {
  axisLabels?: string[];
  datasets: Dataset[];
  size?: number;
  showLabels?: boolean;
  expanded?: boolean;
  className?: string;
}) {
  const data = activePerformanceAxes.map((axis) => ({
    axis: axis.label,
    ...Object.fromEntries(
      datasets.map((item, i) => [
        `v${i}`,
        Math.max(0, Math.min(100, item.scores[axis.axis] || 0)),
      ]),
    ),
  }));
  return (
    <div
      className={`min-w-0 w-full ${className}`}
      role="img"
      aria-label="Biểu đồ tiêu chí đối sánh CTV"
      style={{ height: Math.max(size, 230) }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart
          data={data}
          outerRadius={expanded ? "84%" : "60%"}
          margin={{ top: 20, right: 24, bottom: 20, left: 24 }}
        >
          <PolarGrid stroke="#EAE4D7" />
          {showLabels && (
            <PolarAngleAxis
              dataKey="axis"
              tick={{ fill: "#7D715E", fontSize: expanded ? 13 : 10 }}
            />
          )}
          <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
          {datasets.map((item, i) => (
            <Radar
              key={item.name + i}
              name={item.name}
              dataKey={`v${i}`}
              stroke={item.color}
              fill={item.fillColor || item.color}
              strokeWidth={expanded ? 2 : 1}
              fillOpacity={expanded ? 0.8 : 0.18}
              isAnimationActive={false}
            />
          ))}
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}
