import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Auth check
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims(token);
    if (claimsError || !claimsData?.claims) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { reportText } = await req.json();
    if (!reportText || typeof reportText !== "string" || reportText.trim().length < 20) {
      return new Response(JSON.stringify({ error: "Please paste a valid injury report" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      throw new Error("LOVABLE_API_KEY is not configured");
    }

    const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          {
            role: "system",
            content: `You are a data extraction assistant. Extract all players with status "Out" or "Doubtful" from the NBA injury report text provided. 

Return ONLY a JSON array. Each object must have:
- player_name: full player name (e.g. "Joel Embiid")
- team: full NBA team name (e.g. "Philadelphia 76ers")  
- status: either "OUT" or "DOUBTFUL" depending on their listed status
- notes: the reason/injury description (e.g. "Left Knee; Injury Management")

Rules:
- ONLY include players explicitly marked as "Out" or "Doubtful". 
- Skip players listed as "Questionable", "Probable", "Game Time Decision", "GTD", "Available", or any status other than "Out" or "Doubtful".
- Use standard full NBA team names (e.g. "Los Angeles Lakers", not "LAL" or "Lakers").
- Return an empty array [] if no OUT or DOUBTFUL players are found.
- Do NOT include any markdown formatting, code fences, or explanation. Return ONLY the raw JSON array.`,
          },
          {
            role: "user",
            content: reportText,
          },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "extract_injuries",
              description: "Extract OUT players from the NBA injury report",
              parameters: {
                type: "object",
                properties: {
                  players: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        player_name: { type: "string" },
                        team: { type: "string" },
                        status: { type: "string", enum: ["OUT", "DOUBTFUL"] },
                        notes: { type: "string" },
                      },
                      required: ["player_name", "team", "status", "notes"],
                      additionalProperties: false,
                    },
                  },
                },
                required: ["players"],
                additionalProperties: false,
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "extract_injuries" } },
      }),
    });

    if (!aiResponse.ok) {
      if (aiResponse.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limit exceeded, please try again later." }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (aiResponse.status === 402) {
        return new Response(JSON.stringify({ error: "AI credits exhausted. Please add credits." }), {
          status: 402,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const errText = await aiResponse.text();
      console.error("AI gateway error:", aiResponse.status, errText);
      throw new Error("AI gateway error");
    }

    const aiData = await aiResponse.json();
    const toolCall = aiData.choices?.[0]?.message?.tool_calls?.[0];
    if (!toolCall) {
      throw new Error("No tool call in AI response");
    }

    const parsed = JSON.parse(toolCall.function.arguments);
    const players = (parsed.players || []).map((p: any) => ({
      player_name: p.player_name,
      team: p.team,
      status: p.status || "OUT",
      notes: p.notes || null,
    }));

    return new Response(JSON.stringify({ players }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("parse-injury-report error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
