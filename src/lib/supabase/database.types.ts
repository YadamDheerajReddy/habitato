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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      announcements: {
        Row: {
          author_id: string | null
          body: string
          community_id: string
          created_at: string
          expires_at: string | null
          id: string
          issue_id: string | null
          location_id: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body: string
          community_id: string
          created_at?: string
          expires_at?: string | null
          id?: string
          issue_id?: string | null
          location_id?: string | null
          title: string
        }
        Update: {
          author_id?: string | null
          body?: string
          community_id?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          issue_id?: string | null
          location_id?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcements_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "announcements_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "announcements_community_id_location_id_fkey"
            columns: ["community_id", "location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["community_id", "id"]
          },
          {
            foreignKeyName: "announcements_issue_id_fkey"
            columns: ["issue_id"]
            isOneToOne: false
            referencedRelation: "issues"
            referencedColumns: ["id"]
          },
        ]
      }
      attachments: {
        Row: {
          bytes: number
          created_at: string
          height: number
          id: string
          issue_id: string
          kind: Database["public"]["Enums"]["attachment_kind"]
          mime: string
          storage_path: string
          thumb_path: string
          width: number
        }
        ComputedFields: never
        Insert: {
          bytes: number
          created_at?: string
          height: number
          id?: string
          issue_id: string
          kind: Database["public"]["Enums"]["attachment_kind"]
          mime: string
          storage_path: string
          thumb_path: string
          width: number
        }
        Update: {
          bytes?: number
          created_at?: string
          height?: number
          id?: string
          issue_id?: string
          kind?: Database["public"]["Enums"]["attachment_kind"]
          mime?: string
          storage_path?: string
          thumb_path?: string
          width?: number
        }
        Relationships: [
          {
            foreignKeyName: "attachments_issue_id_fkey"
            columns: ["issue_id"]
            isOneToOne: false
            referencedRelation: "issues"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          community_id: string
          created_at: string
          default_assignee_id: string | null
          default_priority: Database["public"]["Enums"]["issue_priority"]
          icon: string
          id: string
          is_active: boolean
          is_sensitive: boolean
          key: string
          name: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          community_id: string
          created_at?: string
          default_assignee_id?: string | null
          default_priority: Database["public"]["Enums"]["issue_priority"]
          icon: string
          id?: string
          is_active?: boolean
          is_sensitive?: boolean
          key: string
          name: string
          sort_order?: number
        }
        Update: {
          community_id?: string
          created_at?: string
          default_assignee_id?: string | null
          default_priority?: Database["public"]["Enums"]["issue_priority"]
          icon?: string
          id?: string
          is_active?: boolean
          is_sensitive?: boolean
          key?: string
          name?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "categories_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "categories_default_assignee_id_fkey"
            columns: ["default_assignee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      comments: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          id: string
          is_internal: boolean
          is_reporter: boolean
          issue_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          id?: string
          is_internal?: boolean
          is_reporter?: boolean
          issue_id: string
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          id?: string
          is_internal?: boolean
          is_reporter?: boolean
          issue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_issue_id_fkey"
            columns: ["issue_id"]
            isOneToOne: false
            referencedRelation: "issues"
            referencedColumns: ["id"]
          },
        ]
      }
      communities: {
        Row: {
          archived_at: string | null
          created_at: string
          id: string
          is_demo: boolean
          issue_seq: number
          name: string
          prefix: string
          safe_contacts: NonNullable<Json>
          slug: string
          timezone: string
          type: Database["public"]["Enums"]["community_type"]
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          id?: string
          is_demo?: boolean
          issue_seq?: number
          name: string
          prefix: string
          safe_contacts?: NonNullable<Json>
          slug: string
          timezone?: string
          type: Database["public"]["Enums"]["community_type"]
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          id?: string
          is_demo?: boolean
          issue_seq?: number
          name?: string
          prefix?: string
          safe_contacts?: NonNullable<Json>
          slug?: string
          timezone?: string
          type?: Database["public"]["Enums"]["community_type"]
        }
        Relationships: []
      }
      escalations: {
        Row: {
          created_at: string
          cycle: number
          id: string
          issue_id: string
          level: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          cycle: number
          id?: string
          issue_id: string
          level: number
        }
        Update: {
          created_at?: string
          cycle?: number
          id?: string
          issue_id?: string
          level?: number
        }
        Relationships: [
          {
            foreignKeyName: "escalations_issue_id_fkey"
            columns: ["issue_id"]
            isOneToOne: false
            referencedRelation: "issues"
            referencedColumns: ["id"]
          },
        ]
      }
      gate_entries: {
        Row: {
          community_id: string
          created_at: string
          gate_id: string
          guard_id: string | null
          id: string
          pass_id: string
          reason: string | null
          result: Database["public"]["Enums"]["gate_result"]
        }
        ComputedFields: never
        Insert: {
          community_id: string
          created_at?: string
          gate_id: string
          guard_id?: string | null
          id?: string
          pass_id: string
          reason?: string | null
          result: Database["public"]["Enums"]["gate_result"]
        }
        Update: {
          community_id?: string
          created_at?: string
          gate_id?: string
          guard_id?: string | null
          id?: string
          pass_id?: string
          reason?: string | null
          result?: Database["public"]["Enums"]["gate_result"]
        }
        Relationships: [
          {
            foreignKeyName: "gate_entries_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gate_entries_community_id_gate_id_fkey"
            columns: ["community_id", "gate_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["community_id", "id"]
          },
          {
            foreignKeyName: "gate_entries_guard_id_fkey"
            columns: ["guard_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gate_entries_pass_id_fkey"
            columns: ["pass_id"]
            isOneToOne: false
            referencedRelation: "guest_passes"
            referencedColumns: ["id"]
          },
        ]
      }
      guest_passes: {
        Row: {
          cancelled_at: string | null
          community_id: string
          created_at: string
          entries_used: number
          guest_name: string
          host_id: string
          id: string
          location_id: string
          max_entries: number
          party_size: number
          valid_from: string
          valid_until: string
          vehicle_number: string | null
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          community_id: string
          created_at?: string
          entries_used?: number
          guest_name: string
          host_id: string
          id?: string
          location_id: string
          max_entries?: number
          party_size?: number
          valid_from: string
          valid_until: string
          vehicle_number?: string | null
        }
        Update: {
          cancelled_at?: string | null
          community_id?: string
          created_at?: string
          entries_used?: number
          guest_name?: string
          host_id?: string
          id?: string
          location_id?: string
          max_entries?: number
          party_size?: number
          valid_from?: string
          valid_until?: string
          vehicle_number?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "guest_passes_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guest_passes_community_id_location_id_fkey"
            columns: ["community_id", "location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["community_id", "id"]
          },
          {
            foreignKeyName: "guest_passes_host_id_fkey"
            columns: ["host_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      identity_disclosures: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision: string | null
          id: string
          issue_id: string
          reason: string
          requested_by: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision?: string | null
          id?: string
          issue_id: string
          reason: string
          requested_by: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision?: string | null
          id?: string
          issue_id?: string
          reason?: string
          requested_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "identity_disclosures_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "identity_disclosures_issue_id_fkey"
            columns: ["issue_id"]
            isOneToOne: false
            referencedRelation: "issues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "identity_disclosures_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      invites: {
        Row: {
          auto_approve: boolean
          category_ids: string[]
          code_hash: string
          community_id: string
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          invitee_name: string | null
          kind: string
          lives_here: boolean
          location_id: string | null
          max_uses: number
          residency: Database["public"]["Enums"]["residency_type"] | null
          revoked_at: string | null
          role: Database["public"]["Enums"]["member_role"]
          stay_ends_on: string | null
          used_count: number
        }
        ComputedFields: never
        Insert: {
          auto_approve?: boolean
          category_ids?: string[]
          code_hash: string
          community_id: string
          created_at?: string
          created_by?: string | null
          expires_at: string
          id?: string
          invitee_name?: string | null
          kind: string
          lives_here?: boolean
          location_id?: string | null
          max_uses?: number
          residency?: Database["public"]["Enums"]["residency_type"] | null
          revoked_at?: string | null
          role?: Database["public"]["Enums"]["member_role"]
          stay_ends_on?: string | null
          used_count?: number
        }
        Update: {
          auto_approve?: boolean
          category_ids?: string[]
          code_hash?: string
          community_id?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          invitee_name?: string | null
          kind?: string
          lives_here?: boolean
          location_id?: string | null
          max_uses?: number
          residency?: Database["public"]["Enums"]["residency_type"] | null
          revoked_at?: string | null
          role?: Database["public"]["Enums"]["member_role"]
          stay_ends_on?: string | null
          used_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "invites_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invites_community_id_location_id_fkey"
            columns: ["community_id", "location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["community_id", "id"]
          },
          {
            foreignKeyName: "invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      issue_events: {
        Row: {
          actor_id: string | null
          actor_label: string
          created_at: string
          data: Json | null
          from_status: Database["public"]["Enums"]["issue_status"] | null
          hash: string
          id: number
          issue_id: string
          note: string | null
          prev_hash: string
          seq: number
          to_status: Database["public"]["Enums"]["issue_status"] | null
          type: Database["public"]["Enums"]["event_type"]
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_label: string
          created_at: string
          data?: Json | null
          from_status?: Database["public"]["Enums"]["issue_status"] | null
          hash: string
          id?: never
          issue_id: string
          note?: string | null
          prev_hash: string
          seq: number
          to_status?: Database["public"]["Enums"]["issue_status"] | null
          type: Database["public"]["Enums"]["event_type"]
        }
        Update: {
          actor_id?: string | null
          actor_label?: string
          created_at?: string
          data?: Json | null
          from_status?: Database["public"]["Enums"]["issue_status"] | null
          hash?: string
          id?: never
          issue_id?: string
          note?: string | null
          prev_hash?: string
          seq?: number
          to_status?: Database["public"]["Enums"]["issue_status"] | null
          type?: Database["public"]["Enums"]["event_type"]
        }
        Relationships: [
          {
            foreignKeyName: "issue_events_issue_id_fkey"
            columns: ["issue_id"]
            isOneToOne: false
            referencedRelation: "issues"
            referencedColumns: ["id"]
          },
        ]
      }
      issue_exclusions: {
        Row: {
          issue_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          issue_id: string
          user_id: string
        }
        Update: {
          issue_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "issue_exclusions_issue_id_fkey"
            columns: ["issue_id"]
            isOneToOne: false
            referencedRelation: "issues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "issue_exclusions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      issue_ratings: {
        Row: {
          created_at: string
          feedback: string | null
          issue_id: string
          rating: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          feedback?: string | null
          issue_id: string
          rating: number
        }
        Update: {
          created_at?: string
          feedback?: string | null
          issue_id?: string
          rating?: number
        }
        Relationships: [
          {
            foreignKeyName: "issue_ratings_issue_id_fkey"
            columns: ["issue_id"]
            isOneToOne: true
            referencedRelation: "issues"
            referencedColumns: ["id"]
          },
        ]
      }
      issue_reporters: {
        Row: {
          issue_id: string
          reporter_id: string
        }
        ComputedFields: never
        Insert: {
          issue_id: string
          reporter_id: string
        }
        Update: {
          issue_id?: string
          reporter_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "issue_reporters_issue_id_fkey"
            columns: ["issue_id"]
            isOneToOne: true
            referencedRelation: "issues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "issue_reporters_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      issue_supporters: {
        Row: {
          created_at: string
          issue_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          issue_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          issue_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "issue_supporters_issue_id_fkey"
            columns: ["issue_id"]
            isOneToOne: false
            referencedRelation: "issues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "issue_supporters_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      issues: {
        Row: {
          ack_due_at: string
          acknowledged_at: string | null
          ai: Json | null
          assignee_id: string | null
          category_id: string
          client_id: string
          closed_at: string | null
          comment_count: number
          community_id: string
          created_at: string
          description: string
          embedding: string | null
          escalation_level: number
          id: string
          is_anonymous: boolean
          location_id: string | null
          merged_into_id: string | null
          number: number
          on_hold_since: string | null
          priority: Database["public"]["Enums"]["issue_priority"]
          reopen_count: number
          resolve_due_at: string
          resolved_at: string | null
          sla_started_at: string
          status: Database["public"]["Enums"]["issue_status"]
          supporter_count: number
          title: string
          updated_at: string
          visibility: Database["public"]["Enums"]["issue_visibility"]
        }
        ComputedFields: never
        Insert: {
          ack_due_at: string
          acknowledged_at?: string | null
          ai?: Json | null
          assignee_id?: string | null
          category_id: string
          client_id: string
          closed_at?: string | null
          comment_count?: number
          community_id: string
          created_at?: string
          description?: string
          embedding?: string | null
          escalation_level?: number
          id?: string
          is_anonymous?: boolean
          location_id?: string | null
          merged_into_id?: string | null
          number: number
          on_hold_since?: string | null
          priority: Database["public"]["Enums"]["issue_priority"]
          reopen_count?: number
          resolve_due_at: string
          resolved_at?: string | null
          sla_started_at: string
          status?: Database["public"]["Enums"]["issue_status"]
          supporter_count?: number
          title: string
          updated_at?: string
          visibility?: Database["public"]["Enums"]["issue_visibility"]
        }
        Update: {
          ack_due_at?: string
          acknowledged_at?: string | null
          ai?: Json | null
          assignee_id?: string | null
          category_id?: string
          client_id?: string
          closed_at?: string | null
          comment_count?: number
          community_id?: string
          created_at?: string
          description?: string
          embedding?: string | null
          escalation_level?: number
          id?: string
          is_anonymous?: boolean
          location_id?: string | null
          merged_into_id?: string | null
          number?: number
          on_hold_since?: string | null
          priority?: Database["public"]["Enums"]["issue_priority"]
          reopen_count?: number
          resolve_due_at?: string
          resolved_at?: string | null
          sla_started_at?: string
          status?: Database["public"]["Enums"]["issue_status"]
          supporter_count?: number
          title?: string
          updated_at?: string
          visibility?: Database["public"]["Enums"]["issue_visibility"]
        }
        Relationships: [
          {
            foreignKeyName: "issues_assignee_id_fkey"
            columns: ["assignee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "issues_community_id_category_id_fkey"
            columns: ["community_id", "category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["community_id", "id"]
          },
          {
            foreignKeyName: "issues_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "issues_community_id_location_id_fkey"
            columns: ["community_id", "location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["community_id", "id"]
          },
          {
            foreignKeyName: "issues_merged_into_id_fkey"
            columns: ["merged_into_id"]
            isOneToOne: false
            referencedRelation: "issues"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_anchors: {
        Row: {
          as_of: string
          community_id: string
          created_at: string
          event_count: number
          root_hash: string
        }
        ComputedFields: never
        Insert: {
          as_of: string
          community_id: string
          created_at?: string
          event_count: number
          root_hash: string
        }
        Update: {
          as_of?: string
          community_id?: string
          created_at?: string
          event_count?: number
          root_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "ledger_anchors_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
        ]
      }
      locations: {
        Row: {
          community_id: string
          created_at: string
          id: string
          is_gate: boolean
          kind: Database["public"]["Enums"]["location_kind"]
          map_shape: Json | null
          name: string
          parent_id: string | null
          qr_token: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          community_id: string
          created_at?: string
          id?: string
          is_gate?: boolean
          kind: Database["public"]["Enums"]["location_kind"]
          map_shape?: Json | null
          name: string
          parent_id?: string | null
          qr_token?: string
          sort_order?: number
        }
        Update: {
          community_id?: string
          created_at?: string
          id?: string
          is_gate?: boolean
          kind?: Database["public"]["Enums"]["location_kind"]
          map_shape?: Json | null
          name?: string
          parent_id?: string | null
          qr_token?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "locations_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "locations_community_id_parent_id_fkey"
            columns: ["community_id", "parent_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["community_id", "id"]
          },
        ]
      }
      memberships: {
        Row: {
          approved_by: string | null
          community_id: string
          created_at: string
          decline_reason: string | null
          handles_sensitive: boolean
          id: string
          invite_id: string | null
          joined_at: string | null
          left_at: string | null
          lives_here: boolean
          location_id: string | null
          residency: Database["public"]["Enums"]["residency_type"] | null
          role: Database["public"]["Enums"]["member_role"]
          status: Database["public"]["Enums"]["member_status"]
          stay_ends_on: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approved_by?: string | null
          community_id: string
          created_at?: string
          decline_reason?: string | null
          handles_sensitive?: boolean
          id?: string
          invite_id?: string | null
          joined_at?: string | null
          left_at?: string | null
          lives_here?: boolean
          location_id?: string | null
          residency?: Database["public"]["Enums"]["residency_type"] | null
          role?: Database["public"]["Enums"]["member_role"]
          status?: Database["public"]["Enums"]["member_status"]
          stay_ends_on?: string | null
          user_id: string
        }
        Update: {
          approved_by?: string | null
          community_id?: string
          created_at?: string
          decline_reason?: string | null
          handles_sensitive?: boolean
          id?: string
          invite_id?: string | null
          joined_at?: string | null
          left_at?: string | null
          lives_here?: boolean
          location_id?: string | null
          residency?: Database["public"]["Enums"]["residency_type"] | null
          role?: Database["public"]["Enums"]["member_role"]
          status?: Database["public"]["Enums"]["member_status"]
          stay_ends_on?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_community_id_location_id_fkey"
            columns: ["community_id", "location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["community_id", "id"]
          },
          {
            foreignKeyName: "memberships_invite_id_fkey"
            columns: ["invite_id"]
            isOneToOne: false
            referencedRelation: "invites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          issue_id: string | null
          read_at: string | null
          title: string
          url: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          issue_id?: string | null
          read_at?: string | null
          title: string
          url: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          issue_id?: string | null
          read_at?: string | null
          title?: string
          url?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_issue_id_fkey"
            columns: ["issue_id"]
            isOneToOne: false
            referencedRelation: "issues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_path: string | null
          created_at: string
          full_name: string
          id: string
          locale: string
        }
        ComputedFields: never
        Insert: {
          avatar_path?: string | null
          created_at?: string
          full_name: string
          id: string
          locale?: string
        }
        Update: {
          avatar_path?: string | null
          created_at?: string
          full_name?: string
          id?: string
          locale?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sla_policies: {
        Row: {
          ack_minutes: number
          community_id: string
          priority: Database["public"]["Enums"]["issue_priority"]
          resolve_minutes: number
        }
        ComputedFields: never
        Insert: {
          ack_minutes: number
          community_id: string
          priority: Database["public"]["Enums"]["issue_priority"]
          resolve_minutes: number
        }
        Update: {
          ack_minutes?: number
          community_id?: string
          priority?: Database["public"]["Enums"]["issue_priority"]
          resolve_minutes?: number
        }
        Relationships: [
          {
            foreignKeyName: "sla_policies_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_categories: {
        Row: {
          category_id: string
          membership_id: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          membership_id: string
        }
        Update: {
          category_id?: string
          membership_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_categories_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_categories_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
        ]
      }
      status_transitions: {
        Row: {
          actor: string
          from_status: Database["public"]["Enums"]["issue_status"]
          needs_reason: boolean
          to_status: Database["public"]["Enums"]["issue_status"]
        }
        ComputedFields: never
        Insert: {
          actor: string
          from_status: Database["public"]["Enums"]["issue_status"]
          needs_reason: boolean
          to_status: Database["public"]["Enums"]["issue_status"]
        }
        Update: {
          actor?: string
          from_status?: Database["public"]["Enums"]["issue_status"]
          needs_reason?: boolean
          to_status?: Database["public"]["Enums"]["issue_status"]
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_attachment: {
        Args: {
          p_bytes: number
          p_height: number
          p_issue: string
          p_kind: Database["public"]["Enums"]["attachment_kind"]
          p_mime: string
          p_path: string
          p_thumb_path: string
          p_width: number
        }
        Returns: Json
      }
      add_blocks: {
        Args: { p_blocks: Json; p_community: string }
        Returns: Json
      }
      add_comment: {
        Args: { p_body: string; p_internal?: boolean; p_issue: string }
        Returns: Json
      }
      admit_guest: { Args: { p_gate: string; p_pass: string }; Returns: Json }
      assign_issue: {
        Args: { p_issue: string; p_person: string; p_seen?: Json }
        Returns: Json
      }
      cancel_guest_pass: { Args: { p_pass: string }; Returns: Json }
      check_guest_pass: {
        Args: { p_code: string; p_community: string }
        Returns: Json
      }
      community_metrics: {
        Args: { p_community: string; p_days?: number }
        Returns: Json
      }
      community_pulse: { Args: { p_community: string }; Returns: Json }
      community_trends: {
        Args: { p_community: string; p_days?: number }
        Returns: Json
      }
      create_community: {
        Args: {
          p_name: string
          p_prefix: string
          p_slug: string
          p_type: Database["public"]["Enums"]["community_type"]
        }
        Returns: Json
      }
      create_guest_pass: {
        Args: {
          p_community: string
          p_guest_name: string
          p_max_entries?: number
          p_party_size?: number
          p_valid_from: string
          p_valid_until: string
          p_vehicle_number?: string
        }
        Returns: Json
      }
      create_invite: {
        Args: {
          p_auto_approve?: boolean
          p_category_ids?: string[]
          p_community: string
          p_invitee_name?: string
          p_kind?: string
          p_lives_here?: boolean
          p_location?: string
          p_max_uses?: number
          p_residency?: Database["public"]["Enums"]["residency_type"]
          p_role?: Database["public"]["Enums"]["member_role"]
          p_stay_ends_on?: string
        }
        Returns: Json
      }
      create_issue: {
        Args: {
          p_ai?: Json
          p_anonymous?: boolean
          p_category: string
          p_client_id: string
          p_community: string
          p_description: string
          p_exclude?: string[]
          p_location?: string
          p_priority?: Database["public"]["Enums"]["issue_priority"]
          p_title: string
          p_visibility?: Database["public"]["Enums"]["issue_visibility"]
        }
        Returns: Json
      }
      decide_disclosure: {
        Args: { p_approve: boolean; p_disclosure: string }
        Returns: Json
      }
      decide_request: {
        Args: { p_approve: boolean; p_member: string; p_reason?: string }
        Returns: Json
      }
      demo_fast_forward: { Args: { p_issue: string }; Returns: Json }
      disclosed_name: { Args: { p_disclosure: string }; Returns: string }
      end_membership: {
        Args: { p_hand_over_to?: string; p_member: string; p_reason: string }
        Returns: Json
      }
      find_similar: {
        Args: { p_community: string; p_embedding?: string; p_text: string }
        Returns: Json
      }
      get_my_pass: { Args: { p_pass: string }; Returns: Json }
      guest_pass_view: { Args: { p_token: string }; Returns: Json }
      import_invites: {
        Args: { p_community: string; p_rows: Json }
        Returns: Json
      }
      ledger_payloads: {
        Args: { p_issue: string }
        Returns: {
          hash: string
          payload: string
          seq: number
        }[]
      }
      ledger_roots: {
        Args: never
        Returns: {
          as_of: string
          event_count: number
          root_hash: string
        }[]
      }
      list_issues: {
        Args: {
          p_before?: string
          p_before_id?: string
          p_block?: string
          p_category?: string
          p_community: string
          p_limit?: number
          p_search?: string
          p_state?: string
          p_whose?: string
        }
        Returns: {
          category_id: string
          created_at: string
          id: string
          late: boolean
          location_id: string
          number: number
          resolve_due_at: string
          status: Database["public"]["Enums"]["issue_status"]
          supporter_count: number
          title: string
          visibility: Database["public"]["Enums"]["issue_visibility"]
        }[]
      }
      mark_read: {
        Args: { p_ids?: string[]; p_issue?: string; p_until?: string }
        Returns: number
      }
      merge_issue: { Args: { p_into: string; p_issue: string }; Returns: Json }
      my_places: {
        Args: never
        Returns: {
          community_id: string
          decline_reason: string
          handles_sensitive: boolean
          lives_here: boolean
          member_id: string
          name: string
          place: string
          role: Database["public"]["Enums"]["member_role"]
          slug: string
          status: Database["public"]["Enums"]["member_status"]
          type: Database["public"]["Enums"]["community_type"]
        }[]
      }
      ping: { Args: Record<PropertyKey, never>; Returns: boolean }
      post_announcement: {
        Args: {
          p_body: string
          p_community: string
          p_expires_at?: string
          p_issue?: string
          p_location?: string
          p_title: string
        }
        Returns: Json
      }
      preview_invite: { Args: { p_code: string }; Returns: Json }
      rate_issue: {
        Args: { p_feedback?: string; p_issue: string; p_rating: number }
        Returns: Json
      }
      redeem_invite: {
        Args: {
          p_code: string
          p_residency?: Database["public"]["Enums"]["residency_type"]
          p_unit?: string
        }
        Returns: Json
      }
      refuse_guest: {
        Args: { p_gate: string; p_pass: string; p_reason: string }
        Returns: Json
      }
      remove_place: { Args: { p_location: string }; Returns: Json }
      request_disclosure: {
        Args: { p_issue: string; p_reason: string }
        Returns: Json
      }
      revoke_invite: { Args: { p_invite: string }; Returns: Json }
      save_push: {
        Args: { p_auth: string; p_endpoint: string; p_p256dh: string }
        Returns: undefined
      }
      set_priority: {
        Args: {
          p_issue: string
          p_priority: Database["public"]["Enums"]["issue_priority"]
          p_reason: string
          p_seen?: Json
        }
        Returns: Json
      }
      set_up_community: {
        Args: {
          p_blocks: Json
          p_name: string
          p_prefix: string
          p_slug: string
          p_type: Database["public"]["Enums"]["community_type"]
        }
        Returns: Json
      }
      start_upload: {
        Args: {
          p_extension: string
          p_issue: string
          p_kind: Database["public"]["Enums"]["attachment_kind"]
        }
        Returns: Json
      }
      toggle_support: { Args: { p_issue: string }; Returns: Json }
      transition_issue: {
        Args: {
          p_issue: string
          p_note?: string
          p_seen?: Json
          p_to: Database["public"]["Enums"]["issue_status"]
        }
        Returns: Json
      }
      update_member: {
        Args: { p_changes: Json; p_member: string }
        Returns: Json
      }
      verify_issue_ledger: { Args: { p_issue: string }; Returns: Json }
      worker_claim_jobs: {
        Args: { p_limit?: number }
        Returns: {
          attempts: number
          id: number
          kind: string
          payload: Json
        }[]
      }
      worker_drop_push: { Args: { p_id: string }; Returns: undefined }
      worker_finish_job: {
        Args: { p_error?: string; p_id: number }
        Returns: undefined
      }
      worker_push_targets: {
        Args: { p_notifications: string[] }
        Returns: {
          auth: string
          endpoint: string
          notification_id: string
          p256dh: string
          subscription_id: string
        }[]
      }
    }
    Enums: {
      attachment_kind: "report" | "before" | "after" | "comment"
      community_type: "gated_community" | "hostel"
      event_type:
        | "created"
        | "status_changed"
        | "assigned"
        | "priority_changed"
        | "commented"
        | "attachment_added"
        | "escalated"
        | "merged"
        | "rated"
        | "identity_disclosed"
      gate_result: "admitted" | "refused"
      issue_priority: "low" | "medium" | "high" | "critical"
      issue_status:
        | "submitted"
        | "acknowledged"
        | "assigned"
        | "in_progress"
        | "on_hold"
        | "resolved"
        | "closed"
        | "reopened"
        | "declined"
        | "merged"
        | "withdrawn"
      issue_visibility: "community" | "private" | "sensitive"
      location_kind: "block" | "floor" | "unit" | "common_area" | "asset"
      member_role:
        | "resident"
        | "staff"
        | "guard"
        | "manager"
        | "committee"
        | "admin"
      member_status: "pending" | "active" | "suspended" | "declined" | "left"
      residency_type: "owner" | "tenant" | "student"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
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
      attachment_kind: ["report", "before", "after", "comment"],
      community_type: ["gated_community", "hostel"],
      event_type: [
        "created",
        "status_changed",
        "assigned",
        "priority_changed",
        "commented",
        "attachment_added",
        "escalated",
        "merged",
        "rated",
        "identity_disclosed",
      ],
      gate_result: ["admitted", "refused"],
      issue_priority: ["low", "medium", "high", "critical"],
      issue_status: [
        "submitted",
        "acknowledged",
        "assigned",
        "in_progress",
        "on_hold",
        "resolved",
        "closed",
        "reopened",
        "declined",
        "merged",
        "withdrawn",
      ],
      issue_visibility: ["community", "private", "sensitive"],
      location_kind: ["block", "floor", "unit", "common_area", "asset"],
      member_role: [
        "resident",
        "staff",
        "guard",
        "manager",
        "committee",
        "admin",
      ],
      member_status: ["pending", "active", "suspended", "declined", "left"],
      residency_type: ["owner", "tenant", "student"],
    },
  },
} as const
