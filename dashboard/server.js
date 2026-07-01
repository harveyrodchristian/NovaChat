const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = 3000;

// HTTP Request Handler: Serves static files and mock REST endpoints
const server = http.createServer((req, res) => {
    // Add basic CORS headers
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
        res.writeHead(200);
        res.end();
        return;
    }

    // Mock API Endpoint for microservices status
    if (req.url === '/api/status') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
            services: {
                auth: { status: 'running', port: 8081, latency: '4ms' },
                messaging: { status: 'running', port: 8082, connections: 12 },
                ai: { status: 'running', port: 8083, api_calls: 148 },
                postgres: { status: 'connected', port: 5432, db: 'novachat' },
                redis: { status: 'connected', port: 6379, hits: '94%' },
                elasticsearch: { status: 'running', port: 9200, docs: 1250 }
            },
            timestamp: new Date().toISOString()
        }));
        return;
    }

    // Serve static dashboard files
    let filePath = req.url === '/' ? '/index.html' : req.url;
    let extname = path.extname(filePath);
    let contentType = 'text/html';

    switch (extname) {
        case '.js':
            contentType = 'text/javascript';
            break;
        case '.css':
            contentType = 'text/css';
            break;
        case '.json':
            contentType = 'application/json';
            break;
        case '.png':
            contentType = 'image/png';
            break;
    }

    const fullPath = path.join(__dirname, filePath);
    fs.readFile(fullPath, (error, content) => {
        if (error) {
            if (error.code === 'ENOENT') {
                res.writeHead(404, { 'Content-Type': 'text/html' });
                res.end('<h1>404 Not Found</h1>', 'utf-8');
            } else {
                res.writeHead(500);
                res.end(`Server Error: ${error.code} ..\n`);
            }
        } else {
            res.writeHead(200, { 'Content-Type': contentType });
            res.end(content, 'utf-8');
        }
    });
});

// Setup WebSocket Server
const wss = new WebSocketServer({ server });

const chatClients = new Set();
const logClients = new Set();

// Mock console log helpers
function sendSystemLog(service, message, type = 'info') {
    const logMsg = JSON.stringify({
        type: 'log',
        service,
        message,
        level: type,
        timestamp: new Date().toLocaleTimeString()
    });
    logClients.forEach(client => {
        if (client.readyState === 1) client.send(logMsg);
    });
}

wss.on('connection', (ws, req) => {
    const urlParams = new URLSearchParams(req.url.split('?')[1]);
    const clientType = urlParams.get('type') || 'chat';

    if (clientType === 'logs') {
        logClients.add(ws);
        sendSystemLog('Gateway API', 'Developer console attached to streaming log service', 'success');
        
        ws.on('close', () => {
            logClients.delete(ws);
        });
        return;
    }

    // Default: Chat Client connection
    chatClients.add(ws);
    const username = urlParams.get('username') || 'Developer';
    sendSystemLog('Auth Service', `Session verified for user "${username}" (JWT check ok)`, 'success');
    sendSystemLog('Messaging Service', `WebSocket established for "${username}"`, 'info');

    ws.on('message', (message) => {
        try {
            const data = JSON.parse(message);
            sendSystemLog('Messaging Service', `Routed message from "${data.sender}" to "${data.recipient || 'All'}"`, 'info');

            // Send back original message to sender
            ws.send(JSON.stringify({
                sender: data.sender,
                content: data.content,
                timestamp: new Date(),
                type: data.type || 'chat'
            }));

            // Simulate Alice replying
            if (data.recipient === 'Alice') {
                setTimeout(() => {
                    const replies = [
                        "Hey! Let's make sure we keep our connection streak going! 🔥",
                        "That sounds awesome! Did you push the latest changes to the repo?",
                        "I'm working on the design files right now. NovaChat is looking premium!",
                        "Let's test the E2E encryption next. Signal protocol keys look solid.",
                        "Have you tried asking the AI assistant in the sidebar to translate or recap this?",
                        "I'm online. Let's build!"
                    ];
                    const randomReply = replies[Math.floor(Math.random() * replies.length)];
                    
                    sendSystemLog('AI Service', `Generating auto-replies for Alice based on context`, 'info');
                    
                    ws.send(JSON.stringify({
                        sender: 'Alice',
                        content: randomReply,
                        timestamp: new Date(),
                        type: 'chat'
                    }));

                    sendSystemLog('Messaging Service', `Delivered message from "Alice" to "${data.sender}"`, 'success');
                }, 1500);
            }
        } catch (e) {
            sendSystemLog('Gateway API', `Error parsing message frame: ${e.message}`, 'error');
        }
    });

    ws.on('close', () => {
        chatClients.delete(ws);
        sendSystemLog('Messaging Service', `WebSocket closed for "${username}"`, 'info');
    });
});

// Periodic background log generation to simulate live microservices
const services = ['Auth Service', 'Messaging Service', 'AI Service', 'Media Service', 'Notification Service'];
const logTemplates = [
    { msg: 'Flushed session caches from Redis', level: 'info', service: 'Messaging Service' },
    { msg: 'Calculated Connection Streaks for active chats (98 updated, 0 broken)', level: 'success', service: 'Messaging Service' },
    { msg: 'Gemini API status check: 100% available, latency 124ms', level: 'info', service: 'AI Service' },
    { msg: 'Cleaning expired JWT tokens from database', level: 'info', service: 'Auth Service' },
    { msg: 'Encrypted media payload saved to Cloudflare R2', level: 'success', service: 'Media Service' },
    { msg: 'APNS push notifications queued (4 batches, 12 recipients)', level: 'info', service: 'Notification Service' },
    { msg: 'Elasticsearch synchronized indices for chats and streaks', level: 'success', service: 'Messaging Service' },
    { msg: 'Rate limiting check: 0 blocked requests in the last 60s', level: 'info', service: 'Gateway API' }
];

setInterval(() => {
    if (logClients.size > 0) {
        const logData = logTemplates[Math.floor(Math.random() * logTemplates.length)];
        sendSystemLog(logData.service, logData.msg, logData.level);
    }
}, 4000);

server.listen(PORT, () => {
    console.log(`🚀 Developer Dashboard Server listening on http://localhost:${PORT}`);
});
