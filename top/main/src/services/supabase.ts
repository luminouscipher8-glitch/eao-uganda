import { supabase, type Database } from '../lib/supabaseClient.ts';

export { supabase, supabaseConfigurationError, SUPABASE_CONFIGURATION_ERROR } from '../lib/supabaseClient.ts';
export type { Database } from '../lib/supabaseClient.ts';

// Helper functions for database operations
export const dbOperations = {
  // Donations
  async createDonation(donation: Database['public']['Tables']['donations']['Insert']) {
    if (!supabase) throw new Error('Supabase not configured');
    const { data, error } = await supabase
      .from('donations')
      .insert(donation)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async getDonations() {
    if (!supabase) throw new Error('Supabase not configured');
    const { data, error } = await supabase
      .from('donations')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data;
  },

  // Contacts
  async createContact(contact: Database['public']['Tables']['contacts']['Insert']) {
    if (!supabase) throw new Error('Supabase not configured');
    const { data, error } = await supabase
      .from('contacts')
      .insert(contact)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  // Volunteers
  async createVolunteer(volunteer: Database['public']['Tables']['volunteers']['Insert']) {
    if (!supabase) throw new Error('Supabase not configured');
    const { data, error } = await supabase
      .from('volunteers')
      .insert(volunteer)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  // Newsletter
  async subscribeToNewsletter(subscription: Database['public']['Tables']['newsletter_subscribers']['Insert']) {
    if (!supabase) throw new Error('Supabase not configured');
    const { data, error } = await supabase
      .from('newsletter_subscribers')
      .insert(subscription)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  // Programs
  async getPrograms() {
    if (!supabase) throw new Error('Supabase not configured');
    const { data, error } = await supabase
      .from('programs')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data;
  },

  // Events
  async getEvents() {
    if (!supabase) throw new Error('Supabase not configured');
    const { data, error } = await supabase
      .from('events')
      .select('*')
      .eq('is_active', true)
      .order('date', { ascending: true });
    if (error) throw error;
    return data;
  },

  // Success Stories
  async getSuccessStories() {
    if (!supabase) throw new Error('Supabase not configured');
    const { data, error } = await supabase
      .from('success_stories')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data;
  },
};

export default supabase;
