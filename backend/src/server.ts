import { config } from './config';
import app from './app';

import { prisma } from './db';
import { sweepWatchlist } from './watchlist';

function cleanup() {
    sweepWatchlist((sql, params) => prisma.$queryRawUnsafe<unknown[]>(sql, ...params))
        .catch(() => console.error('Watchlist cleanup failed'));
}
cleanup();
setInterval(cleanup, 3600000).unref();

app.listen(config.PORT, () => {
    console.log(`Be Safe server is running on port ${config.PORT}`);
});