const WebSocket = require('ws');

const port = Number(process.env.PORT || 2567);
const wss = new WebSocket.Server({ host: '0.0.0.0', port });
const rooms = new Map();
let playerCounter = 0;

function createPlayerId() {
  playerCounter += 1;
  return `player-${playerCounter}`;
}

function getRoom(roomId) {
  if (!rooms.has(roomId)) {
    rooms.set(roomId, {
      host: null,
      clients: new Map(),
    });
  }
  return rooms.get(roomId);
}

function send(socket, message) {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(message));
  }
}

function broadcastToClients(room, message, exceptPlayerId) {
  room.clients.forEach((clientSocket, playerId) => {
    if (playerId !== exceptPlayerId) {
      send(clientSocket, message);
    }
  });
}

function cleanupRoom(roomId) {
  const room = rooms.get(roomId);
  if (!room) return;
  if (room.host === null && room.clients.size === 0) {
    rooms.delete(roomId);
  }
}

wss.on('connection', (socket) => {
  socket.playerId = createPlayerId();
  socket.roomId = null;
  socket.role = null;

  socket.on('message', (raw) => {
    let message;
    try {
      message = JSON.parse(raw.toString());
    } catch (error) {
      return;
    }

    if (message.type === 'join_room') {
      const room = getRoom(message.roomId);
      socket.roomId = message.roomId;
      socket.role = message.role;

      if (message.role === 'host') {
        if (room.host !== null) {
          send(socket, { type: 'host_exists' });
          return;
        }
        room.host = socket;
      } else {
        room.clients.set(socket.playerId, socket);
        if (room.host !== null) {
          send(room.host, { type: 'peer_joined', playerId: socket.playerId });
        } else {
          send(socket, { type: 'host_unavailable' });
        }
      }

      send(socket, {
        type: 'assign_player',
        playerId: socket.playerId,
        roomId: message.roomId,
        role: message.role,
      });
      return;
    }

    if (socket.roomId === null) return;
    const room = rooms.get(socket.roomId);
    if (!room) return;

    if (message.type === 'input_update' && socket.role === 'client') {
      if (room.host !== null) {
        send(room.host, {
          type: 'input_update',
          playerId: socket.playerId,
          state: message.state,
        });
      }
      return;
    }

    if ((message.type === 'world_snapshot' || message.type === 'launch_scenario' || message.type === 'restart_scenario') && socket.role === 'host') {
      broadcastToClients(room, message);
      return;
    }
  });

  socket.on('close', () => {
    if (socket.roomId === null) return;
    const room = rooms.get(socket.roomId);
    if (!room) return;

    if (socket.role === 'host') {
      room.host = null;
      broadcastToClients(room, { type: 'host_unavailable' });
    } else {
      room.clients.delete(socket.playerId);
      if (room.host !== null) {
        send(room.host, { type: 'peer_left', playerId: socket.playerId });
      }
    }

    cleanupRoom(socket.roomId);
  });
});

console.log(`Sketchbook LAN relay listening on ws://0.0.0.0:${port}`);
