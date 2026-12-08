(function (root) {
  "use strict";

  var HANDS = {
    rock: { label: "グー" },
    scissors: { label: "チョキ" },
    paper: { label: "パー" },
  };

  var COMMANDS = {
    win: { label: "勝って", particle: "に" },
    lose: { label: "負けて", particle: "に" },
    draw: { label: "引き分けて", particle: "で" },
    notLose: { label: "負けないで", particle: "に" },
    notWin: { label: "勝たないで", particle: "に" },
    notDraw: { label: "引き分けないで", particle: "で" },
    askNumber: { label: "今何問目？", particle: "" },
    playNothing: { label: "何も出さないで！", particle: "" },
  };

  var HAND_IDS = Object.keys(HANDS);
  var COMMAND_IDS = Object.keys(COMMANDS);
  var BASIC_IDS = ["win", "lose", "draw"];
  var NEGATION_IDS = ["notLose", "notWin", "notDraw"];
  var LATE_IDS = ["notLose", "notWin", "notDraw", "lose", "draw", "askNumber", "playNothing"];

  // この手が勝つ相手。グーはチョキに勝ち、チョキはパーに勝ち、パーはグーに勝つ。
  var BEATS = { rock: "scissors", scissors: "paper", paper: "rock" };

  function winnerAgainst(opponent) {
    var ids = HAND_IDS;
    for (var i = 0; i < ids.length; i += 1) {
      if (BEATS[ids[i]] === opponent) return ids[i];
    }
    throw new Error("unknown hand: " + opponent);
  }

  function isNegation(command) {
    return NEGATION_IDS.indexOf(command) !== -1;
  }

  function showsHand(command) {
    return command !== "askNumber";
  }

  function hidesNumber(command) {
    return command === "askNumber";
  }

  function correctHands(opponent, command) {
    if (command === "askNumber" || command === "playNothing") return [];
    var win = winnerAgainst(opponent);
    var lose = BEATS[opponent];
    var draw = opponent;
    if (command === "win") return [win];
    if (command === "lose") return [lose];
    if (command === "draw") return [draw];
    if (command === "notLose") return [win, draw];
    if (command === "notWin") return [lose, draw];
    if (command === "notDraw") return [win, lose];
    throw new Error("unknown command: " + command);
  }

  function promptText(question) {
    var command = COMMANDS[question.command];
    if (!command.particle) return command.label;
    return HANDS[question.hand].label + command.particle + command.label;
  }

  // 拍の頭で読む指示。相手の手は画面にあるので、読みには入れない。
  function spokenLine(question) {
    if (question.command === "playNothing") return "何も出さないで";
    return COMMANDS[question.command].label;
  }

  function answerText(question, roundNumber) {
    if (question.command === "askNumber") return "第" + roundNumber + "問";
    if (question.command === "playNothing") return "出さない";
    return correctHands(question.hand, question.command)
      .map(function (id) { return HANDS[id].label; })
      .join(" か ");
  }

  function shuffle(items, random) {
    var next = items.slice();
    for (var i = next.length - 1; i > 0; i -= 1) {
      var j = Math.floor(random() * (i + 1));
      var tmp = next[i];
      next[i] = next[j];
      next[j] = tmp;
    }
    return next;
  }

  function take(bag, items, random, avoid) {
    if (bag.length === 0) {
      var next = shuffle(items, random);
      if (avoid && next.length > 1 && next[next.length - 1] === avoid) {
        var i = Math.floor(random() * (next.length - 1));
        var tmp = next[i];
        next[i] = next[next.length - 1];
        next[next.length - 1] = tmp;
      }
      for (var n = 0; n < next.length; n += 1) bag.push(next[n]);
    }
    return bag.pop();
  }

  function ensureBag(bags, key) {
    if (!bags[key]) bags[key] = [];
    return bags[key];
  }

  function pickCommand(bags, random, previousCommand, round) {
    if (round < 3) return take(ensureBag(bags, "basicCommands"), BASIC_IDS, random, previousCommand);
    // 負けないで系の直後は、いったん「勝って」に戻して崩す。最初の一回は必ず。
    if (isNegation(previousCommand)) {
      if (!bags.switchedToWin || random() < 0.55) {
        bags.switchedToWin = true;
        return "win";
      }
    }
    if (round < 5) return take(ensureBag(bags, "negationCommands"), NEGATION_IDS, random, previousCommand);
    return take(ensureBag(bags, "lateCommands"), LATE_IDS, random, previousCommand);
  }

  function createQuestion(bags, random, previousCommand, roundNumber) {
    var round = roundNumber || 99;
    return {
      hand: take(ensureBag(bags, "hands"), HAND_IDS, random),
      command: pickCommand(bags, random, previousCommand, round),
    };
  }

  var api = {
    HANDS: HANDS,
    COMMANDS: COMMANDS,
    HAND_IDS: HAND_IDS,
    COMMAND_IDS: COMMAND_IDS,
    BASIC_IDS: BASIC_IDS,
    NEGATION_IDS: NEGATION_IDS,
    isNegation: isNegation,
    showsHand: showsHand,
    hidesNumber: hidesNumber,
    correctHands: correctHands,
    promptText: promptText,
    spokenLine: spokenLine,
    answerText: answerText,
    shuffle: shuffle,
    take: take,
    createQuestion: createQuestion,
  };

  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Janken = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
