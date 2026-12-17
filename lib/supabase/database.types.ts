// Ručno usklađeno s supabase/migrations/0001_init.sql.
// Nakon promjene sheme regeneriraj: npx supabase gen types typescript --project-id <id> > lib/supabase/database.types.ts

export type MatchStatus = "in_progress" | "finished";
export type MatchPhase = "attack" | "defend";
export type MoveOutcomeEnum = "gain" | "goal" | "miss" | "counter_stopped" | "conceded";
export type LeagueStatus = "forming" | "active" | "finished";
export type AbsenceRuleEnum = "strict" | "lenient";
export type ReportStatus = "pending" | "approved" | "rejected";

type Table<Row, Required extends keyof Row> = {
  Row: Row;
  Insert: Pick<Row, Required> & Partial<Omit<Row, Required>>;
  Update: Partial<Row>;
  Relationships: [];
};

export type ProfileRow = {
  id: string;
  display_name: string;
  avatar_url: string | null;
  is_admin: boolean;
  created_at: string;
};

export type CategoryRow = {
  id: string;
  day: string;
  slot: number;
  prompt: string;
  created_at: string;
};

export type CategoryAnswerRow = {
  id: string;
  category_id: string;
  label: string;
  keys: string[];
  prior_share: number | null;
};

export type MatchRow = {
  id: string;
  user_id: string;
  day: string;
  status: MatchStatus;
  half: number;
  slot: number;
  ball: number;
  phase: MatchPhase;
  goals_for: number;
  goals_against: number;
  created_at: string;
  finished_at: string | null;
};

export type MoveRow = {
  id: string;
  match_id: string;
  category_id: string;
  slot: number;
  served_at: string;
  answered_at: string | null;
  raw_answer: string | null;
  answer_id: string | null;
  share: number | null;
  meters: number;
  outcome: MoveOutcomeEnum | null;
};

export type LeagueRow = {
  id: string;
  name: string;
  code: string;
  owner_id: string;
  absence_rule: AbsenceRuleEnum;
  status: LeagueStatus;
  season_start: string | null;
  season_end: string | null;
  created_at: string;
};

export type LeagueMemberRow = {
  league_id: string;
  user_id: string;
  joined_at: string;
  seen_at: string;
};

export type FixtureRow = {
  id: string;
  league_id: string;
  day: string;
  round: number;
  home_id: string;
  away_id: string | null;
};

export type AnswerReportRow = {
  id: string;
  user_id: string;
  match_id: string;
  category_id: string;
  slot: number;
  raw_answer: string;
  normalized: string;
  note: string | null;
  status: ReportStatus;
  answer_id: string | null;
  reviewer_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
};

export type LeagueSeasonRow = {
  league_id: string;
  number: number;
  start_day: string;
  end_day: string;
  champion_id: string | null;
  champion_points: number | null;
  created_at: string;
};

export type PushSubscriptionRow = {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  created_at: string;
  last_sent_on: string | null;
  last_rescue_on: string | null;
};

export type LeagueMessageRow = {
  id: string;
  league_id: string;
  user_id: string;
  body: string;
  spoiler: boolean;
  created_at: string;
};

export type FixtureReactionRow = {
  fixture_id: string;
  user_id: string;
  emoji: string;
  created_at: string;
};

export type Database = {
  public: {
    Tables: {
      profiles: Table<ProfileRow, "id" | "display_name">;
      categories: Table<CategoryRow, "day" | "slot" | "prompt">;
      category_answers: Table<CategoryAnswerRow, "category_id" | "label" | "keys">;
      matches: Table<MatchRow, "user_id" | "day">;
      moves: Table<MoveRow, "match_id" | "category_id" | "slot">;
      leagues: Table<LeagueRow, "name" | "code" | "owner_id">;
      league_members: Table<LeagueMemberRow, "league_id" | "user_id">;
      fixtures: Table<FixtureRow, "league_id" | "day" | "round" | "home_id">;
      league_seasons: Table<LeagueSeasonRow, "league_id" | "number" | "start_day" | "end_day">;
      push_subscriptions: Table<PushSubscriptionRow, "user_id" | "endpoint" | "p256dh" | "auth">;
      league_messages: Table<LeagueMessageRow, "league_id" | "user_id" | "body">;
      fixture_reactions: Table<FixtureReactionRow, "fixture_id" | "user_id" | "emoji">;
      answer_reports: Table<
        AnswerReportRow,
        "user_id" | "match_id" | "category_id" | "slot" | "raw_answer" | "normalized"
      >;
    };
    Views: { [_ in never]: never };
    Functions: {
      day_benchmarks: {
        Args: { p_from: string; p_to: string };
        Returns: { day: string; goals_for: number; goals_against: number; sample: number }[];
      };
      admin_league_overview: {
        Args: { p_today: string; p_from: string };
        Returns: {
          id: string;
          name: string;
          code: string;
          owner_name: string;
          status: string;
          absence_rule: string;
          season_start: string | null;
          season_end: string | null;
          created_at: string;
          members: number;
          played_today: number;
          last_match_day: string | null;
          last_message_at: string | null;
          messages: number;
        }[];
      };
      league_unread: {
        Args: { p_user: string };
        Returns: { league_id: string; messages: number; reactions: number }[];
      };
      day_leaderboard: {
        Args: { p_day: string; p_user: string; p_limit?: number };
        Returns: {
          place: number;
          user_id: string;
          display_name: string;
          avatar_url: string | null;
          goals_for: number;
          goals_against: number;
          meters: number;
          time_ms: number;
          players: number;
        }[];
      };
      record_move: {
        Args: {
          p_match_id: string;
          p_slot: number;
          p_raw_answer: string | null;
          p_answer_id: string | null;
          p_share: number | null;
          p_meters: number;
          p_outcome: MoveOutcomeEnum;
          p_half: number;
          p_next_slot: number;
          p_ball: number;
          p_phase: MatchPhase;
          p_goals_for: number;
          p_goals_against: number;
          p_finished: boolean;
        };
        Returns: boolean;
      };
      day_goal_diffs: {
        Args: { p_day: string };
        Returns: { goal_diff: number; players: number }[];
      };
      day_answer_counts: {
        Args: { p_day: string };
        Returns: { category_id: string; answer_id: string; players: number }[];
      };
      apply_rescore: {
        Args: {
          p_match_id: string;
          p_moves: { slot: number; answer_id: string | null; share: number | null; meters: number; outcome: MoveOutcomeEnum }[];
          p_drop_slots: number[];
          p_goals_for: number;
          p_goals_against: number;
        };
        Returns: undefined;
      };
      reschedule_league: {
        Args: {
          p_league_id: string;
          p_from: string;
          p_fixtures: { day: string; round: number; home_id: string; away_id: string | null }[];
          p_season_end: string;
        };
        Returns: undefined;
      };
      promote_reserve_set: {
        Args: { p_day: string };
        Returns: boolean;
      };
      is_league_member: {
        Args: { p_league_id: string };
        Returns: boolean;
      };
    };
    Enums: {
      match_status: MatchStatus;
      match_phase: MatchPhase;
      move_outcome: MoveOutcomeEnum;
      league_status: LeagueStatus;
      absence_rule: AbsenceRuleEnum;
      report_status: ReportStatus;
    };
    CompositeTypes: { [_ in never]: never };
  };
};
