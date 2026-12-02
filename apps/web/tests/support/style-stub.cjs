// CSS Modules in tests: every class name maps to itself, e.g. styles.button === 'button'.
module.exports = new Proxy({}, { get: (_target, key) => (key === '__esModule' ? false : key) });
