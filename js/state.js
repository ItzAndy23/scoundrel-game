/**
 * Scoundrel.State
 * The game engine: state shape, room drawing, avoid/face logic, card
 * resolution, and end-game/scoring. Pure(ish) — every function takes the
 * state object and mutates it in place, then returns a small result object
 * describing what happened. main.js is responsible for re-rendering after
 * every call.
 */
(function (global) {
  'use strict';

  var Deck = global.Scoundrel.Deck;

  var MAX_HEALTH = 20;
  var ROOM_SIZE = 4;
  var MAX_RESOLVES_PER_ROOM = 3;
  var SAVE_VERSION = 1;

  // ---------------------------------------------------------------------
  // Construction
  // ---------------------------------------------------------------------

  function newGame(seed) {
    var rng = Deck.createRNG(seed);
    var deck = Deck.shuffle(Deck.buildDungeonDeck(), rng);

    var state = {
      version: SAVE_VERSION,
      seed: seed,
      deck: deck,
      discard: [],
      room: [],
      resolvedCount: 0,
      potionUsedThisRoom: false,
      avoidedLastRoom: false,
      weapon: null, // { card, lastDefeated: number|null, stack: card[] }
      health: MAX_HEALTH,
      maxHealth: MAX_HEALTH,
      turn: 1,
      pendingMonster: null, // { id } — a monster card awaiting a bare-hand/weapon choice
      status: 'playing', // 'playing' | 'won' | 'lost'
      score: null,
      log: [],
      nextLogId: 1
    };

    addLog(state, 'A new dungeon awaits — 44 cards shuffled (seed ' + seed + ').', 'system');
    fillRoom(state);
    return state;
  }

  // ---------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------

  function addLog(state, text, kind) {
    state.log.push({ id: state.nextLogId++, turn: state.turn, text: text, kind: kind || 'info' });
  }

  function clamp(n, min, max) {
    return Math.max(min, Math.min(max, n));
  }

  function sumMonsterRanks(cards) {
    return cards.reduce(function (total, c) {
      return c.type === 'monster' ? total + c.rank : total;
    }, 0);
  }

  function findInRoom(state, cardId) {
    for (var i = 0; i < state.room.length; i++) {
      if (state.room[i].id === cardId) return i;
    }
    return -1;
  }

  function removeFromRoom(state, cardId) {
    var idx = findInRoom(state, cardId);
    if (idx === -1) return null;
    return state.room.splice(idx, 1)[0];
  }

  // The deck has run dry: whatever remains in the room is the last stretch
  // of the dungeon. Avoiding and carrying-over are both suspended — every
  // remaining card must be faced.
  function isFinalRoom(state) {
    return state.deck.length === 0;
  }

  function maxResolvesAllowed(state) {
    // In the final room, every card must eventually be faced. Cards get
    // removed from `state.room` as they resolve, so `room.length` alone
    // shrinks mid-room — use resolvedCount + room.length instead, which
    // stays equal to the room's original size for as long as the room lasts
    // (each resolve does -1 to room.length and +1 to resolvedCount).
    return isFinalRoom(state) ? (state.resolvedCount + state.room.length) : MAX_RESOLVES_PER_ROOM;
  }

  function fillRoom(state) {
    while (state.room.length < ROOM_SIZE && state.deck.length > 0) {
      state.room.push(state.deck.shift());
    }
  }

  // A weapon may swing at `monsterRank` only if it hasn't defeated anything
  // yet, or the last thing it defeated was >= this monster (non-increasing
  // sequence). See README / help dialog for the worked example.
  function isWeaponEligible(weapon, monsterRank) {
    if (!weapon) return false;
    return weapon.lastDefeated === null || monsterRank <= weapon.lastDefeated;
  }

  function canAvoid(state) {
    return state.status === 'playing' &&
      !state.pendingMonster &&
      !state.avoidedLastRoom &&
      state.resolvedCount === 0 &&
      state.room.length === ROOM_SIZE &&
      !isFinalRoom(state);
  }

  function avoidReason(state) {
    if (state.status !== 'playing') return 'Game is over.';
    if (isFinalRoom(state)) return 'The deck is empty — this last room must be faced.';
    if (state.avoidedLastRoom) return "Can't avoid two rooms in a row.";
    if (state.resolvedCount > 0) return "Already facing this room.";
    if (state.pendingMonster) return 'Resolve the pending fight first.';
    return 'Available';
  }

  // ---------------------------------------------------------------------
  // Actions
  // ---------------------------------------------------------------------

  function avoidRoom(state) {
    if (!canAvoid(state)) return { ok: false, reason: avoidReason(state) };

    // All 4 room cards go to the bottom of the deck, in the same order.
    state.deck = state.deck.concat(state.room);
    state.room = [];
    state.avoidedLastRoom = true;
    state.resolvedCount = 0;
    state.potionUsedThisRoom = false;
    state.turn += 1;

    addLog(state, 'Avoided the room — all 4 cards sent to the bottom of the deck.', 'system');
    fillRoom(state);
    checkGameEnd(state);
    return { ok: true };
  }

  // Advances the room after 3 cards have been resolved (or, in the final
  // room, after every card has been resolved): draws replacements and resets
  // the per-room counters.
  function advanceRoomIfComplete(state) {
    if (state.room.length === 0 && state.deck.length === 0) return; // handled by checkGameEnd
    if (!isFinalRoom(state) && state.resolvedCount >= MAX_RESOLVES_PER_ROOM) {
      fillRoom(state);
      state.resolvedCount = 0;
      state.potionUsedThisRoom = false;
      state.avoidedLastRoom = false;
      state.turn += 1;
      addLog(state, 'New room drawn.', 'system');
    }
  }

  function equipWeapon(state, card) {
    if (state.weapon) {
      state.discard.push(state.weapon.card);
      state.discard = state.discard.concat(state.weapon.stack);
    }
    state.weapon = { card: card, lastDefeated: null, stack: [] };
    addLog(state, 'Equipped ' + card.symbol + card.label + '. Weapon history reset.', 'weapon');
  }

  function usePotion(state, card) {
    if (state.potionUsedThisRoom) {
      state.discard.push(card);
      addLog(state, card.symbol + card.label + ' potion discarded — already used a potion this room.', 'warning');
      return;
    }
    var healed = clamp(card.rank, 0, state.maxHealth - state.health);
    state.health += healed;
    state.potionUsedThisRoom = true;
    state.discard.push(card);
    addLog(state, 'Drank ' + card.symbol + card.label + ' — healed ' + healed + ' HP (' + state.health + '/' + state.maxHealth + ').', 'heal');
  }

  // Resolves a monster once the fight style (bare-handed vs weapon) is known.
  function fightMonster(state, card, useWeapon) {
    var dmg;
    if (useWeapon && isWeaponEligible(state.weapon, card.rank)) {
      dmg = Math.max(0, card.rank - state.weapon.card.rank);
      if (dmg <= 0) {
        state.weapon.stack.push(card);
        state.weapon.lastDefeated = card.rank;
        addLog(state, 'Defeated ' + card.symbol + card.label + ' with ' + state.weapon.card.symbol + state.weapon.card.label + ' — no damage taken.', 'defeat');
      } else {
        state.discard.push(card);
        state.health = clamp(state.health - dmg, 0, state.maxHealth);
        addLog(state, state.weapon.card.symbol + state.weapon.card.label + ' only softened ' + card.symbol + card.label + ' — took ' + dmg + ' damage.', 'damage');
      }
    } else {
      dmg = card.rank;
      state.discard.push(card);
      state.health = clamp(state.health - dmg, 0, state.maxHealth);
      addLog(state, 'Fought ' + card.symbol + card.label + ' bare-handed — took ' + dmg + ' damage.', 'damage');
    }
  }

  // Resolves one card from the room.
  //   - weapon / potion cards resolve immediately.
  //   - monster cards may need a bare-hand-vs-weapon choice from the player;
  //     when so, this returns { ok:true, needsChoice:true } and sets
  //     state.pendingMonster instead of resolving anything. Call again with
  //     useWeapon=true/false to complete it.
  function resolveCard(state, cardId, useWeapon) {
    if (state.status !== 'playing') return { ok: false, reason: 'Game is over.' };

    if (state.pendingMonster && state.pendingMonster.id !== cardId) {
      return { ok: false, reason: 'Resolve the pending fight first.' };
    }

    var idx = findInRoom(state, cardId);
    if (idx === -1) return { ok: false, reason: 'That card is not in the room.' };
    var card = state.room[idx];

    if (!state.pendingMonster && state.resolvedCount >= maxResolvesAllowed(state)) {
      return { ok: false, reason: 'No more resolves available this room.' };
    }

    if (card.type === 'monster') {
      var eligible = isWeaponEligible(state.weapon, card.rank);
      if (eligible && useWeapon === undefined && !state.pendingMonster) {
        // Genuine decision point — ask the UI to prompt the player.
        state.pendingMonster = { id: card.id };
        return { ok: true, needsChoice: true, card: card };
      }
      fightMonster(state, card, eligible && useWeapon === true);
      removeFromRoom(state, cardId);
      state.pendingMonster = null;
    } else if (card.type === 'weapon') {
      equipWeapon(state, card);
      removeFromRoom(state, cardId);
    } else if (card.type === 'potion') {
      usePotion(state, card);
      removeFromRoom(state, cardId);
    }

    state.resolvedCount += 1;
    advanceRoomIfComplete(state);
    checkGameEnd(state);
    return { ok: true };
  }

  function checkGameEnd(state) {
    if (state.status !== 'playing') return;

    if (state.health <= 0) {
      state.health = 0;
      state.status = 'lost';
      var remaining = sumMonsterRanks(state.deck.concat(state.room));
      state.score = -remaining;
      addLog(state, 'You have fallen. ' + remaining + ' worth of monsters remained undefeated. Final score: ' + state.score + '.', 'system');
      return;
    }

    if (state.deck.length === 0 && state.room.length === 0) {
      state.status = 'won';
      state.score = state.health;
      addLog(state, 'The dungeon is cleared! Final score: ' + state.score + '.', 'system');
    }
  }

  global.Scoundrel = global.Scoundrel || {};
  global.Scoundrel.State = {
    MAX_HEALTH: MAX_HEALTH,
    ROOM_SIZE: ROOM_SIZE,
    MAX_RESOLVES_PER_ROOM: MAX_RESOLVES_PER_ROOM,
    SAVE_VERSION: SAVE_VERSION,
    newGame: newGame,
    avoidRoom: avoidRoom,
    resolveCard: resolveCard,
    canAvoid: canAvoid,
    avoidReason: avoidReason,
    isFinalRoom: isFinalRoom,
    isWeaponEligible: isWeaponEligible,
    maxResolvesAllowed: maxResolvesAllowed,
    sumMonsterRanks: sumMonsterRanks
  };
})(window);
