import { defineTool, type ToolContext } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "get_worldcup_odds",
  title: "Get World Cup 2026 odds",
  description:
    "Return upcoming World Cup 2026 match odds: home/draw/away decimal prices, and over/under totals where posted. Optionally filter by team name.",
  inputSchema: {
    team: z
      .string()
      .optional()
      .describe("Optional case-insensitive partial team name to filter by (home or away)."),
    limit: z.number().int().optional().describe("Max rows to return (default 50)."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ team, limit }, ctx: ToolContext) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const supabase = supabaseForUser(ctx);
    let query = supabase
      .from("worldcup_odds")
      .select(
        "home_team, away_team, commence_time, bookmaker, home_decimal, draw_decimal, away_decimal, over_decimal, under_decimal, total_point, btts_yes_decimal, btts_no_decimal",
      )
      .order("commence_time", { ascending: true })
      .limit(Math.min(limit ?? 50, 200));

    if (team) query = query.or(`home_team.ilike.%${team}%,away_team.ilike.%${team}%`);

    const { data, error } = await query;
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data ?? []) }],
      structuredContent: { rows: data ?? [] },
    };
  },
});
