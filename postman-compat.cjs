// Resolve the legacy import only while loading the SDK's generator catalog.
const { registerHooks } = require("node:module");
const { pathToFileURL } = require("node:url");
const catalog =
  require.resolve("postman-collection/lib/superstring/dynamic-variables");
const parent = pathToFileURL(catalog).href;
const adapter = pathToFileURL(require.resolve("./generators.cjs")).href;
const hook = registerHooks({
  resolve(id, context, next) {
    if (id === "@faker-js/faker/locale/en" && context.parentURL === parent)
      return { shortCircuit: true, url: adapter };
    return next(id, context);
  },
});
try {
  module.exports = require(catalog);
} finally {
  hook.deregister();
}
