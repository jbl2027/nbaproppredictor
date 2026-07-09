import { auth, defineMcp } from "@lovable.dev/mcp-js";
import getMlbPitcherProps from "./tools/get-mlb-pitcher-props";
import getNbaPlayerProps from "./tools/get-nba-player-props";
import getWorldCupOdds from "./tools/get-worldcup-odds";
import getWorldCupTeamRatings from "./tools/get-worldcup-team-ratings";

// Issuer must be the direct Supabase host, derived from the project ref (a
// build-time literal). Never from SUPABASE_URL, which is a proxy on Lovable Cloud.
const projectRef = import.meta.env.VITE_SUPABASE_PROJECT_ID ?? "project-ref-unset";

export default defineMcp({
  name: "prop-predictor-mcp",
  title: "Prop Predictor MCP",
  version: "0.1.0",
  instructions:
    "Sports analytics tools for Prop Predictor. Query upcoming MLB pitcher strikeout props (with market consensus and best odds), NBA player props, World Cup 2026 match odds, and World Cup team strength ratings. All tools are read-only and act as the signed-in user.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
  }),
  tools: [
    getMlbPitcherProps,
    getNbaPlayerProps,
    getWorldCupOdds,
    getWorldCupTeamRatings,
  ],
});
