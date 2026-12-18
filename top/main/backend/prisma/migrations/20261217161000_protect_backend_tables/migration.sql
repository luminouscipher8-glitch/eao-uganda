-- The Express API is the supported data boundary. Browser clients use Supabase
-- Auth, but do not get direct table access to private or administrative data.
-- Existing RLS policies are retained; grants and RLS are separate safeguards.
DO $$
DECLARE table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'users','user_profiles','contacts','payments','orders','donations',
    'analytics_events','newsletters','news','campaigns','volunteers',
    'volunteer_assignments','volunteer_hours','volunteer_documents',
    'volunteer_certifications','volunteer_trainings','volunteer_reviews',
    'volunteer_communications','events','event_attendees','programs',
    'beneficiaries','program_reports','school_building','success_stories',
    'team_members','timeline_events'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', table_name);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO service_role', table_name);
  END LOOP;
END $$;
