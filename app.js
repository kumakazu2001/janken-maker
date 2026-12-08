(function () {
  "use strict";

  var J = globalThis.Janken;
  var Icons = globalThis.JankenIcons;
  var Rhythm = globalThis.JankenRhythm;
  if (!J || !Icons || !Rhythm) {
    document.body.textContent = "読み込みに失敗しました。index.html から開いてください。";
    return;
  }

  var KEY = "janken-maker-v4";
  var app = document.getElementById("app");
  var live = document.getElementById("live");
  var restartTimer = 0;
  var cursorTimer = 0;

  var state = {
    questions: [],
    index: 0,
    screen: "title",
    handBag: [],
    basicBag: [],
    negationBag: [],
    lateBag: [],
    switchedToWin: false,
    restartArmed: false,
    revealed: true,
    mode: "voice",
    frame: "call",
  };

  var carried = false;
  var conductor = Rhythm.createConductor({
    advance: function () { goNext(true); },
    show: function () {
      if (state.revealed) return;
      state.revealed = true;
      render();
    },
    say: lineFor,
    cue: cueFor,
    mark: paintBeat,
    idle: clearBeat,
  });

  restore();
  render();

  app.addEventListener("click", function (event) {
    var button = event.target.closest("[data-action]");
    if (button) {
      button.blur();
      act(button.dataset.action);
      return;
    }
    if (state.screen === "play") {
      if (usesVoice() && armRhythm()) return;
      goNext(false);
    }
  });

  document.addEventListener("keydown", onKey);

  var touchX = null;
  app.addEventListener("touchstart", function (event) {
    touchX = event.changedTouches[0].clientX;
  }, { passive: true });

  app.addEventListener("touchend", function (event) {
    if (touchX == null || state.screen !== "play") return;
    var dx = event.changedTouches[0].clientX - touchX;
    touchX = null;
    if (dx <= -56) {
      if (usesVoice() && armRhythm()) return;
      goNext(false);
    } else if (dx >= 56) goPrev();
  }, { passive: true });

  document.addEventListener("mousemove", armCursor);
  document.addEventListener("fullscreenchange", armCursor);
  document.addEventListener("visibilitychange", onVisibility);

  function act(action) {
    if (action === "start-voice") start("voice");
    else if (action === "start-manual") start("manual");
    else if (action === "switch-mode") switchMode();
    else if (action === "pause") pause();
    else if (action === "resume") resume();
    else if (action === "answers") showAnswers();
    else if (action === "back") backToPause();
    else if (action === "restart") onRestart();
    else if (action === "fullscreen") toggleFullscreen();
  }

  function onKey(event) {
    if (event.repeat) return;
    var key = event.key;

    if (key === "f" || key === "F") {
      event.preventDefault();
      toggleFullscreen();
      return;
    }

    if (state.screen === "title") {
      if (key === "Enter" || key === " " || key === "v" || key === "V") {
        event.preventDefault();
        start("voice");
      } else if (key === "m" || key === "M") {
        event.preventDefault();
        start("manual");
      }
      return;
    }

    if (state.screen === "play") {
      if (key === "m" || key === "M") {
        event.preventDefault();
        switchMode();
        return;
      }
      if (key === "ArrowRight" || key === " " || key === "Enter") {
        event.preventDefault();
        if (usesVoice() && armRhythm()) return;
        goNext(false);
      } else if (key === "ArrowLeft" || key === "Backspace") {
        event.preventDefault();
        goPrev();
      } else if (key === "p" || key === "P" || key === "Escape") {
        event.preventDefault();
        pause();
      }
      return;
    }

    if (state.screen === "pause") {
      if (key === "Enter" || key === "a" || key === "A") {
        event.preventDefault();
        showAnswers();
      } else if (key === "p" || key === "P" || key === "Escape") {
        event.preventDefault();
        resume();
      } else if (key === "r" || key === "R") {
        event.preventDefault();
        onRestart();
      } else if (key === "m" || key === "M") {
        event.preventDefault();
        switchMode();
      }
      return;
    }

    if (state.screen === "answers") {
      if (key === "Escape" || key === "Backspace" || key === "Enter") {
        event.preventDefault();
        backToPause();
      } else if (key === "p" || key === "P") {
        event.preventDefault();
        resume();
      } else if (key === "ArrowDown") {
        event.preventDefault();
        scrollRows(120);
      } else if (key === "ArrowUp") {
        event.preventDefault();
        scrollRows(-120);
      }
    }
  }

  function usesVoice() {
    return state.mode === "voice";
  }

  function start(mode) {
    if (mode !== "voice" && mode !== "manual") return;
    if (state.questions.length === 0) {
      state.questions.push(makeQuestion());
      state.index = 0;
    }
    state.mode = mode;
    state.screen = "play";
    state.revealed = mode !== "voice";
    state.frame = "call";
    state.restartArmed = false;
    commit();
    if (mode === "voice") conductor.start(true);
    else conductor.stop();
    requestFullscreen();
  }

  function switchMode() {
    carried = false;
    conductor.stop();
    state.mode = usesVoice() ? "manual" : "voice";
    state.screen = "play";
    state.revealed = true;
    state.frame = "call";
    state.restartArmed = false;
    commit();
    if (usesVoice()) conductor.start(false);
  }

  function showsHandNow() {
    var question = current();
    return !!(question && J.showsHand(question.command));
  }

  function goNext(fromClock) {
    if (state.screen !== "play") return;
    if (usesVoice() && !fromClock && !state.revealed) {
      state.revealed = true;
      commit();
      conductor.rewind();
      return;
    }
    if (!usesVoice() && !fromClock && showsHandNow() && state.frame !== "show") {
      state.frame = "show";
      commit();
      return;
    }
    if (state.index < state.questions.length - 1) state.index += 1;
    else {
      state.questions.push(makeQuestion());
      state.index += 1;
    }
    state.revealed = true;
    if (!usesVoice()) state.frame = "call";
    commit();
    if (usesVoice() && !fromClock) conductor.rewind();
  }

  function goPrev() {
    if (state.screen !== "play") return;
    if (!usesVoice() && state.frame === "show") {
      state.frame = "call";
      commit();
      return;
    }
    if (state.index === 0) return;
    state.index -= 1;
    state.revealed = true;
    if (!usesVoice()) state.frame = showsHandNow() ? "show" : "call";
    commit();
    if (usesVoice() && conductor.isRunning()) conductor.rewind();
  }

  function pause() {
    carried = false;
    conductor.stop();
    state.screen = "pause";
    state.restartArmed = false;
    commit();
  }

  function resume() {
    state.screen = "play";
    state.revealed = true;
    state.restartArmed = false;
    commit();
    if (usesVoice()) conductor.start(false);
  }

  function showAnswers() {
    carried = false;
    conductor.stop();
    state.screen = "answers";
    state.restartArmed = false;
    commit();
  }

  function backToPause() {
    state.screen = "pause";
    commit();
  }

  function onRestart() {
    if (!state.restartArmed) {
      state.restartArmed = true;
      render();
      window.clearTimeout(restartTimer);
      restartTimer = window.setTimeout(function () {
        state.restartArmed = false;
        if (state.screen === "pause") render();
      }, 2800);
      return;
    }
    window.clearTimeout(restartTimer);
    hardReset();
  }

  function hardReset() {
    carried = false;
    conductor.stop();
    try { sessionStorage.removeItem(KEY); } catch (e) { /* ignore */ }
    state.questions = [];
    state.index = 0;
    state.handBag = [];
    state.basicBag = [];
    state.negationBag = [];
    state.lateBag = [];
    state.switchedToWin = false;
    state.screen = "title";
    state.revealed = true;
    state.frame = "call";
    state.restartArmed = false;
    render();
  }

  function makeQuestion() {
    var prev = state.questions.length ? state.questions[state.questions.length - 1].command : undefined;
    var bags = {
      hands: state.handBag,
      basicCommands: state.basicBag,
      negationCommands: state.negationBag,
      lateCommands: state.lateBag,
      switchedToWin: state.switchedToWin,
    };
    var question = J.createQuestion(bags, Math.random, prev, state.questions.length + 1);
    state.switchedToWin = bags.switchedToWin;
    return question;
  }

  function current() {
    return state.questions[state.index];
  }

  function commit() {
    persist();
    render();
  }

  function render() {
    var question = current();
    document.body.dataset.screen = state.screen;
    if (question && J.showsHand(question.command) && (state.screen === "pause" || (state.screen === "play" && !usesVoice() && state.frame === "show"))) {
      document.body.dataset.hand = question.hand;
    } else {
      delete document.body.dataset.hand;
    }

    var html = "";
    var spoken = "";
    if (state.screen === "title") {
      html = renderTitle();
      spoken = "じゃんけん。声か、手動を選ぶと出題します。";
      document.title = "じゃんけん";
    } else if (state.screen === "play" && !state.revealed) {
      html = renderCount();
      spoken = "いち、に、さん、よん。";
      document.title = "じゃんけん";
    } else if (state.screen === "play") {
      html = renderPlay(question);
      if (J.hidesNumber(question.command)) {
        spoken = J.promptText(question);
        document.title = "今何問目？ · じゃんけん";
      } else {
        spoken = "第" + (state.index + 1) + "問。" + J.promptText(question) + "。";
        document.title = "第" + (state.index + 1) + "問 · じゃんけん";
      }
    } else if (state.screen === "pause") {
      html = renderPause(question);
      if (J.hidesNumber(question.command)) {
        spoken = "一時停止。今何問目？";
        document.title = "一時停止 · 今何問目？";
      } else {
        spoken = "一時停止。第" + (state.index + 1) + "問。";
        document.title = "一時停止 · 第" + (state.index + 1) + "問";
      }
    } else {
      html = renderAnswers();
      spoken = "正解。第1問から第" + state.questions.length + "問。";
      document.title = "正解 · 第" + state.questions.length + "問まで";
    }

    app.innerHTML = html;
    live.textContent = spoken;

    if (state.screen === "answers") {
      var currentRow = document.querySelector('.row[data-current="true"]');
      if (currentRow) currentRow.scrollIntoView({ block: "nearest" });
    }
  }

  function renderTitle() {
    return (
      '<section class="screen title">' +
        '<p class="eyebrow">余興</p>' +
        "<h1>じゃんけん</h1>" +
        '<div class="trio" aria-hidden="true">' +
          framedHand("rock") +
          framedHand("scissors") +
          framedHand("paper") +
        "</div>" +
        '<p class="lede">相手の手に、指示どおり出せ</p>' +
        '<p class="sub">声は4拍子。手動は指示の次に手</p>' +
        '<div class="actions">' +
          '<button class="btn-primary" type="button" data-action="start-voice">声ではじめる</button>' +
          '<button class="btn-ghost" type="button" data-action="start-manual">手動ではじめる</button>' +
        "</div>" +
        '<div class="hints">' +
          hint("Enter", "声") +
          hint("M", "手動") +
          hint("→", "次の問題") +
          hint("P", "止める") +
        "</div>" +
      "</section>"
    );
  }

  function renderPlay(question) {
    var command = J.COMMANDS[question.command];
    var hideNumber = J.hidesNumber(question.command);
    var awaitsHand = J.showsHand(question.command);
    var handNow = awaitsHand && !usesVoice() && state.frame === "show";
    return (
      '<section class="screen play' + (awaitsHand ? "" : " play-solo") + '">' +
        '<header class="topbar">' +
          (hideNumber
            ? '<p class="qnum qnum-blank" aria-hidden="true"></p>'
            : '<p class="qnum">第 <span class="qnum-n">' + (state.index + 1) + "</span> 問</p>") +
          '<button class="btn-quiet" type="button" data-action="pause">停止</button>' +
        "</header>" +
        '<h1 class="command" data-len="' + command.label.length + '">' + command.label + "</h1>" +
        (awaitsHand
          ? (handNow
              ? '<div class="play-body slam" data-ready="true">' + framedHand(question.hand) + "</div>"
              : '<div class="play-body" data-ready="false"></div>')
          : "") +
        (usesVoice() ? rhythmHtml(true) : "") +
      "</section>"
    );
  }

  function renderCount() {
    return (
      '<section class="screen play play-solo">' +
        '<header class="topbar">' +
          '<p class="qnum">せ〜の</p>' +
          '<button class="btn-quiet" type="button" data-action="pause">停止</button>' +
        "</header>" +
        '<h1 class="command count-word" data-len="2">いち</h1>' +
        rhythmHtml(false) +
      "</section>"
    );
  }

  function rhythmHtml(withCall) {
    return (
      '<div class="rhythm" aria-hidden="true">' +
        (withCall ? '<p class="throw-call"></p>' : "") +
        '<div class="beats"><span class="beat"></span><span class="beat"></span><span class="beat"></span><span class="beat"></span></div>' +
      "</div>"
    );
  }

  function lineFor(slot) {
    if (slot !== "a") return "";
    var question = current();
    if (!question) return "";
    return J.spokenLine(question);
  }

  function cueFor() {
    var question = current();
    return question && question.command === "askNumber" ? "count" : "janken";
  }

  function revealHand() {
    var slot = document.querySelector(".play-body");
    var question = current();
    if (!slot || !question || slot.dataset.ready === "true") return;
    if (!J.showsHand(question.command)) return;
    slot.dataset.ready = "true";
    slot.innerHTML = framedHand(question.hand);
    slot.classList.remove("slam");
    void slot.offsetWidth;
    slot.classList.add("slam");
    document.body.dataset.hand = question.hand;
  }

  function paintBeat(mark) {
    document.body.dataset.beat = String(mark.quarter);
    document.body.dataset.phase = mark.phase;
    if (mark.hit) document.body.dataset.hit = "1";
    else delete document.body.dataset.hit;

    var dots = document.querySelectorAll(".beat");
    for (var i = 0; i < dots.length; i += 1) {
      dots[i].classList.toggle("on", i === mark.quarter);
    }

    var countWord = document.querySelector(".count-word");
    if (countWord && mark.phase === "count") countWord.textContent = mark.display || mark.say;

    if (mark.showHand) revealHand();

    var call = document.querySelector(".throw-call");
    if (call) {
      call.textContent = mark.phase === "throw" ? mark.display : "";
      call.classList.toggle("hit", !!mark.hit);
      call.classList.toggle("don", mark.display === "どん");
    }

    var target = "";
    if (mark.slot === "a" || mark.slot === "count") target = ".command";
    else if (mark.slot === "throw") target = ".throw-call";
    if (target) pulse(target);
  }

  function pulse(selector) {
    var el = document.querySelector(selector);
    if (!el) return;
    el.classList.remove("tick");
    void el.offsetWidth;
    el.classList.add("tick");
  }

  function clearBeat() {
    delete document.body.dataset.beat;
    delete document.body.dataset.phase;
    delete document.body.dataset.hit;
  }

  function armRhythm() {
    if (!usesVoice()) return false;
    if (conductor.blocked()) {
      conductor.unlock();
      return true;
    }
    if (!conductor.isRunning()) {
      state.revealed = true;
      render();
      conductor.start(false);
      return true;
    }
    return false;
  }

  function onVisibility() {
    if (document.hidden) {
      if (usesVoice() && state.screen === "play" && conductor.isRunning()) {
        carried = true;
        conductor.stop();
      }
      return;
    }
    if (!carried || !usesVoice() || state.screen !== "play") {
      carried = false;
      return;
    }
    carried = false;
    state.revealed = true;
    render();
    conductor.start(false);
  }

  function renderPause(question) {
    var n = state.index + 1;
    var command = J.COMMANDS[question.command];
    var restartLabel = state.restartArmed ? "本当に最初から" : "最初から";
    var number = J.hidesNumber(question.command)
      ? ""
      : '<p class="paused-num">第 <span class="qnum-n">' + n + "</span> 問</p>";
    var hand = J.showsHand(question.command) ? framedHand(question.hand, "badge-pause") : "";
    return (
      '<section class="screen pause">' +
        "<h1>一時停止</h1>" +
        number +
        '<p class="paused-prompt" data-len="' + command.label.length + '">' + command.label + "</p>" +
        hand +
        '<div class="actions">' +
          '<button class="btn-primary" type="button" data-action="answers">正解を見る</button>' +
          '<button class="btn-ghost" type="button" data-action="resume">再開</button>' +
          '<button class="btn-ghost" type="button" data-action="switch-mode">' + (usesVoice() ? "手動に切り替え" : "声に切り替え") + "</button>" +
          '<button class="btn-text" type="button" data-action="restart">' + restartLabel + "</button>" +
        "</div>" +
        '<p class="keys-note">Enter 正解 · P 再開 · M 切り替え · R 最初から</p>' +
      "</section>"
    );
  }

  function renderAnswers() {
    var total = state.questions.length;
    var heading = total === 1 ? "第1問" : "第1問から第" + total + "問";
    var rows = "";
    for (var i = 0; i < total; i += 1) {
      rows += renderRow(state.questions[i], i, i === state.index);
    }
    return (
      '<section class="screen answers">' +
        '<header class="sheet-head">' +
          "<div>" +
            '<p class="kicker">正解</p>' +
            '<h1 class="sheet-title">' + heading + "</h1>" +
          "</div>" +
          '<button class="btn-quiet" type="button" data-action="back">出題に戻る</button>' +
        "</header>" +
        '<div class="cols" aria-hidden="true"><span>問</span><span>指示</span><span>相手</span><span>正解</span></div>' +
        '<div class="rows">' + rows + "</div>" +
      "</section>"
    );
  }

  function renderRow(question, index, isCurrent) {
    var round = index + 1;
    var chips = "";
    if (question.command === "askNumber" || question.command === "playNothing") {
      chips = '<span class="chip"><span>' + J.answerText(question, round) + "</span></span>";
    } else {
      var answers = J.correctHands(question.hand, question.command);
      for (var i = 0; i < answers.length; i += 1) {
        if (i > 0) chips += '<span class="or">か</span>';
        chips +=
          '<span class="chip">' +
          Icons.handMark(answers[i]) +
          "<span>" + J.HANDS[answers[i]].label + "</span>" +
          "</span>";
      }
    }
    var opponent = J.showsHand(question.command) ? framedHand(question.hand, "badge-mini") : '<p class="opponent-empty">—</p>';
    return (
      '<article class="row" data-hand="' + (J.showsHand(question.command) ? question.hand : "") + '" data-current="' + (isCurrent ? "true" : "false") + '">' +
        '<p class="qcol">第' + round + "問" + (isCurrent ? '<span class="now">いま</span>' : "") + "</p>" +
        '<p class="prompt">' + J.COMMANDS[question.command].label + "</p>" +
        opponent +
        '<div class="solutions">' + chips + "</div>" +
      "</article>"
    );
  }

  function framedHand(id, extra) {
    return '<div class="badge' + (extra ? " " + extra : "") + '" data-hand="' + id + '">' + Icons.handMark(id) + "</div>";
  }

  function hint(key, label) {
    return '<span class="hint"><span class="key">' + key + "</span>" + label + "</span>";
  }

  function scrollRows(delta) {
    var rows = document.querySelector(".rows");
    if (rows) rows.scrollBy({ top: delta });
  }

  function persist() {
    try {
      sessionStorage.setItem(KEY, JSON.stringify({
        questions: state.questions,
        index: state.index,
        screen: state.screen,
        handBag: state.handBag,
        basicBag: state.basicBag,
        negationBag: state.negationBag,
        lateBag: state.lateBag,
        switchedToWin: state.switchedToWin,
        mode: state.mode,
        frame: state.frame,
      }));
    } catch (e) { /* ignore */ }
  }

  function restore() {
    try {
      var raw = sessionStorage.getItem(KEY);
      if (!raw) return;
      var data = JSON.parse(raw);
      if (!Array.isArray(data.questions) || !data.questions.every(validQuestion)) return;
      if (!Number.isInteger(data.index)) return;
      state.questions = data.questions;
      state.index = clamp(data.index, 0, Math.max(0, data.questions.length - 1));
      state.handBag = Array.isArray(data.handBag) ? data.handBag : [];
      state.basicBag = Array.isArray(data.basicBag) ? data.basicBag : [];
      state.negationBag = Array.isArray(data.negationBag) ? data.negationBag : [];
      state.lateBag = Array.isArray(data.lateBag) ? data.lateBag : [];
      state.switchedToWin = data.switchedToWin === true;
      state.mode = data.mode === "manual" ? "manual" : "voice";
      state.frame = data.frame === "show" ? "show" : "call";
      state.screen = data.questions.length && knownScreen(data.screen) ? data.screen : "title";
      if (state.questions.length === 0) state.screen = "title";
    } catch (e) { /* ignore */ }
  }

  function validQuestion(question) {
    return question && J.HANDS[question.hand] && J.COMMANDS[question.command];
  }

  function knownScreen(screen) {
    return screen === "title" || screen === "play" || screen === "pause" || screen === "answers";
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function requestFullscreen() {
    var el = document.documentElement;
    var req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!req || document.fullscreenElement) return;
    try {
      var pending = req.call(el);
      if (pending && pending.catch) pending.catch(function () {});
    } catch (e) { /* ignore */ }
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) {
      var exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (exit) exit.call(document);
      return;
    }
    requestFullscreen();
  }

  function armCursor() {
    document.body.classList.remove("hide-cursor");
    window.clearTimeout(cursorTimer);
    if (document.fullscreenElement) {
      cursorTimer = window.setTimeout(function () {
        document.body.classList.add("hide-cursor");
      }, 1800);
    }
  }
})();
