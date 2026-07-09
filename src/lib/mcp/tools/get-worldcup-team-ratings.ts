import { defineTool, type ToolContext } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "get_worldcup_team_ratings",
  title: "Get World Cup team ratings",
  description:
    "Return the model's attack and defense strength ratings for World Cup teams, used by the Dixon-Coles match simulation engine. Optionally filter by team name.",
  inputSchema: {
    team: z
      .string()
      .optional()
      .describe("Optional case-insensitive partial team name to filter by."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ team }, ctx: ToolContext) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const supabase = supabaseForUser(ctx);
    let query = supabase
      .from("worldcup_teams")
      .select("team, attack, defense, matches_used, in_world_cup")
      .order("attack", { ascending: false });

    if (team) query = query.ilike("team", `%${team}%`);

    const { data, error } = await query;
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data ?? []) }],
      structuredContent: { rows: data ?? [] },
    };
  },
});
