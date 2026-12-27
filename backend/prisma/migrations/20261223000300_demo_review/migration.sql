ALTER TABLE watch_grants ADD COLUMN demo_until timestamptz
    CHECK (demo_until IS NULL OR (scope='watchlist:review' AND expires <= demo_until));
