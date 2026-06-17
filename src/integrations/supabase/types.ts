export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      daily_exclusions: {
        Row: {
          created_at: string
          created_by: string | null
          exclusion_date: string
          id: string
          player_name: string
          reason: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          exclusion_date?: string
          id?: string
          player_name: string
          reason?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          exclusion_date?: string
          id?: string
          player_name?: string
          reason?: string | null
        }
        Relationships: []
      }
      daily_props: {
        Row: {
          away_team: string
          bookmaker: string | null
          commence_time: string
          created_at: string
          event_id: string
          fetched_at: string
          home_team: string
          id: string
          line: number | null
          over_odds: number | null
          player_name: string | null
          prop_type: string
          spread: number | null
          stat_type: string | null
          total: number | null
          under_odds: number | null
        }
        Insert: {
          away_team: string
          bookmaker?: string | null
          commence_time: string
          created_at?: string
          event_id: string
          fetched_at?: string
          home_team: string
          id?: string
          line?: number | null
          over_odds?: number | null
          player_name?: string | null
          prop_type?: string
          spread?: number | null
          stat_type?: string | null
          total?: number | null
          under_odds?: number | null
        }
        Update: {
          away_team?: string
          bookmaker?: string | null
          commence_time?: string
          created_at?: string
          event_id?: string
          fetched_at?: string
          home_team?: string
          id?: string
          line?: number | null
          over_odds?: number | null
          player_name?: string | null
          prop_type?: string
          spread?: number | null
          stat_type?: string | null
          total?: number | null
          under_odds?: number | null
        }
        Relationships: []
      }
      daily_results: {
        Row: {
          created_at: string
          file_path: string
          id: string
          result_date: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          file_path: string
          id?: string
          result_date?: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          file_path?: string
          id?: string
          result_date?: string
          uploaded_by?: string | null
        }
        Relationships: []
      }
      game_data: {
        Row: {
          created_at: string
          data: Json
          id: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          data: Json
          id?: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          data?: Json
          id?: string
          uploaded_by?: string | null
        }
        Relationships: []
      }
      injury_reports: {
        Row: {
          created_at: string
          created_by: string | null
          game_date: string
          id: string
          notes: string | null
          player_name: string
          status: string
          team: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          game_date?: string
          id?: string
          notes?: string | null
          player_name: string
          status?: string
          team: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          game_date?: string
          id?: string
          notes?: string | null
          player_name?: string
          status?: string
          team?: string
        }
        Relationships: []
      }
      mlb_alt_hit_odds: {
        Row: {
          away_team: string
          bookmaker: string | null
          commence_time: string | null
          event_id: string
          fetched_at: string
          home_team: string
          id: string
          line: number
          over_odds: number | null
          player_name: string
        }
        Insert: {
          away_team: string
          bookmaker?: string | null
          commence_time?: string | null
          event_id: string
          fetched_at?: string
          home_team: string
          id?: string
          line: number
          over_odds?: number | null
          player_name: string
        }
        Update: {
          away_team?: string
          bookmaker?: string | null
          commence_time?: string | null
          event_id?: string
          fetched_at?: string
          home_team?: string
          id?: string
          line?: number
          over_odds?: number | null
          player_name?: string
        }
        Relationships: []
      }
      mlb_batter_data: {
        Row: {
          created_at: string
          data: Json
          fetched_at: string
          id: string
        }
        Insert: {
          created_at?: string
          data: Json
          fetched_at?: string
          id?: string
        }
        Update: {
          created_at?: string
          data?: Json
          fetched_at?: string
          id?: string
        }
        Relationships: []
      }
      mlb_batter_game_logs: {
        Row: {
          created_at: string
          data: Json
          id: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          data: Json
          id?: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          data?: Json
          id?: string
          uploaded_by?: string | null
        }
        Relationships: []
      }
      mlb_daily_props: {
        Row: {
          avg_over_odds: number | null
          away_team: string
          best_over_book: string | null
          best_over_odds: number | null
          book_count: number
          book_odds: Json | null
          bookmaker: string | null
          commence_time: string
          created_at: string
          event_id: string
          fetched_at: string
          home_team: string
          id: string
          line: number | null
          market_consensus_prob: number | null
          over_odds: number | null
          pitcher_name: string | null
          prop_type: string
          stat_type: string | null
          under_odds: number | null
        }
        Insert: {
          avg_over_odds?: number | null
          away_team: string
          best_over_book?: string | null
          best_over_odds?: number | null
          book_count?: number
          book_odds?: Json | null
          bookmaker?: string | null
          commence_time: string
          created_at?: string
          event_id: string
          fetched_at?: string
          home_team: string
          id?: string
          line?: number | null
          market_consensus_prob?: number | null
          over_odds?: number | null
          pitcher_name?: string | null
          prop_type?: string
          stat_type?: string | null
          under_odds?: number | null
        }
        Update: {
          avg_over_odds?: number | null
          away_team?: string
          best_over_book?: string | null
          best_over_odds?: number | null
          book_count?: number
          book_odds?: Json | null
          bookmaker?: string | null
          commence_time?: string
          created_at?: string
          event_id?: string
          fetched_at?: string
          home_team?: string
          id?: string
          line?: number | null
          market_consensus_prob?: number | null
          over_odds?: number | null
          pitcher_name?: string | null
          prop_type?: string
          stat_type?: string | null
          under_odds?: number | null
        }
        Relationships: []
      }
      mlb_game_logs: {
        Row: {
          created_at: string
          data: Json
          id: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          data: Json
          id?: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          data?: Json
          id?: string
          uploaded_by?: string | null
        }
        Relationships: []
      }
      mlb_game_weather: {
        Row: {
          fetched_at: string
          game_date: string
          home_team: string
          humidity: number | null
          id: string
          is_dome: boolean
          temp_f: number | null
        }
        Insert: {
          fetched_at?: string
          game_date: string
          home_team: string
          humidity?: number | null
          id?: string
          is_dome?: boolean
          temp_f?: number | null
        }
        Update: {
          fetched_at?: string
          game_date?: string
          home_team?: string
          humidity?: number | null
          id?: string
          is_dome?: boolean
          temp_f?: number | null
        }
        Relationships: []
      }
      mlb_lineup_data: {
        Row: {
          created_at: string
          data: Json
          fetched_at: string
          id: string
        }
        Insert: {
          created_at?: string
          data: Json
          fetched_at?: string
          id?: string
        }
        Update: {
          created_at?: string
          data?: Json
          fetched_at?: string
          id?: string
        }
        Relationships: []
      }
      mlb_pick_log: {
        Row: {
          actual_value: number | null
          confidence: string | null
          created_at: string
          created_by: string | null
          direction: string
          edge: number | null
          game_label: string | null
          graded_at: string | null
          id: string
          line: number
          opponent: string | null
          over_odds: number | null
          pick_date: string
          player_name: string
          player_type: string
          projected: number | null
          result: string | null
          stat_type: string
          team: string | null
          under_odds: number | null
          win_prob: number | null
        }
        Insert: {
          actual_value?: number | null
          confidence?: string | null
          created_at?: string
          created_by?: string | null
          direction: string
          edge?: number | null
          game_label?: string | null
          graded_at?: string | null
          id?: string
          line: number
          opponent?: string | null
          over_odds?: number | null
          pick_date?: string
          player_name: string
          player_type: string
          projected?: number | null
          result?: string | null
          stat_type: string
          team?: string | null
          under_odds?: number | null
          win_prob?: number | null
        }
        Update: {
          actual_value?: number | null
          confidence?: string | null
          created_at?: string
          created_by?: string | null
          direction?: string
          edge?: number | null
          game_label?: string | null
          graded_at?: string | null
          id?: string
          line?: number
          opponent?: string | null
          over_odds?: number | null
          pick_date?: string
          player_name?: string
          player_type?: string
          projected?: number | null
          result?: string | null
          stat_type?: string
          team?: string | null
          under_odds?: number | null
          win_prob?: number | null
        }
        Relationships: []
      }
      mlb_pitcher_data: {
        Row: {
          created_at: string
          data: Json
          id: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          data: Json
          id?: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          data?: Json
          id?: string
          uploaded_by?: string | null
        }
        Relationships: []
      }
      mlb_pitcher_statcast: {
        Row: {
          created_at: string
          data: Json
          id: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          data: Json
          id?: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          data?: Json
          id?: string
          uploaded_by?: string | null
        }
        Relationships: []
      }
      mlb_statcast_data: {
        Row: {
          created_at: string
          data: Json
          id: string
          uploaded_by: string | null
          validated: boolean
        }
        Insert: {
          created_at?: string
          data: Json
          id?: string
          uploaded_by?: string | null
          validated?: boolean
        }
        Update: {
          created_at?: string
          data?: Json
          id?: string
          uploaded_by?: string | null
          validated?: boolean
        }
        Relationships: []
      }
      mlb_team_batting: {
        Row: {
          created_at: string
          data: Json
          id: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          data: Json
          id?: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          data?: Json
          id?: string
          uploaded_by?: string | null
        }
        Relationships: []
      }
      ncaab_daily_odds: {
        Row: {
          away_ml: number | null
          away_team: string
          bookmaker: string | null
          commence_time: string
          created_at: string
          event_id: string
          fetched_at: string
          home_ml: number | null
          home_team: string
          id: string
          spread_away: number | null
          spread_home: number | null
          total: number | null
        }
        Insert: {
          away_ml?: number | null
          away_team: string
          bookmaker?: string | null
          commence_time: string
          created_at?: string
          event_id: string
          fetched_at?: string
          home_ml?: number | null
          home_team: string
          id?: string
          spread_away?: number | null
          spread_home?: number | null
          total?: number | null
        }
        Update: {
          away_ml?: number | null
          away_team?: string
          bookmaker?: string | null
          commence_time?: string
          created_at?: string
          event_id?: string
          fetched_at?: string
          home_ml?: number | null
          home_team?: string
          id?: string
          spread_away?: number | null
          spread_home?: number | null
          total?: number | null
        }
        Relationships: []
      }
      ncaab_data: {
        Row: {
          created_at: string
          data: Json
          id: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          data: Json
          id?: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          data?: Json
          id?: string
          uploaded_by?: string | null
        }
        Relationships: []
      }
      referral_sources: {
        Row: {
          created_at: string
          id: string
          source: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          source: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          source?: string
          user_id?: string
        }
        Relationships: []
      }
      season_exclusions: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          player_name: string
          reason: string | null
          team: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          player_name: string
          reason?: string | null
          team: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          player_name?: string
          reason?: string | null
          team?: string
        }
        Relationships: []
      }
      simulation_usage: {
        Row: {
          bonus_sims: number
          created_at: string
          id: string
          mlb_sim_count: number
          ncaab_sim_count: number
          sim_count: number
          usage_date: string
          user_id: string
        }
        Insert: {
          bonus_sims?: number
          created_at?: string
          id?: string
          mlb_sim_count?: number
          ncaab_sim_count?: number
          sim_count?: number
          usage_date?: string
          user_id: string
        }
        Update: {
          bonus_sims?: number
          created_at?: string
          id?: string
          mlb_sim_count?: number
          ncaab_sim_count?: number
          sim_count?: number
          usage_date?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_subscriptions: {
        Row: {
          current_period_end: string | null
          id: string
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          subscription_tier: string
          updated_at: string
          user_id: string
        }
        Insert: {
          current_period_end?: string | null
          id?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          subscription_tier?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          current_period_end?: string | null
          id?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          subscription_tier?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      worldcup_match_settings: {
        Row: {
          created_at: string
          event_id: string
          host_advantage: boolean
          id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          event_id: string
          host_advantage?: boolean
          id?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          event_id?: string
          host_advantage?: boolean
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      worldcup_odds: {
        Row: {
          away_decimal: number | null
          away_team: string
          bookmaker: string | null
          btts_no_decimal: number | null
          btts_yes_decimal: number | null
          commence_time: string
          created_at: string
          draw_decimal: number | null
          event_id: string
          fetched_at: string
          home_decimal: number | null
          home_team: string
          id: string
          over_decimal: number | null
          total_point: number | null
          under_decimal: number | null
        }
        Insert: {
          away_decimal?: number | null
          away_team: string
          bookmaker?: string | null
          btts_no_decimal?: number | null
          btts_yes_decimal?: number | null
          commence_time: string
          created_at?: string
          draw_decimal?: number | null
          event_id: string
          fetched_at?: string
          home_decimal?: number | null
          home_team: string
          id?: string
          over_decimal?: number | null
          total_point?: number | null
          under_decimal?: number | null
        }
        Update: {
          away_decimal?: number | null
          away_team?: string
          bookmaker?: string | null
          btts_no_decimal?: number | null
          btts_yes_decimal?: number | null
          commence_time?: string
          created_at?: string
          draw_decimal?: number | null
          event_id?: string
          fetched_at?: string
          home_decimal?: number | null
          home_team?: string
          id?: string
          over_decimal?: number | null
          total_point?: number | null
          under_decimal?: number | null
        }
        Relationships: []
      }
      worldcup_teams: {
        Row: {
          attack: number | null
          created_at: string
          defense: number | null
          id: string
          in_world_cup: boolean
          matches_used: number | null
          team: string
        }
        Insert: {
          attack?: number | null
          created_at?: string
          defense?: number | null
          id?: string
          in_world_cup?: boolean
          matches_used?: number | null
          team: string
        }
        Update: {
          attack?: number | null
          created_at?: string
          defense?: number | null
          id?: string
          in_world_cup?: boolean
          matches_used?: number | null
          team?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      increment_mlb_sim_count: { Args: never; Returns: number }
      increment_nba_sim_count: { Args: never; Returns: number }
      increment_ncaab_sim_count: { Args: never; Returns: number }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "moderator", "user"],
    },
  },
} as const
