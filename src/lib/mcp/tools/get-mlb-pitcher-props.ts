import { defineTool, type ToolContext } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser, todayStartIso } from "../supabase";

export default defineTool({
  name: "get_mlb_pitcher_props",
  title: "Get MLB pitcher props",
  description:
    "Return upcoming MLB pitcher strikeout prop lines with market consensus probability, best available over odds and book, average over odds, and book count. Optionally filter by pitcher name.",
  inputSchema: {
    pitcher_name: z
      .string()
      .optional()
      .describe("Optional case-insensitive partial pitcher name to filter by."),
    limit: z
      .number()
      .int()
      .optional()
      .describe("Max rows to return (default 50)."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ pitcher_name, limit }, ctx: ToolContext) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const supabase = supabaseForUser(ctx);
    let query = supabase
      .from("mlb_daily_props")
      .select(
        "pitcher_name, home_team, away_team, commence_time, stat_type, line, market_consensus_prob, best_over_odds, best_over_book, avg_over_odds, book_count",
      )
      .gte("commence_time", todayStartIso())
      .order("commence_time", { ascending: true })
      .limit(Math.min(limit ?? 50, 200));

    if (pitcher_name) query = query.ilike("pitcher_name", `%${pitcher_name}%`);

    const { data, error } = await query;
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data ?? []) }],
      structuredContent: { rows: data ?? [] },
    };
  },
});
