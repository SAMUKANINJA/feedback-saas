-- Runs once, when the database volume is created.
-- The app connects as "signalboard", a normal role that owns its database.
-- A superuser would skip row-level security, so the app never uses one.
CREATE ROLE signalboard LOGIN PASSWORD 'signalboard';
CREATE DATABASE signalboard OWNER signalboard;
