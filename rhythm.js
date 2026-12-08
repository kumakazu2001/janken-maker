(function (root) {
  "use strict";

  // 4拍子。1問は2小節（8拍）。テンポは 72。
  // 1小節: 指示だけ。手は出さない。
  // 2小節: じゃん / けん / ぽん（ここで手が出る） / ぽん
  // 今何問目の2小節は さん / に / いち / どん
  // 開始時だけ いち に さん よん。
  var BPM = 72;
  var COUNT_IN = ["いち", "に", "さん", "よん"];
  var THROW = ["じゃん", "けん", "ぽん", "ぽん"];
  var COUNTDOWN_SAY = ["さん", "に", "いち", "どん"];
  var COUNTDOWN_SHOW = ["3", "2", "1", "どん"];

  function plan(beat, cue) {
    var quarter = beat < 0 ? beat + 4 : beat % 4;
    var phase = beat < 0 ? "count" : beat < 4 ? "call" : "throw";
    var say = "";
    var display = "";
    var slot = "";
    var hit = false;
    var showHand = false;
    if (beat < 0) {
      say = COUNT_IN[beat + 4];
      display = say;
      slot = "count";
    } else if (beat === 0) {
      slot = "a";
    } else if (beat === 1) {
      slot = "b";
    } else if (beat >= 4 && beat <= 7) {
      var index = beat - 4;
      slot = "throw";
      if (cue === "count") {
        say = COUNTDOWN_SAY[index];
        display = COUNTDOWN_SHOW[index];
        hit = beat === 7;
      } else {
        say = THROW[index];
        display = say;
        hit = beat >= 6;
        showHand = beat >= 6;
      }
    }
    return {
      quarter: quarter,
      phase: phase,
      say: say,
      slot: slot,
      hit: hit,
      display: display,
      showHand: showHand,
    };
  }

  function createConductor(hooks) {
    var audio = null;
    var usingAudio = false;
    var origin = 0;
    var generation = 0;
    var running = false;
    var advanceNext = false;
    var voice = null;
    var nextTime = 0;
    var nextBeat = 0;
    var phraseCue = "janken";
    var timer = 0;
    var speakTimer = 0;
    var beatSeconds = 60 / BPM;

    function clockNow() {
      if (usingAudio && audio) return audio.currentTime;
      return (performance.now() - origin) / 1000;
    }

    function ensureAudio() {
      if (audio) return audio;
      var AC = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
      if (!AC) return null;
      try { audio = new AC(); } catch (e) { audio = null; }
      return audio;
    }

    function pickVoice() {
      var synth = speech();
      if (!synth) return null;
      var voices = synth.getVoices ? synth.getVoices() : [];
      var fallback = null;
      for (var i = 0; i < voices.length; i += 1) {
        var item = voices[i];
        var lang = (item.lang || "").toLowerCase();
        if (lang.indexOf("ja") !== 0) continue;
        if (!fallback) fallback = item;
        if (/kyoko|otoya|nanami|haruka|google 日本語/i.test(item.name || "")) return item;
      }
      return fallback;
    }

    function speech() {
      if (typeof window === "undefined" || !window.speechSynthesis) return null;
      return window.speechSynthesis;
    }

    function watchVoices() {
      var synth = speech();
      if (!synth) return;
      var grab = function () { voice = pickVoice(); };
      if (synth.addEventListener) synth.addEventListener("voiceschanged", grab);
      grab();
    }

    function unlock() {
      var ctx = ensureAudio();
      if (ctx && ctx.state === "suspended") {
        var pending = ctx.resume();
        if (pending && pending.catch) pending.catch(function () {});
      }
      if (!voice) voice = pickVoice();
    }

    function rateFor(text, slot) {
      if (slot === "throw" || slot === "count") return 1.15;
      var n = text ? text.length : 0;
      if (n >= 7) return 1.4;
      if (n >= 5) return 1.28;
      if (n >= 4) return 1.16;
      return 1.08;
    }

    function speak(text, slot, gen) {
      var synth = speech();
      if (!synth || !text) return;
      window.clearTimeout(speakTimer);
      synth.cancel();
      speakTimer = window.setTimeout(function () {
        if (gen !== generation || !running) return;
        var utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = "ja-JP";
        utterance.rate = rateFor(text, slot);
        utterance.pitch = text === "ぽん" ? 1.12 : text === "どん" ? 0.82 : 1;
        if (text === "どん") utterance.rate = 0.95;
        utterance.volume = 1;
        if (!voice) voice = pickVoice();
        if (voice) utterance.voice = voice;
        if (synth.paused) synth.resume();
        synth.speak(utterance);
      }, 30);
    }

    function tick(time, kind) {
      if (!usingAudio || !audio) return;
      var at = Math.max(time, audio.currentTime + 0.001);
      var osc = audio.createOscillator();
      var gain = audio.createGain();
      var heavy = kind === "pon" || kind === "don";
      var freq = kind === "don" ? 120 : kind === "pon" ? 210 : kind === "accent" ? 680 : 460;
      osc.type = heavy ? "triangle" : "sine";
      osc.frequency.setValueAtTime(freq, at);
      if (kind === "don") osc.frequency.exponentialRampToValueAtTime(48, at + 0.2);
      else if (!heavy) osc.frequency.exponentialRampToValueAtTime(freq * 0.55, at + 0.045);
      var vol = kind === "don" ? 0.3 : kind === "accent" ? 0.11 : kind === "pon" ? 0.08 : 0.04;
      gain.gain.setValueAtTime(vol, at);
      gain.gain.exponentialRampToValueAtTime(0.0008, at + (kind === "don" ? 0.34 : kind === "pon" ? 0.16 : 0.05));
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(at);
      osc.stop(at + (kind === "don" ? 0.36 : 0.2));
    }

    function scheduleClick(time, beat) {
      var quarter = beat < 0 ? beat + 4 : beat % 4;
      var kind = "soft";
      if (phraseCue === "count" && beat === 7) kind = "don";
      else if (phraseCue !== "count" && (beat === 6 || beat === 7)) kind = "pon";
      else if (quarter === 0) kind = "accent";
      try { tick(time, kind); } catch (e) { /* ignore */ }
    }

    function fire(beat) {
      if (beat === 0) {
        var advance = advanceNext;
        advanceNext = true;
        if (advance) hooks.advance();
        else if (hooks.show) hooks.show();
        phraseCue = (hooks.cue && hooks.cue()) || "janken";
      }
      var mark = plan(beat, phraseCue);
      if (beat === 0) mark.say = (hooks.say && hooks.say("a")) || "";
      if (hooks.mark) hooks.mark(mark);
      if (mark.say) speak(mark.say, mark.slot, generation);
    }

    function pump() {
      if (!running) return;
      var gen = generation;
      var horizon = clockNow() + 0.16;
      while (nextTime < horizon) {
        scheduleClick(nextTime, nextBeat);
        arm(nextTime, nextBeat, gen);
        nextBeat += 1;
        if (nextBeat >= 8) nextBeat = 0;
        nextTime += beatSeconds;
      }
      timer = window.setTimeout(function () {
        if (gen !== generation) return;
        pump();
      }, 25);
    }

    function arm(time, beat, gen) {
      var delay = Math.max(0, (time - clockNow()) * 1000 - 40);
      window.setTimeout(function () {
        if (gen !== generation || !running) return;
        fire(beat);
      }, delay);
    }

    function begin(countIn) {
      generation += 1;
      window.clearTimeout(timer);
      window.clearTimeout(speakTimer);
      var synth = speech();
      if (synth) synth.cancel();
      var ctx = ensureAudio();
      usingAudio = !!ctx;
      if (!usingAudio) origin = performance.now();
      if (ctx && ctx.state === "suspended") {
        var pending = ctx.resume();
        if (pending && pending.catch) pending.catch(function () {});
      }
      running = true;
      advanceNext = false;
      nextBeat = countIn ? -4 : 0;
      nextTime = clockNow() + 0.08;
      pump();
    }

    function start(countIn) {
      begin(!!countIn);
      unlock();
    }

    function stop() {
      generation += 1;
      running = false;
      window.clearTimeout(timer);
      window.clearTimeout(speakTimer);
      var synth = speech();
      if (synth) synth.cancel();
      if (hooks.idle) hooks.idle();
    }

    function rewind() {
      begin(false);
      unlock();
    }

    watchVoices();

    return {
      start: start,
      stop: stop,
      rewind: rewind,
      unlock: unlock,
      isRunning: function () { return running; },
      blocked: function () { return !!(audio && audio.state === "suspended"); },
    };
  }

  var api = {
    BPM: BPM,
    plan: plan,
    createConductor: createConductor,
  };

  if (typeof module === "object" && module.exports) module.exports = api;
  else root.JankenRhythm = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
