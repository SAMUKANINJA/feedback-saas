-- Row-level security: a second wall between organizations.
--
-- The API opens a transaction for every request that touches tenant data and
-- runs set_config('app.org_id', <organization id>, true) first. These policies
-- then hide every row of other organizations, even if a query forgets to
-- filter by org_id. FORCE makes the rules apply to the table owner too, so the
-- app must connect as a normal role, not as a superuser (superusers skip RLS).

CREATE FUNCTION app_org_id() RETURNS text
  LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.org_id', true), '') $$;

CREATE FUNCTION app_user_id() RETURNS text
  LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.user_id', true), '') $$;

CREATE FUNCTION app_invite_token() RETURNS text
  LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.invite_token', true), '') $$;

-- Boards, posts, votes and comments: only the current organization.
ALTER TABLE "boards" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "boards" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "boards"
  USING ("org_id" = app_org_id()) WITH CHECK ("org_id" = app_org_id());

ALTER TABLE "posts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "posts" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "posts"
  USING ("org_id" = app_org_id()) WITH CHECK ("org_id" = app_org_id());

ALTER TABLE "votes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "votes" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "votes"
  USING ("org_id" = app_org_id()) WITH CHECK ("org_id" = app_org_id());

ALTER TABLE "comments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "comments" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "comments"
  USING ("org_id" = app_org_id()) WITH CHECK ("org_id" = app_org_id());

-- Memberships: the current organization, plus the signed-in user's own rows
-- (so a user can list the organizations they belong to).
ALTER TABLE "memberships" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "memberships" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "memberships"
  USING ("org_id" = app_org_id() OR "user_id" = app_user_id())
  WITH CHECK ("org_id" = app_org_id());

-- Invitations: the current organization, plus the one invitation whose token
-- the visitor holds (so they can accept it before joining).
ALTER TABLE "invitations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "invitations" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "invitations"
  USING ("org_id" = app_org_id() OR "token" = app_invite_token())
  WITH CHECK ("org_id" = app_org_id() OR "token" = app_invite_token());
