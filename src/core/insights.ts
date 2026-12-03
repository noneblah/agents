import { z } from "zod";

export const LinkedInMetricsSchema = z.object({
  capturedAt: z.string().datetime({ offset: true }),
  impressions: z.number().int().nonnegative().default(0),
  uniqueImpressions: z.number().int().nonnegative().optional(),
  clicks: z.number().int().nonnegative().optional(),
  reactions: z.number().int().nonnegative().default(0),
  comments: z.number().int().nonnegative().default(0),
  reshares: z.number().int().nonnegative().default(0),
  engagementRate: z.number().nonnegative().optional(),
});

export type LinkedInMetrics = z.output<typeof LinkedInMetricsSchema>;

export interface ContentInsights {
  summary: string;
  recommendations: string[];
  signals: Array<{ label: string; value: string }>;
  method: "heuristic-v1";
}

export function buildContentInsights(metrics: LinkedInMetrics): ContentInsights {
  const impressions = metrics.impressions;
  const interactions = metrics.reactions + metrics.comments + metrics.reshares;
  const interactionRate = impressions > 0 ? interactions / impressions : 0;
  const clickRate = impressions > 0 && metrics.clicks !== undefined ? metrics.clicks / impressions : undefined;
  const recommendations: string[] = [];

  if (impressions === 0) {
    recommendations.push("Wait for LinkedIn reporting to populate, then refresh the snapshot before changing the content strategy.");
  } else {
    if (interactionRate < 0.01) recommendations.push("Test a sharper opening that states the reader problem and practical payoff in the first two lines.");
    else recommendations.push("Reuse the core topic and opening pattern, then test a different proof point or format.");
    if (metrics.comments === 0) recommendations.push("End the next post with one specific question that practitioners can answer from experience.");
    if (metrics.reshares === 0) recommendations.push("Add a compact checklist, framework, or diagram that is useful enough to share with a team.");
    if (clickRate !== undefined && clickRate < 0.01) recommendations.push("Align the article headline and CTA more closely with the promise made in the LinkedIn opening.");
    if (clickRate !== undefined && clickRate >= 0.01) recommendations.push("Keep the CTA structure and test the same destination with a new opening hook.");
  }

  return {
    summary: impressions === 0 ? "No reportable reach is available yet." : `${impressions} impressions produced ${interactions} visible interactions${metrics.clicks === undefined ? "." : ` and ${metrics.clicks} clicks.`}`,
    recommendations: [...new Set(recommendations)].slice(0, 4),
    signals: [
      { label: "Impressions", value: String(impressions) },
      { label: "Visible interaction rate", value: `${(interactionRate * 100).toFixed(2)}%` },
      ...(clickRate === undefined ? [] : [{ label: "Click rate", value: `${(clickRate * 100).toFixed(2)}%` }]),
    ],
    method: "heuristic-v1",
  };
}
