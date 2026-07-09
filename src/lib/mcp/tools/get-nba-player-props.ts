import { defineTool, type ToolContext } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser, todayStartIso } from "../supabase";

export default defineTool({
  name: "get_nba_player_props",
  title: "Get NBA player props",
  description:
    "Return upcoming NBA player prop lines (points, rebounds, assists, etc.) with the posted line and over/under odds by bookmaker. Optionally filter by player name or stat type.",
  inputSchema: {
    player_name: z
      .string()
      .optional()
      .describe("Optional case-insensitive partial player name to filter by."),
    stat_type: z
      .string()
      .optional()
      .describe("Optional stat type to filter by, e.g. 'points', 'rebounds', 'assists'."),
    limit: z.number().int().optional().describe("Max rows to return (default 50)."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ player_name, stat_type, limit }, ctx: ToolContext) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const supabase = supabaseForUser(ctx);
    let query = supabase
      .from("daily_props")
      .select(
        "player_name, home_team, away_team, commence_time, stat_type, line, over_odds, under_odds, bookmaker",
      )
      .gte("commence_time", todayStartIso())
      .order("commence_time", { ascending: true })
      .limit(Math.min(limit ?? 50, 200));

    if (player_name) query = query.ilike("player_name", `%${player_name}%`);
    if (stat_type) query = query.ilike("stat_type", `%${stat_type}%`);

    const { data, error } = await query;
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data ?? []) }],
      structuredContent: { rows: data ?? [] },
    };
  },
});
