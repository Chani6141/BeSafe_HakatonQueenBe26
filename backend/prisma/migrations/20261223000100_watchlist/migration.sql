CREATE TABLE watch_grants (
    digest text PRIMARY KEY,
    scope text NOT NULL CHECK (scope IN ('watchlist:incident','watchlist:review')),
    principal text NOT NULL,
    expires timestamptz NOT NULL CHECK (expires <= now() + interval '15 minutes')
);

CREATE TABLE watch_incidents (
    event_key text PRIMARY KEY,
    message_key text UNIQUE NOT NULL,
    seen timestamptz NOT NULL DEFAULT clock_timestamp(),
    entry text,
    username text,
    source text,
    confidence double precision CHECK (confidence BETWEEN 0.75 AND 1),
    excerpt text
);
CREATE INDEX watch_seen ON watch_incidents(seen);
CREATE INDEX watch_username ON watch_incidents(username);
ALTER TABLE watch_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE watch_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON watch_incidents, watch_grants FROM PUBLIC;
