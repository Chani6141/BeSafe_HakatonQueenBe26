const http = require('node:http');

const server = http.createServer((request, response) => {
    response.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Be Safe server is running');
});

server.listen(3000, 'localhost', () => {
    console.log('Server is running at http://localhost:3000');
});