import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  correctHands,
  promptText,
  spokenLine,
  answerText,
  createQuestion,
  HAND_IDS,
  NEGATION_IDS,
} = require("./logic.js");

const expected = {
  rock: {
    win: ["paper"],
    lose: ["scissors"],
    draw: ["rock"],
    notLose: ["paper", "rock"],
    notWin: ["scissors", "rock"],
    notDraw: ["paper", "scissors"],
  },
  scissors: {
    win: ["rock"],
    lose: ["paper"],
    draw: ["scissors"],
    notLose: ["rock", "scissors"],
    notWin: ["paper", "scissors"],
    notDraw: ["rock", "paper"],
  },
  paper: {
    win: ["scissors"],
    lose: ["rock"],
    draw: ["paper"],
    notLose: ["scissors", "paper"],
    notWin: ["rock", "paper"],
    notDraw: ["scissors", "rock"],
  },
};

for (const hand of Object.keys(expected)) {
  for (const command of Object.keys(expected[hand])) {
    test(`${hand} × ${command}`, () => {
      assert.deepEqual(correctHands(hand, command), expected[hand][command]);
    });
  }
}

test("お題の読み上げ", () => {
  assert.equal(promptText({ hand: "rock", command: "win" }), "グーに勝って");
  assert.equal(promptText({ hand: "paper", command: "draw" }), "パーで引き分けて");
  assert.equal(promptText({ hand: "scissors", command: "notLose" }), "チョキに負けないで");
  assert.equal(promptText({ hand: "rock", command: "notDraw" }), "グーで引き分けないで");
  assert.equal(answerText({ hand: "rock", command: "notLose" }), "パー か グー");
  assert.equal(answerText({ hand: "scissors", command: "notWin" }), "パー か チョキ");
  assert.equal(answerText({ hand: "rock", command: "askNumber" }, 7), "第7問");
  assert.equal(answerText({ hand: "paper", command: "playNothing" }, 4), "出さない");
  assert.equal(promptText({ hand: "rock", command: "askNumber" }), "今何問目？");
  assert.equal(promptText({ hand: "scissors", command: "playNothing" }), "何も出さないで！");
});

test("読み上げは指示だけ", () => {
  const labels = {
    win: "勝って",
    lose: "負けて",
    draw: "引き分けて",
    notLose: "負けないで",
    notWin: "勝たないで",
    notDraw: "引き分けないで",
  };
  for (const hand of HAND_IDS) {
    for (const command of Object.keys(labels)) {
      assert.equal(spokenLine({ hand, command }), labels[command]);
    }
  }
  assert.equal(spokenLine({ hand: "rock", command: "askNumber" }), "今何問目？");
  assert.equal(spokenLine({ hand: "scissors", command: "playNothing" }), "何も出さないで");
});

function emptyBags() {
  return { hands: [], basicCommands: [], negationCommands: [], lateCommands: [] };
}

test("1問目と2問目は変化球を出さない", () => {
  for (let trial = 0; trial < 20; trial += 1) {
    const bags = emptyBags();
    let prev;
    for (let round = 1; round <= 2; round += 1) {
      const question = createQuestion(bags, Math.random, prev, round);
      assert.ok(["win", "lose", "draw"].includes(question.command));
      assert.notEqual(question.command, prev);
      prev = question.command;
    }
  }
});

test("3問目は負けないで系、その次は勝って", () => {
  for (let trial = 0; trial < 20; trial += 1) {
    const bags = emptyBags();
    let prev;
    for (let round = 1; round <= 2; round += 1) {
      prev = createQuestion(bags, Math.random, prev, round).command;
    }
    const third = createQuestion(bags, Math.random, prev, 3);
    assert.ok(NEGATION_IDS.includes(third.command));
    const fourth = createQuestion(bags, () => 0.99, third.command, 4);
    assert.equal(fourth.command, "win");
  }
});

test("今何問目と何も出さないでは5問目以降", () => {
  const metas = new Set(["askNumber", "playNothing"]);
  for (let trial = 0; trial < 30; trial += 1) {
    const bags = emptyBags();
    let prev;
    for (let round = 1; round <= 4; round += 1) {
      const question = createQuestion(bags, Math.random, prev, round);
      assert.equal(metas.has(question.command), false);
      prev = question.command;
    }
  }
  let sawNumber = false;
  let sawNothing = false;
  for (let trial = 0; trial < 40 && !(sawNumber && sawNothing); trial += 1) {
    const bags = emptyBags();
    let prev;
    for (let round = 1; round <= 24; round += 1) {
      const question = createQuestion(bags, Math.random, prev, round);
      if (question.command === "askNumber") sawNumber = true;
      if (question.command === "playNothing") sawNothing = true;
      prev = question.command;
    }
  }
  assert.equal(sawNumber, true);
  assert.equal(sawNothing, true);
});

test("指示が連続しない", () => {
  const bags = emptyBags();
  let prev;
  for (let round = 1; round <= 36; round += 1) {
    const question = createQuestion(bags, Math.random, prev, round);
    assert.notEqual(question.command, prev);
    prev = question.command;
  }
});
