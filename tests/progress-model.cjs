const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const context = {module: {exports: {}}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../js/progress.js"), "utf8"), context);
// Convert cross-realm objects into the test runner's realm.
module.exports = Object.fromEntries(Object.entries(context.module.exports).map(([name, fn]) =>
    [name, (...args) => JSON.parse(JSON.stringify(fn(...args)))]
));
