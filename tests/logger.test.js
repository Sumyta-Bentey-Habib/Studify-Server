const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createLogger, createRequestLogger } = require('../utils/logger');

function makeSink() {
  const records = { log: [], warn: [], error: [] };
  return {
    records,
    log: (...args) => records.log.push(args),
    warn: (...args) => records.warn.push(args),
    error: (...args) => records.error.push(args),
  };
}

test('createLogger formats info, warn, and error messages with stack traces', () => {
  const sink = makeSink();
  const log = createLogger(sink);

  log.info('Server started');
  log.warn('Missing token');
  log.error('Database failure', new Error('Connection refused'));

  assert.equal(sink.records.log.length, 1);
  assert.match(sink.records.log[0][0], /\[INFO\] Server started$/);

  assert.equal(sink.records.warn.length, 1);
  assert.match(sink.records.warn[0][0], /\[WARN\] Missing token$/);

  assert.equal(sink.records.error.length, 1);
  assert.match(sink.records.error[0][0], /\[ERROR\] Database failure$/);
  assert.match(sink.records.error[0][1], /Connection refused/);
});

test('createRequestLogger logs 2xx as info, 4xx as warn, and 5xx as error', () => {
  const sink = makeSink();
  const log = createLogger(sink);
  const middleware = createRequestLogger(log);

  function simulate(method, url, statusCode, body) {
    const req = { method, originalUrl: url };
    const res = new EventEmitter();
    res.statusCode = statusCode;
    res.locals = {};
    res.json = (payload) => payload;

    middleware(req, res, () => {
      if (body) res.json(body);
      res.emit('finish');
    });
  }

  simulate('GET', '/sessions', 200);
  simulate('GET', '/notes', 401, { message: 'Unauthorized: No token provided' });
  simulate('POST', '/users', 500, { message: 'Internal server error' });

  assert.equal(sink.records.log.length, 1);
  assert.match(sink.records.log[0][0], /GET \/sessions -> 200/);

  assert.equal(sink.records.warn.length, 1);
  assert.match(sink.records.warn[0][0], /GET \/notes -> 401 .*Unauthorized: No token provided/);

  assert.equal(sink.records.error.length, 1);
  assert.match(sink.records.error[0][0], /POST \/users -> 500 .*Internal server error/);
});
