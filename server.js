import { WebcastPushConnection } from 'tiktok-live-connector';
import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const statsPath = path.join(__dirname, 'stats.json');

const defaultStats = {
    MUJERES: 0,
    HOMBRES: 0
};

const getStats = () => {
    try {
        if (!fs.existsSync(statsPath)) {
            fs.writeFileSync(statsPath, JSON.stringify(defaultStats, null, 2));
            return defaultStats;
        }
        const data = fs.readFileSync(statsPath, 'utf8');
        return JSON.parse(data);
    } catch (err) {
        console.error('Error reading stats:', err);
        return defaultStats;
    }
};

const saveStats = (stats) => {
    try {
        fs.writeFileSync(statsPath, JSON.stringify(stats, null, 2));
    } catch (err) {
        console.error('Error saving stats:', err);
    }
};

const app = express();
app.use(cors());

const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

let tiktokConnection = null;

io.on('connection', (socket) => {
    console.log('Client connected');

    // Send initial stats
    socket.emit('updateStats', getStats());

    socket.on('registerWin', (winner) => {
        console.log(`Registering win for: ${winner}`);
        const stats = getStats();
        if (winner === 'LEFT') {
            stats.MUJERES += 1;
        } else if (winner === 'RIGHT') {
            stats.HOMBRES += 1;
        }
        saveStats(stats);
        io.emit('updateStats', stats);
    });

    socket.on('setTargetUser', (username) => {
        console.log(`Connecting to TikTok user: ${username}`);
        if (tiktokConnection) {
            tiktokConnection.disconnect();
        }

        tiktokConnection = new WebcastPushConnection(username);

        tiktokConnection.connect().then(state => {
            console.info(`Connected to roomId ${state.roomId}`);
            socket.emit('connected', username);
        }).catch(err => {
            console.error('Failed to connect', err);
            socket.emit('error', err.toString());
        });

        tiktokConnection.on('chat', data => {
            // data contains: comment, userId, uniqueId, nickname, etc.
            io.emit('chat', {
                uniqueId: data.uniqueId,
                comment: data.comment
            });
        });

        tiktokConnection.on('gift', data => {
            // data contains: giftId, repeatCount, diamondCount, etc.
            io.emit('gift', {
                uniqueId: data.uniqueId,
                giftName: data.giftName,
                diamondCount: data.diamondCount,
                repeatCount: data.repeatCount
            });
        });

        tiktokConnection.on('disconnected', () => {
            console.log('TikTok connection disconnected');
            socket.emit('disconnected');
        });
    });

    socket.on('disconnect', () => {
        console.log('Client disconnected');
        // We might want to keep the tiktok connection alive or kill it.
        // For simplicity, let's keep it until a new one is requested or server restarts.
    });
});

const PORT = 3001;
server.listen(PORT, () => {
    console.log(`TikTok Bridge Server listening on port ${PORT}`);
});
