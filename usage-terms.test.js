import test from "node:test";
import assert from "node:assert/strict";
import { readTerms, acceptTerms, requireTerms, TERMS_KEY, TERMS_VERSION } from "./usage-terms.js";

test("terms acceptance stores only a public version locally and fails closed", async () => {
  const values = {}, runtime = {};
  const storage = {
    get(keys, callback) { callback(values); },
    set(next, callback) { Object.assign(values, next); callback(); }
  };
  assert.equal(await readTerms(storage, runtime), false);
  values[TERMS_KEY] = "old";
  assert.equal(await readTerms(storage, runtime), false);
  await acceptTerms(storage, runtime);
  assert.deepEqual(values, { [TERMS_KEY]: TERMS_VERSION });
  assert.equal(await readTerms(storage, runtime), true);
  runtime.lastError = { message: "Storage denied" };
  assert.equal(await readTerms(storage, runtime), false);
  await assert.rejects(acceptTerms(storage, runtime));
});

test("market use requires current local acceptance", async t => {
  const previous = globalThis.chrome;
  t.after(() => { globalThis.chrome = previous; });
  let accepted = false;
  globalThis.chrome = { runtime: {}, storage: { local: {
    get(keys, callback) { callback({ [TERMS_KEY]: accepted ? TERMS_VERSION : undefined }); }
  } } };
  await assert.rejects(requireTerms());
  accepted = true;
  await requireTerms();
});
