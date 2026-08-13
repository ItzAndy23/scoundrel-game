/**
 * Scoundrel.Main
 * Wires DOM events to the game engine (Scoundrel.State) and the renderer
 * (Scoundrel.Render), and owns the one mutable "current game" reference.
 */
(function () {
  'use strict';

  var Deck = window.Scoundrel.Deck;
  var State = window.Scoundrel.State;
  var Storage = window.Scoundrel.Storage;
  var Render = window.Scoundrel.Render;

  var state = null;

  function reducedMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function persistAndRender() {
    Storage.save(state);
    Render.renderAll(state, handlers);
    if (state.status !== 'playing') {
      Render.showEndDialog(state, startNewGame);
    }
  }

  // Small "punch" delay so a clicked card visibly reacts before the room
  // grid re-renders out from under it. Skipped entirely under
  // prefers-reduced-motion.
  function punchThenRun(domEl, fn) {
    if (!domEl || reducedMotion()) {
      fn();
      return;
    }
    domEl.classList.add('is-resolving');
    var grid = document.getElementById('room-grid');
    grid.classList.add('is-busy');
    window.setTimeout(function () {
      grid.classList.remove('is-busy');
      fn();
    }, 150);
  }

  var handlers = {
    onCardClick: function (cardId, domEl) {
      if (state.status !== 'playing') return;

      var pending = state.pendingMonster;
      if (pending && pending.id !== cardId) return; // must resolve the pending fight first

      var result = State.resolveCard(state, cardId);
      if (!result.ok) return;

      if (result.needsChoice) {
        // Not a terminal action yet — just show the choice dialog. Re-render
        // now so the card visually locks (pendingMonster is already set).
        Render.renderAll(state, handlers);
        Render.showChoiceDialog(result.card, state.weapon,
          function () { punchThenRun(domEl, function () {
            State.resolveCard(state, cardId, false);
            persistAndRender();
          }); },
          function () { punchThenRun(domEl, function () {
            State.resolveCard(state, cardId, true);
            persistAndRender();
          }); });
        return;
      }

      punchThenRun(domEl, persistAndRender);
    }
  };

  function startNewGame() {
    state = State.newGame(Deck.randomSeed());
    Render.reset();
    Render.resetLog();
    Storage.save(state);
    Render.renderAll(state, handlers);
  }

  function restartSameSeed() {
    if (!state) return;
    state = State.newGame(state.seed);
    Render.reset();
    Render.resetLog();
    Storage.save(state);
    Render.renderAll(state, handlers);
  }

  function tryAvoid() {
    var result = State.avoidRoom(state);
    if (result.ok) persistAndRender();
  }

  function bindEvents() {
    document.getElementById('btn-new-game').addEventListener('click', startNewGame);
    document.getElementById('btn-restart').addEventListener('click', restartSameSeed);
    document.getElementById('btn-avoid').addEventListener('click', tryAvoid);

    var helpDialog = document.getElementById('help-dialog');
    document.getElementById('btn-help').addEventListener('click', function () {
      helpDialog.showModal();
    });
    document.getElementById('btn-close-help').addEventListener('click', function () {
      helpDialog.close();
    });

    document.getElementById('btn-copy-state').addEventListener('click', function () {
      var text = JSON.stringify(state, null, 2);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).catch(function () {});
      }
    });

    // Clicking a dialog's own backdrop closes it (native <dialog> only closes
    // via Escape / explicit close() otherwise).
    document.querySelectorAll('dialog').forEach(function (dialog) {
      dialog.addEventListener('click', function (e) {
        if (e.target === dialog) dialog.close();
      });
    });
  }

  function init() {
    var saved = Storage.load();
    if (saved && saved.status === 'playing') {
      state = saved;
    } else {
      state = State.newGame(Deck.randomSeed());
    }
    bindEvents();
    Render.renderAll(state, handlers);
    Storage.save(state);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
