# Watchlist server operations

Use synthetic data only until privacy approval and trusted credential provisioning are in place.
Deploy all Prisma migrations including 20261223000300_demo_review before starting this version, including when intake is disabled.
Use a dedicated backend database role that owns the three RLS-protected tables.
Keep WATCHLIST_ENABLED unset to deny access. For a synthetic deployment set it to true,
terminate TLS at a trusted proxy and configure TRUST_PROXY for that topology. Sign in again
after enabling the feature so the signed dashboard cookie has a unique session nonce.

## Synthetic demo only

WATCHLIST_AUTO_GRANT_REVIEW defaults to false. With both this flag and WATCHLIST_ENABLED
set to true, every HTTPS dashboard login grants full queue review to that session.
Sign in again after enabling. HTTPS review requests renew the 15-minute grant on demand,
including after inactivity, up to the original session expiry. Logout deletes the demo row.
Disabling the flag blocks demo rows. Delete rows with demo_until IS NOT NULL before
re-enabling to invalidate earlier demo sessions. Incident tokens remain manual.

## Manual provisioning

The MVP treats the entire watchlist as one review queue. A trusted operator or issuer
must authorize each reviewer for that queue. The dashboard password alone grants no access.
Provision grants through a private parameterized database connection. Never log credentials.

- For watchlist:incident generate 32 random bytes encoded as base64url for the extension
  Bearer token. Use a stable pseudonymous enrollment ID as principal across rotations.
- For watchlist:review use the exact signed besafe_session cookie value from the authorized
  login as the credential and a pseudonymous reviewer ID as principal.
- Store only the lowercase hexadecimal SHA-256 digest of the credential. Bind digest,
  scope and principal as parameters in the following statement.

```sql
INSERT INTO watch_grants(digest,scope,principal,expires)
VALUES ($1,$2,$3,now()+interval '10 minutes');
```

Delete the grant by digest to revoke immediately. Grants last at most 15 minutes.
There is no public issuer. Network and enrollment limits are per process.
Use one instance or enforce shared limits at ingress.

## Retention

The server sweeps on startup and hourly, even with intake disabled. Monitor cleanup failures.
For downtime coverage, schedule npm run db:cleanup hourly from backend or run these statements as the table owner.

```sql
DELETE FROM watch_incidents WHERE seen <= now() - interval '717 hours';
DELETE FROM watch_entries e WHERE NOT EXISTS (SELECT 1 FROM watch_incidents i WHERE i.entry=e.id);
DELETE FROM watch_grants WHERE COALESCE(demo_until,expires) <= now();
```

Dismiss keeps keyed fingerprints and time until expiry. Keep SESSION_SECRET stable during
the retention window because rotation invalidates replay fingerprints. Remove deletes evidence.
Message matching uses the normalized masked text and lowercase handle. Identical messages
from separate events therefore count once.
