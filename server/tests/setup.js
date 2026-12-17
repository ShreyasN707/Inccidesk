const mongoose = require('mongoose');
const models = require('../src/models');

// Uses TEST_MONGO_URI if set (CI / local mongod), otherwise a throwaway in-memory server.
let mongod;
beforeAll(async () => {
  let uri = process.env.TEST_MONGO_URI;
  if (!uri) {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    mongod = await MongoMemoryServer.create();
    uri = mongod.getUri();
  }
  await mongoose.connect(uri);
  await Promise.all(Object.values(models).map((m) => m.init())); // indexes must exist before tests
});
afterEach(() => Promise.all(Object.values(models).map((m) => m.deleteMany({}))));
afterAll(async () => { await mongoose.disconnect(); if (mongod) await mongod.stop(); });
