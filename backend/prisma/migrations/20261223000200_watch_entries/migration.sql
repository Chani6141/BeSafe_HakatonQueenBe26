CREATE TABLE watch_entries (
    id text PRIMARY KEY,
    username text UNIQUE NOT NULL
);
ALTER TABLE watch_entries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON watch_entries FROM PUBLIC;
INSERT INTO watch_entries SELECT DISTINCT entry, username FROM watch_incidents WHERE entry IS NOT NULL;
DROP INDEX watch_username;
ALTER TABLE watch_incidents DROP COLUMN username,
    ADD CONSTRAINT watch_incidents_entry_fkey FOREIGN KEY (entry)
    REFERENCES watch_entries(id) ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX watch_entry ON watch_incidents(entry);
