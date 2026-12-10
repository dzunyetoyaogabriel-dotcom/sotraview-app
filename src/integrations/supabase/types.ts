export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      bus_lines: {
        Row: {
          code: string;
          color: string;
          created_at: string;
          fare_fcfa: number;
          first_departure: string;
          headsign: string | null;
          headway_min: number;
          last_departure: string;
          length_km: number | null;
          name: string;
          ref: string | null;
          shape: Json | null;
        };
        Insert: {
          code: string;
          color?: string;
          created_at?: string;
          fare_fcfa?: number;
          first_departure?: string;
          headsign?: string | null;
          headway_min?: number;
          last_departure?: string;
          length_km?: number | null;
          name: string;
          ref?: string | null;
          shape?: Json | null;
        };
        Update: {
          code?: string;
          color?: string;
          created_at?: string;
          fare_fcfa?: number;
          first_departure?: string;
          headsign?: string | null;
          headway_min?: number;
          last_departure?: string;
          length_km?: number | null;
          name?: string;
          ref?: string | null;
          shape?: Json | null;
        };
        Relationships: [];
      };
      bus_positions: {
        Row: {
          along_km: number | null;
          heading: number | null;
          id: number;
          lat: number;
          lng: number;
          next_stop_code: string | null;
          recorded_at: string;
          speed_kmh: number | null;
          vehicle_id: string;
        };
        Insert: {
          along_km?: number | null;
          heading?: number | null;
          id?: number;
          lat: number;
          lng: number;
          next_stop_code?: string | null;
          recorded_at?: string;
          speed_kmh?: number | null;
          vehicle_id: string;
        };
        Update: {
          along_km?: number | null;
          heading?: number | null;
          id?: number;
          lat?: number;
          lng?: number;
          next_stop_code?: string | null;
          recorded_at?: string;
          speed_kmh?: number | null;
          vehicle_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "bus_positions_vehicle_id_fkey";
            columns: ["vehicle_id"];
            isOneToOne: false;
            referencedRelation: "bus_vehicles";
            referencedColumns: ["id"];
          },
        ];
      };
      bus_vehicles: {
        Row: {
          active: boolean;
          created_at: string;
          device_id: string;
          id: string;
          label: string;
          line_code: string;
          simulated: boolean;
        };
        Insert: {
          active?: boolean;
          created_at?: string;
          device_id: string;
          id?: string;
          label: string;
          line_code: string;
          simulated?: boolean;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          device_id?: string;
          id?: string;
          label?: string;
          line_code?: string;
          simulated?: boolean;
        };
        Relationships: [];
      };
      line_stops: {
        Row: {
          along_km: number | null;
          id: string;
          line_code: string;
          minutes_from_start: number;
          position: number;
          stop_code: string;
        };
        Insert: {
          along_km?: number | null;
          id?: string;
          line_code: string;
          minutes_from_start: number;
          position: number;
          stop_code: string;
        };
        Update: {
          along_km?: number | null;
          id?: string;
          line_code?: string;
          minutes_from_start?: number;
          position?: number;
          stop_code?: string;
        };
        Relationships: [
          {
            foreignKeyName: "line_stops_line_code_fkey";
            columns: ["line_code"];
            isOneToOne: false;
            referencedRelation: "bus_lines";
            referencedColumns: ["code"];
          },
          {
            foreignKeyName: "line_stops_stop_code_fkey";
            columns: ["stop_code"];
            isOneToOne: false;
            referencedRelation: "stops";
            referencedColumns: ["code"];
          },
        ];
      };
      stops: {
        Row: {
          code: string;
          created_at: string;
          district: string;
          lat: number;
          lng: number;
          name: string;
        };
        Insert: {
          code: string;
          created_at?: string;
          district: string;
          lat: number;
          lng: number;
          name: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          district?: string;
          lat?: number;
          lng?: number;
          name?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      bus_live: {
        Row: {
          along_km: number | null;
          device_id: string | null;
          heading: number | null;
          label: string | null;
          lat: number | null;
          line_code: string | null;
          lng: number | null;
          next_stop_code: string | null;
          recorded_at: string | null;
          simulated: boolean | null;
          speed_kmh: number | null;
          vehicle_id: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "bus_positions_vehicle_id_fkey";
            columns: ["vehicle_id"];
            isOneToOne: false;
            referencedRelation: "bus_vehicles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
