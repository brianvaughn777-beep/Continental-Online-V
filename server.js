// server.js — Express + Socket.io server hosting Continental rooms
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const { Game } = require('./game');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(express.static(path.join(__dirname, 'public')));

const PORT = process.env.PORT || 3000;

// ---- Room registry ------------------------------------------------------
const rooms = new Map(); // code -> Game

function makeRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do {
    code = '';
    for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  } while (rooms.has(code));
  return code;
}

function broadcastState(code) {
  const game = rooms.get(code);
  if (!game) return;
  for (const p of game.players) {
    io.to(p.id).emit('state', game.publicState(p.id));
  }
}

function leaveRoomEverywhere(socket) {
  const code = socket.data.roomCode;
  if (!code) return;
  const game = rooms.get(code);
  if (!game) return;
  game.removePlayer(socket.id);
  socket.leave(code);
  socket.data.roomCode = null;
  if (game.players.length === 0 || game.players.every(p => !p.connected)) {
    // Cleanup empty room after a short delay
    setTimeout(() => {
      const g = rooms.get(code);
      if (g && (g.players.length === 0 || g.players.every(p => !p.connected))) {
        rooms.delete(code);
      }
    }, 30000);
  }
  broadcastState(code);
}

// ---- Socket.io ----------------------------------------------------------
io.on('connection', (socket) => {
  socket.data.roomCode = null;

  socket.on('create-room', ({ name }, cb) => {
    const trimmed = (name || '').trim().slice(0, 20) || 'Player';
    const code = makeRoomCode();
    const game = new Game(code, socket.id);
    rooms.set(code, game);
    const p = game.addPlayer(socket.id, trimmed);
    if (!p) return cb && cb({ ok: false, reason: 'Could not create room' });
    socket.join(code);
    socket.data.roomCode = code;
    cb && cb({ ok: true, code });
    broadcastState(code);
  });

  socket.on('join-room', ({ code, name }, cb) => {
    code = (code || '').toUpperCase().trim();
    const game = rooms.get(code);
    if (!game) return cb && cb({ ok: false, reason: 'Room not found' });
    const trimmed = (name || '').trim().slice(0, 20) || 'Player';
    const p = game.addPlayer(socket.id, trimmed);
    if (!p) return cb && cb({ ok: false, reason: 'Could not join (full or in progress)' });
    socket.join(code);
    socket.data.roomCode = code;
    cb && cb({ ok: true, code });
    broadcastState(code);
  });

  socket.on('leave-room', () => {
    leaveRoomEverywhere(socket);
  });

  socket.on('start-game', (_, cb) => {
    const code = socket.data.roomCode;
    const game = rooms.get(code);
    if (!game) return cb && cb({ ok: false, reason: 'No room' });
    if (game.hostId !== socket.id) return cb && cb({ ok: false, reason: 'Only host can start' });
    const r = game.startGame();
    cb && cb(r);
    broadcastState(code);
  });

  socket.on('draw-deck', (_, cb) => {
    const game = rooms.get(socket.data.roomCode);
    if (!game) return cb && cb({ ok: false, reason: 'No room' });
    const r = game.drawFromDeck(socket.id);
    cb && cb(r);
    broadcastState(socket.data.roomCode);
  });

  socket.on('draw-discard', (_, cb) => {
    const game = rooms.get(socket.data.roomCode);
    if (!game) return cb && cb({ ok: false, reason: 'No room' });
    const r = game.drawFromDiscard(socket.id);
    cb && cb(r);
    broadcastState(socket.data.roomCode);
  });

  socket.on('lay-down', ({ melds }, cb) => {
    const game = rooms.get(socket.data.roomCode);
    if (!game) return cb && cb({ ok: false, reason: 'No room' });
    const r = game.layDown(socket.id, melds);
    cb && cb(r);
    broadcastState(socket.data.roomCode);
  });

  socket.on('lay-off', ({ cardId, targetPlayerId, meldIndex }, cb) => {
    const game = rooms.get(socket.data.roomCode);
    if (!game) return cb && cb({ ok: false, reason: 'No room' });
    const r = game.layOff(socket.id, cardId, targetPlayerId, meldIndex);
    cb && cb(r);
    broadcastState(socket.data.roomCode);
  });

  socket.on('discard', ({ cardId }, cb) => {
    const game = rooms.get(socket.data.roomCode);
    if (!game) return cb && cb({ ok: false, reason: 'No room' });
    const r = game.discardCard(socket.id, cardId);
    cb && cb(r);
    broadcastState(socket.data.roomCode);
  });

  socket.on('next-hand', (_, cb) => {
    const game = rooms.get(socket.data.roomCode);
    if (!game) return cb && cb({ ok: false, reason: 'No room' });
    const r = game.nextHand(socket.id);
    cb && cb(r);
    broadcastState(socket.data.roomCode);
  });

  socket.on('chat', ({ text }) => {
    const code = socket.data.roomCode;
    const game = rooms.get(code);
    if (!game) return;
    const me = game.players.find(p => p.id === socket.id);
    if (!me) return;
    const clean = String(text || '').slice(0, 200);
    if (!clean.trim()) return;
    io.to(code).emit('chat', { name: me.name, text: clean, ts: Date.now() });
  });

  socket.on('disconnect', () => {
    leaveRoomEverywhere(socket);
  });
});

server.listen(PORT, () => {
  console.log(`Continental server listening on http://localhost:${PORT}`);
});
