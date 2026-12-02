const assert = require("node:assert/strict");
const {test} = require("node:test");
const {parseLabNumbers, summarize} = require("./progress-model.cjs");

test("parts, lists and ranges become unique integer lab numbers", () => {
    assert.deepEqual(parseLabNumbers("№1–4, 4.1, 4.2; 6, 8"), [1, 2, 3, 4, 6, 8]);
    assert.deepEqual(parseLabNumbers("4.1, 4.2, 4.3"), [4]);
    assert.deepEqual(parseLabNumbers("1,3,5"), [1, 3, 5]);
});

test("invalid and oversized plans are rejected", () => {
    for (const value of ["", "0", "-1", "4-1", "1-501", "1000000", "1,,3", "abc", "1.2-3.4"]) {
        assert.throws(() => parseLabNumbers(value), undefined, value);
    }
});

test("progress excludes hidden labs and handles an empty plan", () => {
    assert.deepEqual(summarize([]), {total: 0, completed: 0, percent: 0});
    assert.deepEqual(summarize([
        {completed: true, hidden: false}, {completed: false, hidden: false}, {completed: true, hidden: true}
    ]), {total: 2, completed: 1, percent: 50});
});
