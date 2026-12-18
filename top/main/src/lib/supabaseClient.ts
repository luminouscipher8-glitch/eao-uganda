import { createClient, SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export const SUPABASE_CONFIGURATION_ERROR =
  'Supabase authentication is unavailable: VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY must be configured with valid deployment values.';

function isValidSupabaseUrl(value: string | undefined): value is string {
  if (!value) return false;

  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

function isValidAnonKey(value: string | undefined): value is string {
  if (!value) return false;

  const placeholderValues = new Set([
    'public-anon-key',
    'your_supabase_anon_key_here',
    '[YOUR-SUPABASE-ANON-KEY]',
  ]);

  return !placeholderValues.has(value) && value.length >= 20;
}

export const supabaseConfigurationError =
  isValidSupabaseUrl(supabaseUrl) && isValidAnonKey(supabaseAnonKey)
    ? null
    : SUPABASE_CONFIGURATION_ERROR;

export const supabase: SupabaseClient | null =
  isValidSupabaseUrl(supabaseUrl) && isValidAnonKey(supabaseAnonKey)
    ? createClient(supabaseUrl, supabaseAnonKey)
    : null;

// Database types
export interface Database {
  public: {
    Tables: {
      donations: {
        Row: {
          id: string;
          amount: number;
          currency: string;
          donor_name: string;
          donor_email: string;
          donor_phone?: string;
          payment_method: string;
          is_recurring: boolean;
          campaign?: string;
          status: 'pending' | 'completed' | 'failed';
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['donations']['Row'], 'id' | 'created_at'>;
        Update: Partial<Database['public']['Tables']['donations']['Insert']>;
      };
      contacts: {
        Row: {
          id: string;
          name: string;
          email: string;
          phone?: string;
          subject: string;
          message: string;
          status: 'new' | 'in_progress' | 'resolved';
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['contacts']['Row'], 'id' | 'status' | 'created_at'>;
        Update: Partial<Database['public']['Tables']['contacts']['Insert']>;
      };
      volunteers: {
        Row: {
          id: string;
          name: string;
          email: string;
          phone: string;
          age: string;
          occupation: string;
          skills: string[];
          availability: string;
          motivation: string;
          status: 'pending' | 'approved' | 'rejected';
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['volunteers']['Row'], 'id' | 'status' | 'created_at'>;
        Update: Partial<Database['public']['Tables']['volunteers']['Insert']>;
      };
      newsletter_subscribers: {
        Row: {
          id: string;
          email: string;
          name?: string;
          is_active: boolean;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['newsletter_subscribers']['Row'], 'id' | 'is_active' | 'created_at'>;
        Update: Partial<Database['public']['Tables']['newsletter_subscribers']['Insert']>;
      };
      programs: {
        Row: {
          id: string;
          title: string;
          description: string;
          image: string;
          impact: string;
          category: string;
          is_active: boolean;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['programs']['Row'], 'id' | 'is_active' | 'created_at'>;
        Update: Partial<Database['public']['Tables']['programs']['Insert']>;
      };
      events: {
        Row: {
          id: string;
          title: string;
          description: string;
          date: string;
          location: string;
          image: string;
          participants?: string;
          raised?: string;
          is_active: boolean;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['events']['Row'], 'id' | 'is_active' | 'created_at'>;
        Update: Partial<Database['public']['Tables']['events']['Insert']>;
      };
      success_stories: {
        Row: {
          id: string;
          name: string;
          age: string;
          story: string;
          impact: string;
          category: string;
          image: string;
          is_active: boolean;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['success_stories']['Row'], 'id' | 'is_active' | 'created_at'>;
        Update: Partial<Database['public']['Tables']['success_stories']['Insert']>;
      };
    };
  };
};
