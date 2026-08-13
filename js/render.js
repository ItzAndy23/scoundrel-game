/**
 * Scoundrel.Render
 * Everything that touches the DOM: HUD, room grid (with flip-in animation),
 * action log, and the debug panel. Pure presentation — no game rules live
 * here. main.js calls renderAll(state, handlers) after every state change.
 */
(function (global) {
  'use strict';

  var Deck = global.Scoundrel.Deck;
  var State = global.Scoundrel.State;

  // Card ids that have already played their flip-in animation. Lives for the
  // lifetime of the page load; reset() clears it for a fresh game.
  var revealedIds = {};

  function reset() {
    revealedIds = {};
  }

  function el(id) {
    return document.getElementById(id);
  }

  function renderAll(state, handlers) {
    renderHUD(state);
    renderRoom(state, handlers);
    renderLog(state);
    renderDebug(state);
  }

  // ---------------------------------------------------------------------
  // HUD
  // ---------------------------------------------------------------------

  function renderHUD(state) {
    var pct = Math.round((state.health / state.maxHealth) * 100);
    var fill = el('health-fill');
    fill.style.width = pct + '%';
    fill.classList.remove('health-bar__fill--ok', 'health-bar__fill--warn', 'health-bar__fill--crit');
    fill.classList.add(pct > 50 ? 'health-bar__fill--ok' : (pct > 25 ? 'health-bar__fill--warn' : 'health-bar__fill--crit'));
    el('health-value').textContent = state.health + ' / ' + state.maxHealth;
    var healthBar = document.querySelector('.health-bar');
    healthBar.setAttribute('aria-valuenow', String(state.health));
    healthBar.setAttribute('aria-valuemin', '0');
    healthBar.setAttribute('aria-valuemax', String(state.maxHealth));

    var weaponCardEl = el('weapon-card');
    var weaponMetaEl = el('weapon-meta');
    var weaponPanel = el('weapon-panel');
    if (state.weapon) {
      weaponCardEl.textContent = state.weapon.card.symbol + state.weapon.card.label;
      weaponPanel.classList.add('weapon-panel--armed');
      var last = state.weapon.lastDefeated === null ? '—' : state.weapon.lastDefeated;
      weaponMetaEl.textContent = 'Last defeated: ' + last + ' · Stack: ' + state.weapon.stack.length;
    } else {
      weaponCardEl.textContent = '—';
      weaponPanel.classList.remove('weapon-panel--armed');
      weaponMetaEl.textContent = 'No weapon equipped';
    }

    el('turn-value').textContent = String(state.turn);
    el('deck-count').textContent = String(state.deck.length);
    el('discard-count').textContent = String(state.discard.length);

    var avoidBtn = el('btn-avoid');
    var avoidHint = el('avoid-hint');
    var allowed = State.canAvoid(state);
    avoidBtn.disabled = !allowed;
    avoidBtn.setAttribute('aria-disabled', String(!allowed));
    avoidHint.textContent = State.avoidReason(state);

    var instructions = el('room-instructions');
    if (State.isFinalRoom(state) && state.status === 'playing') {
      instructions.textContent = 'The deck is empty — resolve every remaining card to clear the dungeon.';
    } else {
      instructions.textContent = 'Resolve 3 of these 4 cards, in any order. The card you leave behind carries into the next room.';
    }
  }

  // ---------------------------------------------------------------------
  // Room grid
  // ---------------------------------------------------------------------

  function cardAriaLabel(card) {
    var suitName = Deck.SUIT_NAMES[card.suit];
    if (card.type === 'monster') {
      return suitName + ' ' + card.label + ', Monster. Deals up to ' + card.rank + ' damage.';
    }
    if (card.type === 'weapon') {
      return suitName + ' ' + card.label + ', Weapon. Reduces monster damage by ' + card.rank + '.';
    }
    return suitName + ' ' + card.label + ', Potion. Heals ' + card.rank + ' HP (first potion used this room only).';
  }

  function buildCardButton(card, state, handlers) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'card card--' + card.type;
    btn.dataset.cardId = card.id;
    btn.setAttribute('aria-label', cardAriaLabel(card));

    var locked = !!state.pendingMonster && state.pendingMonster.id !== card.id;
    var atCap = !state.pendingMonster && state.resolvedCount >= State.maxResolvesAllowed(state);
    if (state.status !== 'playing' || locked || atCap) {
      btn.disabled = true;
    }
    if (state.pendingMonster && state.pendingMonster.id === card.id) {
      btn.classList.add('card--pending');
    }

    btn.innerHTML =
      '<span class="card__inner">' +
        '<span class="card__face card__face--back" aria-hidden="true"></span>' +
        '<span class="card__face card__face--front">' +
          '<img class="card__art" src="' + card.image + '" alt="" aria-hidden="true">' +
          '<span class="card__corner card__corner--tl"><span class="card__rank">' + card.label + '</span><span class="card__suit">' + card.symbol + '</span></span>' +
          '<span class="card__corner card__corner--br"><span class="card__rank">' + card.label + '</span><span class="card__suit">' + card.symbol + '</span></span>' +
          '<span class="card__type">' + card.type + '</span>' +
        '</span>' +
      '</span>';

    // Missing/unadded artwork (e.g. heart.jpg, club-2.jpg, diamond-2.jpg not
    // yet dropped into assets/) should fall back to the plain colored card
    // face rather than showing a broken-image glyph.
    var art = btn.querySelector('.card__art');
    art.addEventListener('error', function () { art.style.display = 'none'; });

    btn.addEventListener('click', function () {
      handlers.onCardClick(card.id, btn);
    });

    return btn;
  }

  function renderRoom(state, handlers) {
    var grid = el('room-grid');
    grid.innerHTML = '';

    var slots = State.ROOM_SIZE;
    for (var i = 0; i < slots; i++) {
      var slot = document.createElement('div');
      slot.className = 'room-grid__slot';
      var card = state.room[i];
      if (card) {
        var btn = buildCardButton(card, state, handlers);
        slot.appendChild(btn);
        grid.appendChild(slot);

        if (revealedIds[card.id]) {
          btn.classList.add('is-revealed');
        } else {
          // Flip-in on first appearance: add the class a frame later so the
          // CSS transition actually runs instead of starting "revealed".
          revealedIds[card.id] = true;
          requestAnimationFrame(function (b) {
            return function () { b.classList.add('is-revealed'); };
          }(btn));
        }
      } else {
        slot.classList.add('room-grid__slot--empty');
        grid.appendChild(slot);
      }
    }
  }

  // ---------------------------------------------------------------------
  // Action log
  // ---------------------------------------------------------------------

  // Tracks the highest log entry id already appended to the DOM, so
  // renderLog only ever appends what's new instead of rebuilding the list.
  // main.js calls resetLog() whenever a fresh/loaded game replaces state.log
  // wholesale (New Game, Restart, initial load).
  var lastRenderedLogId = 0;

  function renderLog(state) {
    var list = el('log-list');
    state.log.forEach(function (entry) {
      if (entry.id <= lastRenderedLogId) return;
      var li = document.createElement('li');
      li.className = 'log-entry log-entry--' + entry.kind;
      li.textContent = 'Room ' + entry.turn + ' — ' + entry.text;
      list.appendChild(li);
      lastRenderedLogId = entry.id;
    });
    list.scrollTop = list.scrollHeight;
  }

  function resetLog() {
    lastRenderedLogId = 0;
    el('log-list').innerHTML = '';
  }

  // ---------------------------------------------------------------------
  // Debug panel
  // ---------------------------------------------------------------------

  function renderDebug(state) {
    el('debug-seed').textContent = String(state.seed);
    var list = el('debug-deck-order');
    list.innerHTML = '';
    state.deck.slice(0, 10).forEach(function (card) {
      var li = document.createElement('li');
      li.textContent = card.symbol + card.label + ' (' + card.type + ')';
      list.appendChild(li);
    });
  }

  // ---------------------------------------------------------------------
  // Dialogs
  // ---------------------------------------------------------------------

  function showChoiceDialog(card, weapon, onBare, onWeapon) {
    var dialog = el('choice-dialog');
    el('choice-description').textContent =
      'A ' + Deck.SUIT_NAMES[card.suit] + ' ' + card.label + ' blocks the way. Fight it bare-handed, or with your ' +
      weapon.card.symbol + weapon.card.label + '?';

    var bareBtn = el('btn-choice-bare');
    var weaponBtn = el('btn-choice-weapon');
    var weaponDmg = Math.max(0, card.rank - weapon.card.rank);

    bareBtn.textContent = 'Fight bare-handed (−' + card.rank + ' HP)';
    weaponBtn.textContent = weaponDmg <= 0
      ? 'Use ' + weapon.card.symbol + weapon.card.label + ' (defeats it, no damage)'
      : 'Use ' + weapon.card.symbol + weapon.card.label + ' (−' + weaponDmg + ' HP, not defeated)';

    function cleanup() {
      bareBtn.removeEventListener('click', bareHandler);
      weaponBtn.removeEventListener('click', weaponHandler);
      dialog.close();
    }
    function bareHandler() { cleanup(); onBare(); }
    function weaponHandler() { cleanup(); onWeapon(); }

    bareBtn.addEventListener('click', bareHandler);
    weaponBtn.addEventListener('click', weaponHandler);

    dialog.showModal();
    bareBtn.focus();
  }

  function showEndDialog(state, onNewGame) {
    var dialog = el('end-dialog');
    var title = el('end-title');
    var desc = el('end-description');

    if (state.status === 'won') {
      title.textContent = 'Victory! The dungeon is cleared.';
      desc.textContent = 'You escaped with ' + state.health + ' HP remaining. Final score: ' + state.score + '.';
    } else {
      var remaining = -state.score;
      title.textContent = 'You have fallen.';
      desc.textContent = 'The dungeon still held ' + remaining + ' worth of monsters. Final score: ' + state.score + '.';
    }

    var btn = el('btn-end-new-game');
    function cleanup() { btn.removeEventListener('click', handler); dialog.close(); }
    function handler() { cleanup(); onNewGame(); }
    btn.addEventListener('click', handler);

    dialog.showModal();
    btn.focus();
  }

  global.Scoundrel = global.Scoundrel || {};
  global.Scoundrel.Render = {
    reset: reset,
    resetLog: resetLog,
    renderAll: renderAll,
    renderHUD: renderHUD,
    renderRoom: renderRoom,
    renderLog: renderLog,
    renderDebug: renderDebug,
    showChoiceDialog: showChoiceDialog,
    showEndDialog: showEndDialog
  };
})(window);
