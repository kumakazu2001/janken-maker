(function (root) {
  "use strict";

  var MARKS = { rock: "✊", scissors: "✌️", paper: "✋" };

  function handMark(id) {
    return '<span class="hand-emoji" aria-hidden="true">' + (MARKS[id] || "") + "</span>";
  }

  var api = { handMark: handMark };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.JankenIcons = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
