import mongoose from 'mongoose';

let memoryServer = null;
let dbMode = 'unconnected';
let lastDbError = null;
let listenersAttached = false;

export function maskMongoUri(uri) {
  if (!uri) return '(empty)';
  return String(uri).replace(/\/\/([^:@/]+):([^/]+)@/, '//$1:***@');
}

export function getDbMode() {
  if (mongoose.connection.readyState === 1) return dbMode;
  return dbMode === 'unconnected' ? 'disconnected' : `${dbMode}-disconnected`;
}

export function getDbDiagnostics() {
  return {
    connected: mongoose.connection.readyState === 1,
    readyState: mongoose.connection.readyState,
    mode: getDbMode(),
    lastError: lastDbError,
  };
}

function attachConnectionListeners() {
  if (listenersAttached) return;
  listenersAttached = true;

  mongoose.connection.on('connected', () => {
    lastDbError = null;
    console.log(`[MongoDB] Connected (mode=${dbMode}, host=${mongoose.connection.host})`);
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('[MongoDB] Disconnected from database.');
  });

  mongoose.connection.on('error', (err) => {
    lastDbError = err.message;
    console.error(`[MongoDB] Connection error: ${err.message}`);
  });
}

export async function connectDB({ uri, useInMemory = false } = {}) {
  if (mongoose.connection.readyState === 1) {
    return { mode: dbMode, host: mongoose.connection.host };
  }

  attachConnectionListeners();

  let targetUri = uri;
  if (useInMemory) {
    try {
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      memoryServer = await MongoMemoryServer.create();
      targetUri = memoryServer.getUri('krikbuzz_live');
      dbMode = 'in-memory';
    } catch (err) {
      lastDbError = err.message;
      const hint = String(err.message).includes('3221225781')
        ? 'Missing Windows Visual C++ 2015-2022 Redistributable (vcruntime140.dll). Install vc_redist.x64.exe or configure a MongoDB Atlas MONGODB_URI.'
        : 'Failed to launch mongodb-memory-server.';
      console.error(`[MongoDB] In-memory startup failed: ${hint}`);
      throw err;
    }
  } else {
    dbMode = targetUri?.includes('mongodb+srv://') ? 'atlas' : 'mongodb';
    console.log(`[MongoDB] Connecting (${dbMode}) -> ${maskMongoUri(targetUri)}`);
  }

  try {
    await mongoose.connect(targetUri, {
      autoIndex: true,
      serverSelectionTimeoutMS: 20000,
      family: 4,
    });
    lastDbError = null;
    return { mode: dbMode, host: mongoose.connection.host };
  } catch (err) {
    lastDbError = err.message;
    console.error(`[MongoDB] Connection failed (${maskMongoUri(targetUri)}): ${err.message}`);
    if (err?.reason?.servers) {
      for (const [addr, desc] of err.reason.servers.entries()) {
        console.error(`[MongoDB] Shard ${addr}: ${desc?.error?.message || desc?.type || 'unreachable'}`);
      }
    }
    console.error('[MongoDB] Configure a valid MONGODB_URI in backend/.env (Atlas recommended) or start a local mongod daemon.');
    throw err;
  }
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
  dbMode = 'unconnected';
}
