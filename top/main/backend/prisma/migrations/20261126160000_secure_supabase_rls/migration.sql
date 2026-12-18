-- Preserve the existing public schema and add database-enforced access controls.
-- Service-role requests bypass RLS and remain reserved for trusted backend operations.

ALTER TABLE public.programs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.news ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.volunteers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_building ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.success_stories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.newsletters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT SELECT ON public.programs, public.news, public.events, public.school_building,
  public.success_stories TO anon, authenticated;

GRANT INSERT ON public.contacts, public.donations, public.volunteers, public.newsletters
TO anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.programs, public.news, public.contacts, public.donations,
  public.volunteers, public.events, public.school_building,
  public.success_stories, public.newsletters, public.user_profiles, public.users
TO service_role;

DO $$
DECLARE
  policy_record record;
BEGIN
  FOR policy_record IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN (
        'programs','news','contacts','donations','volunteers','events',
        'school_building','success_stories','newsletters','user_profiles','users'
      )
  LOOP
    EXECUTE format(
      'DROP POLICY IF EXISTS %I ON %I.%I',
      policy_record.policyname,
      policy_record.schemaname,
      policy_record.tablename
    );
  END LOOP;
END $$;

CREATE POLICY "Public can view active programs"
ON public.programs FOR SELECT TO anon, authenticated
USING ("is_active" = true);

CREATE POLICY "Public can view published news"
ON public.news FOR SELECT TO anon, authenticated
USING ("status" = 'published');

CREATE POLICY "Public can view public events"
ON public.events FOR SELECT TO anon, authenticated
USING ("is_public" = true);

CREATE POLICY "Public can view school building progress"
ON public.school_building FOR SELECT TO anon, authenticated
USING (true);

CREATE POLICY "Public can view published success stories"
ON public.success_stories FOR SELECT TO anon, authenticated
USING ("status" = 'published');

CREATE POLICY "Public can submit contacts"
ON public.contacts FOR INSERT TO anon, authenticated
WITH CHECK (true);

CREATE POLICY "Public can create donations"
ON public.donations FOR INSERT TO anon, authenticated
WITH CHECK ("amount" > 0);

CREATE POLICY "Public can submit volunteer applications"
ON public.volunteers FOR INSERT TO anon, authenticated
WITH CHECK (btrim("email") <> '');

CREATE POLICY "Public can subscribe to newsletters"
ON public.newsletters FOR INSERT TO anon, authenticated
WITH CHECK (btrim("email") <> '');

CREATE POLICY "Admins can manage programs"
ON public.programs FOR ALL TO authenticated
USING ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
WITH CHECK ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

CREATE POLICY "Admins can manage news"
ON public.news FOR ALL TO authenticated
USING ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
WITH CHECK ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

CREATE POLICY "Admins can manage contacts"
ON public.contacts FOR ALL TO authenticated
USING ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
WITH CHECK ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

CREATE POLICY "Admins can manage donations"
ON public.donations FOR ALL TO authenticated
USING ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
WITH CHECK ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

CREATE POLICY "Admins can manage volunteers"
ON public.volunteers FOR ALL TO authenticated
USING ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
WITH CHECK ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

CREATE POLICY "Admins can manage events"
ON public.events FOR ALL TO authenticated
USING ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
WITH CHECK ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

CREATE POLICY "Admins can manage school building"
ON public.school_building FOR ALL TO authenticated
USING ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
WITH CHECK ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

CREATE POLICY "Admins can manage success stories"
ON public.success_stories FOR ALL TO authenticated
USING ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
WITH CHECK ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

CREATE POLICY "Admins can manage newsletters"
ON public.newsletters FOR ALL TO authenticated
USING ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
WITH CHECK ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

CREATE POLICY "Users can view own profile"
ON public.user_profiles FOR SELECT TO authenticated
USING ((select auth.uid())::text = "userId");

CREATE POLICY "Users can update own profile"
ON public.user_profiles FOR UPDATE TO authenticated
USING ((select auth.uid())::text = "userId")
WITH CHECK ((select auth.uid())::text = "userId");

CREATE POLICY "Users can view own user record"
ON public.users FOR SELECT TO authenticated
USING ((select auth.uid())::text = "id");

CREATE INDEX IF NOT EXISTS "idx_user_profiles_userId"
ON public.user_profiles ("userId");

CREATE INDEX IF NOT EXISTS "idx_contacts_userId"
ON public.contacts ("userId");

CREATE INDEX IF NOT EXISTS "idx_donations_userId"
ON public.donations ("userId");
