/**
 * Scoundrel.Storage
 * Thin localStorage wrapper so a game survives a page refresh. Storage
 * failures (private browsing, quota, disabled storage) are swallowed —
 * persistence is a nice-to-have, never a hard requirement to play.
 */
(function (global) {
  'use strict';

  var KEY = 'scoundrel:save:v1';

  function save(state) {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      /* storage unavailable — ignore */
    }
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== global.Scoundrel.State.SAVE_VERSION) return null;
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function clear() {
    try {
      localStorage.removeItem(KEY);
    } catch (e) {
      /* ignore */
    }
  }

  global.Scoundrel = global.Scoundrel || {};
  global.Scoundrel.Storage = { save: save, load: load, clear: clear, KEY: KEY };
})(window);
