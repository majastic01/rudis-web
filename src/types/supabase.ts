export interface Database {
  public: {
    Tables: {
      rooms: {
        Row: {
          id: string;
          floor: number;
          name: string;
          furniture_type: string;
          condition_note: string;
          status: 'active' | 'maintenance';
          updated_at: string;
        };
        Insert: {
          id: string;
          floor: number;
          name: string;
          furniture_type: string;
          condition_note?: string;
          status?: 'active' | 'maintenance';
          updated_at?: string;
        };
        Update: {
          id?: string;
          floor?: number;
          name?: string;
          furniture_type?: string;
          condition_note?: string;
          status?: 'active' | 'maintenance';
          updated_at?: string;
        };
        Relationships: [];
      };
      facilities: {
        Row: {
          id: number;
          code: string;
          name: string;
        };
        Insert: {
          id?: number;
          code: string;
          name: string;
        };
        Update: {
          id?: number;
          code?: string;
          name?: string;
        };
        Relationships: [];
      };
      room_facilities: {
        Row: {
          room_id: string;
          facility_id: number;
          condition_status: 'good' | 'issue' | 'broken';
          note: string | null;
        };
        Insert: {
          room_id: string;
          facility_id: number;
          condition_status?: 'good' | 'issue' | 'broken';
          note?: string | null;
        };
        Update: {
          room_id?: string;
          facility_id?: number;
          condition_status?: 'good' | 'issue' | 'broken';
          note?: string | null;
        };
        Relationships: [];
      };
      students: {
        Row: {
          id: string;
          nim: string;
          email: string;
          full_name: string;
          study_program: string;
          phone: string;
          contact_email: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          nim: string;
          email: string;
          full_name: string;
          study_program?: string;
          phone?: string;
          contact_email?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          nim?: string;
          email?: string;
          full_name?: string;
          study_program?: string;
          phone?: string;
          contact_email?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      staff_users: {
        Row: {
          id: string;
          email: string;
          full_name: string;
          role: 'staff' | 'manager';
          password_hash: string;
          is_active: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          email: string;
          full_name: string;
          role?: 'staff' | 'manager';
          password_hash: string;
          is_active?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          full_name?: string;
          role?: 'staff' | 'manager';
          password_hash?: string;
          is_active?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      bookings: {
        Row: {
          id: string;
          booking_code: string;
          room_id: string;
          student_id: string;
          booking_date: string;
          start_time: string;
          end_time: string;
          member_count: number;
          purpose: string;
          contact_email: string;
          guarantee_card: 'KTM' | 'KTP' | 'SIM';
          status: 'waiting_confirmation' | 'active' | 'waiting_extend' | 'completed' | 'cancelled';
          is_walk_in: boolean;
          confirmation_deadline_at: string | null;
          sheet_synced_at: string | null;
          cancel_reason: string | null;
          original_start_time: string | null;
          original_end_time: string | null;
          shift_count: number;
          last_shifted_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          booking_code: string;
          room_id: string;
          student_id: string;
          booking_date?: string;
          start_time: string;
          end_time: string;
          member_count: number;
          purpose: string;
          contact_email?: string;
          guarantee_card?: 'KTM' | 'KTP' | 'SIM';
          status?: 'waiting_confirmation' | 'active' | 'waiting_extend' | 'completed' | 'cancelled';
          is_walk_in?: boolean;
          confirmation_deadline_at?: string | null;
          sheet_synced_at?: string | null;
          cancel_reason?: string | null;
          original_start_time?: string | null;
          original_end_time?: string | null;
          shift_count?: number;
          last_shifted_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          booking_code?: string;
          room_id?: string;
          student_id?: string;
          booking_date?: string;
          start_time?: string;
          end_time?: string;
          member_count?: number;
          purpose?: string;
          contact_email?: string;
          guarantee_card?: 'KTM' | 'KTP' | 'SIM';
          status?: 'waiting_confirmation' | 'active' | 'waiting_extend' | 'completed' | 'cancelled';
          is_walk_in?: boolean;
          confirmation_deadline_at?: string | null;
          sheet_synced_at?: string | null;
          cancel_reason?: string | null;
          original_start_time?: string | null;
          original_end_time?: string | null;
          shift_count?: number;
          last_shifted_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      booking_extensions: {
        Row: {
          id: string;
          booking_id: string;
          new_student_id: string;
          extend_date: string;
          start_time: string;
          end_time: string;
          member_count: number;
          purpose: string;
          contact_email: string;
          guarantee_card: 'KTM' | 'KTP' | 'SIM';
          status: 'pending' | 'approved' | 'rejected';
          confirmation_deadline_at: string | null;
          sheet_synced_at: string | null;
          reviewed_by: string | null;
          reviewed_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          booking_id: string;
          new_student_id: string;
          extend_date?: string;
          start_time: string;
          end_time: string;
          member_count: number;
          purpose: string;
          contact_email?: string;
          guarantee_card?: 'KTM' | 'KTP' | 'SIM';
          status?: 'pending' | 'approved' | 'rejected';
          confirmation_deadline_at?: string | null;
          sheet_synced_at?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          booking_id?: string;
          new_student_id?: string;
          extend_date?: string;
          start_time?: string;
          end_time?: string;
          member_count?: number;
          purpose?: string;
          contact_email?: string;
          guarantee_card?: 'KTM' | 'KTP' | 'SIM';
          status?: 'pending' | 'approved' | 'rejected';
          confirmation_deadline_at?: string | null;
          sheet_synced_at?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      room_time_slots: {
        Row: {
          id: string;
          room_id: string;
          booking_id: string;
          extension_id: string | null;
          slot_date: string;
          start_time: string;
          end_time: string;
          slot_type: 'initial' | 'extension';
          is_active: boolean;
        };
        Insert: {
          id?: string;
          room_id: string;
          booking_id: string;
          extension_id?: string | null;
          slot_date: string;
          start_time: string;
          end_time: string;
          slot_type: 'initial' | 'extension';
          is_active?: boolean;
        };
        Update: {
          id?: string;
          room_id?: string;
          booking_id?: string;
          extension_id?: string | null;
          slot_date?: string;
          start_time?: string;
          end_time?: string;
          slot_type?: 'initial' | 'extension';
          is_active?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: 'room_time_slots_booking_id_fkey';
            columns: ['booking_id'];
            isOneToOne: false;
            referencedRelation: 'bookings';
            referencedColumns: ['id'];
          },
        ];
      };
      ktm_custodies: {
        Row: {
          id: string;
          booking_id: string;
          student_id: string;
          custody_type: 'initial' | 'extension_swap';
          data_mahasiswa_verified: boolean;
          ktm_verified: boolean;
          is_currently_held: boolean;
          received_by: string | null;
          received_at: string;
          returned_at: string | null;
        };
        Insert: {
          id?: string;
          booking_id: string;
          student_id: string;
          custody_type: 'initial' | 'extension_swap';
          data_mahasiswa_verified?: boolean;
          ktm_verified?: boolean;
          is_currently_held?: boolean;
          received_by?: string | null;
          received_at?: string;
          returned_at?: string | null;
        };
        Update: {
          id?: string;
          booking_id?: string;
          student_id?: string;
          custody_type?: 'initial' | 'extension_swap';
          data_mahasiswa_verified?: boolean;
          ktm_verified?: boolean;
          is_currently_held?: boolean;
          received_by?: string | null;
          received_at?: string;
          returned_at?: string | null;
        };
        Relationships: [];
      };
      student_otp_codes: {
        Row: {
          id: string;
          email: string;
          nim: string;
          otp_hash: string;
          attempts: number;
          expires_at: string;
          used_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          email: string;
          nim: string;
          otp_hash: string;
          attempts?: number;
          expires_at: string;
          used_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          nim?: string;
          otp_hash?: string;
          attempts?: number;
          expires_at?: string;
          used_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      audit_logs: {
        Row: {
          id: string;
          booking_id: string | null;
          staff_id: string | null;
          action: string;
          notes: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          booking_id?: string | null;
          staff_id?: string | null;
          action: string;
          notes?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          booking_id?: string | null;
          staff_id?: string | null;
          action?: string;
          notes?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      public_room_schedules: {
        Row: {
          id: string;
          room_id: string;
          slot_date: string;
          start_time: string;
          end_time: string;
          slot_type: 'initial' | 'extension';
          booking_status: string;
        };
        Relationships: [];
      };
    };
    Functions: {
      apply_walkin_shift_and_insert: {
        Args: {
          p_booking_code: string;
          p_room_id: string;
          p_student_id: string;
          p_booking_date: string;
          p_start_time: string;
          p_end_time: string;
          p_member_count: number;
          p_purpose: string;
          p_contact_email: string;
          p_guarantee_card: string;
          p_deadline: string;
          p_shifts: unknown;
          p_cancellations: unknown;
        };
        Returns: Database['public']['Tables']['bookings']['Row'];
      };
    };
  };
}
