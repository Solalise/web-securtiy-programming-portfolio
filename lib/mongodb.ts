import mongoose, { type Mongoose } from "mongoose";

import { configureMongoDns } from "@/mongodb-dns.cjs";
import { getMongoUri } from "@/lib/server-env";

type MongooseCache = {
  connection: Mongoose | null;
  promise: Promise<Mongoose> | null;
};

const globalForMongoose = globalThis as typeof globalThis & {
  mongooseCache?: MongooseCache;
};

const cache = globalForMongoose.mongooseCache ?? {
  connection: null,
  promise: null,
};

globalForMongoose.mongooseCache = cache;

export async function connectDB(): Promise<Mongoose> {
  const uri = getMongoUri();
  if (cache.connection) {
    return cache.connection;
  }

  if (!cache.promise) {
    configureMongoDns();
    cache.promise = mongoose.connect(uri);
  }

  try {
    cache.connection = await cache.promise;
  } catch (error: unknown) {
    cache.promise = null;
    throw error;
  }

  return cache.connection;
}
