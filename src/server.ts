import express from 'express';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { config } from './config.js';
import { loadQueueSnapshot } from './sheets.js';

const app = express();
app.disable('x-powered-by');

const publicDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');
app.use(express.static(publicDirectory, {
    setHeaders: (response) => response.setHeader('Cache-Control', 'no-store'),
}));

app.get('/api/queue', async (_request, response) => {
    try {
        const snapshot = await loadQueueSnapshot();
        response.set('Cache-Control', 'no-store').json(snapshot);
    } catch (error) {
        console.error('Unable to load the Google Sheets queue:', error);
        response.status(503).set('Cache-Control', 'no-store').json({
            error: 'Queue data is unavailable. Check the local server log.',
        });
    }
});

app.get('/healthz', (_request, response) => {
    response.type('text').send('ok');
});

const server = app.listen(config.port, config.host, () => {
    console.log(`OBS Chess Queue listening on http://${config.host}:${config.port}`);
});

function shutdown(): void {
    server.close(() => process.exit(0));
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
