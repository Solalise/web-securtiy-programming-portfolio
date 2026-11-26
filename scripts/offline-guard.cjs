/* eslint-disable @typescript-eslint/no-require-imports -- Preloaded DB boundary for offline checks. */
const Module = require('node:module');
const original = Module._load;
const patched = new WeakSet();
const denied = () => Promise.reject(Error('Database access is disabled during offline verification.'));
const deniedSync = () => { throw Error('Database access is disabled during offline verification.'); };
Module._load = function (name, ...args) {
  const value = original.call(this, name, ...args);
  if (name === 'mongoose' && !patched.has(value)) {
    patched.add(value);
    const disconnectedConnection = value.Mongoose.prototype.createConnection;
    const createConnection = function (uri) {
      if (uri !== undefined) return deniedSync();
      return disconnectedConnection.call(this);
    };
    value.connect = denied; value.createConnection = createConnection;
    value.Mongoose.prototype.connect = denied; value.Mongoose.prototype.createConnection = createConnection;
    value.Connection.prototype.openUri = denied;
  }
  if (name === 'mongodb' && value.MongoClient) {
    value.MongoClient.connect = denied; value.MongoClient.prototype.connect = denied;
  }
  return value;
};
