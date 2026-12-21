import mongoose from 'mongoose';

let memoryServer = null;
let dbMode = 'unconnected';

export function getDbMode() {
  return dbMode;
}

export async function connectDB({ uri, useInMemory = false } = {}) {
  if (mongoose.connection.readyState === 1) {
    return { mode: dbMode, uri: mongoose.connection.host };
  }

  let targetUri = uri;
  if (useInMemory) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    targetUri = memoryServer.getUri('krikbuzz_live');
    dbMode = 'in-memory';
  } else {
    dbMode = targetUri?.includes('mongodb+srv://') ? 'atlas' : 'mongodb';
  }

  await mongoose.connect(targetUri, {
    autoIndex: true,
    serverSelectionTimeoutMS: 10000,
  });

  return { mode: dbMode, host: mongoose.connection.host };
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
