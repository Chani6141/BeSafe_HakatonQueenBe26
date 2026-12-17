const http = require('node:http');
const { Pool } = require('pg');

if (!process.env.DATABASE_URL) {
    throw new Error('Set DATABASE_URL in backend/.env');
}

const pool = new Pool(require('./prisma/connection').pgOptions(process.env.DATABASE_URL));

const MAX_BODY_BYTES = 16_384;

function sendJson(response, status, body) {
    response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify(body));
}

const server = http.createServer(async (request, response) => {
    if (request.method === 'GET' && request.url === '/') {
        response.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('Be Safe server is running');
        return;
    }

    if (request.method !== 'POST' || request.url !== '/scan') {
        sendJson(response, 404, { error: 'Route not found' });
        return;
    }

    let body;
    try {
        const chunks = [];
        let size = 0;

        for await (const chunk of request.iterator({ destroyOnReturn: false })) {
            // Stop buffering once the request exceeds the limit.
            size += chunk.length;
            if (size > MAX_BODY_BYTES) {
                response.setHeader('Connection', 'close');
                sendJson(response, 413, { error: 'Request body is too large' });
                return;
            }
            chunks.push(chunk);
        }

        body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
        sendJson(response, 400, { error: 'Request body must be valid JSON' });
        return;
    }

    if (typeof body?.text !== 'string' || !body.text.trim()) {
        sendJson(response, 400, { error: 'text must be a non-empty string' });
        return;
    }

    let rules;
    try {
        const result = await pool.query(
            'SELECT category, keyword FROM public.detection_rules_demo ORDER BY id'
        );
        rules = result.rows;
    } catch (error) {
        console.error('Could not load detection rules:', error.code);
        sendJson(response, 502, { error: 'Could not load detection rules' });
        return;
    }

    const text = body.text.toLowerCase();
    const match = rules.find((rule) => text.includes(rule.keyword.toLowerCase()));

    if (match) {
        sendJson(response, 200, { flagged: true, category: match.category });
        return;
    }

    sendJson(response, 200, { flagged: false });
});

server.listen(3000, 'localhost', () => {
    console.log('Server is running at http://localhost:3000');
});
