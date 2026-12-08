import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { plan } = require("./rhythm.js");

test("1問は4拍子が2小節", () => {
  assert.equal(plan(0).slot, "a");
  assert.equal(plan(0).phase, "call");
  assert.equal(plan(0).quarter, 0);
  assert.equal(plan(1).slot, "b");
  assert.equal(plan(1).quarter, 1);
  assert.equal(plan(2).say, "");
  assert.equal(plan(2).quarter, 2);
  assert.equal(plan(3).say, "");
  assert.equal(plan(3).quarter, 3);

  assert.equal(plan(4).say, "じゃん");
  assert.equal(plan(4).quarter, 0);
  assert.equal(plan(4).phase, "throw");
  assert.equal(plan(5).say, "けん");
  assert.equal(plan(5).quarter, 1);
  assert.equal(plan(6).say, "ぽん");
  assert.equal(plan(6).hit, true);
  assert.equal(plan(6).showHand, true);
  assert.equal(plan(6).quarter, 2);
  assert.equal(plan(4).showHand, false);
  assert.equal(plan(7).say, "ぽん");
  assert.equal(plan(7).display, "ぽん");
  assert.equal(plan(7).showHand, true);
  assert.equal(plan(7).quarter, 3);
});

test("今何問目は3、2、1、どん", () => {
  assert.deepEqual([4, 5, 6, 7].map((beat) => plan(beat, "count").say), ["さん", "に", "いち", "どん"]);
  assert.deepEqual([4, 5, 6, 7].map((beat) => plan(beat, "count").display), ["3", "2", "1", "どん"]);
  assert.equal(plan(6, "count").showHand, false);
  assert.equal(plan(7, "count").hit, true);
  assert.equal(plan(7, "count").showHand, false);
});

test("開始のカウントも4拍", () => {
  assert.deepEqual(
    [-4, -3, -2, -1].map((beat) => plan(beat).say),
    ["いち", "に", "さん", "よん"],
  );
  assert.equal(plan(-4).quarter, 0);
  assert.equal(plan(-1).quarter, 3);
  assert.equal(plan(-2).phase, "count");
});
