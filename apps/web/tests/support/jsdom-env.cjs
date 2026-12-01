// jsdom lacks the fetch classes (openapi-fetch) and TextEncoder/TextDecoder (React Router);
// borrow Node's.
const { TestEnvironment } = require('jest-environment-jsdom');

module.exports = class JsdomWithFetch extends TestEnvironment {
  constructor(config, context) {
    super(config, context);
    const names = [
      'fetch',
      'Request',
      'Response',
      'Headers',
      'ReadableStream',
      'TextEncoder',
      'TextDecoder',
    ];
    for (const name of names) {
      this.global[name] = globalThis[name];
    }
  }
};
