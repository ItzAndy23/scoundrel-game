/**
 * Scoundrel.Deck
 * Card model, dungeon deck construction, and shuffling helpers.
 * No dependencies. Attaches itself to the global Scoundrel namespace.
 */
(function (global) {
  'use strict';

  var SUITS = {
    CLUBS: 'clubs',
    SPADES: 'spades',
    DIAMONDS: 'diamonds',
    HEARTS: 'hearts'
  };

  var SUIT_SYMBOLS = { clubs: '♣', spades: '♠', diamonds: '♦', hearts: '♥' };
  var SUIT_NAMES = { clubs: 'Clubs', spades: 'Spades', diamonds: 'Diamonds', hearts: 'Hearts' };
  var SUIT_FILE_PREFIX = { clubs: 'club', spades: 'spade', diamonds: 'diamond', hearts: 'heart' };
  var DECK_BACK_IMAGE = 'assets/deck.jpg';

  function rankLabel(rank) {
    if (rank === 11) return 'J';
    if (rank === 12) return 'Q';
    if (rank === 13) return 'K';
    if (rank === 14) return 'A';
    return String(rank);
  }

  function typeForSuit(suit) {
    if (suit === SUITS.CLUBS || suit === SUITS.SPADES) return 'monster';
    if (suit === SUITS.DIAMONDS) return 'weapon';
    return 'potion';
  }

  // Clubs/spades (monsters) and diamonds (weapons) each have 3 illustrated
  // tiers by rank; hearts (potions) use a single image regardless of rank.
  //   clubs/spades:  2-5 -> tier 1,  6-10 -> tier 2,  J/Q/K/A -> tier 3
  //   diamonds:      2-4 -> tier 1,  5-7  -> tier 2,  8-10    -> tier 3
  function tierForCard(suit, rank) {
    if (suit === SUITS.DIAMONDS) {
      if (rank <= 4) return 1;
      if (rank <= 7) return 2;
      return 3;
    }
    if (rank <= 5) return 1;
    if (rank <= 10) return 2;
    return 3;
  }

  function imagePathForCard(card) {
    if (card.type === 'potion') return 'assets/heart.jpg';
    return 'assets/' + SUIT_FILE_PREFIX[card.suit] + '-' + tierForCard(card.suit, card.rank) + '.jpg';
  }

  function makeCard(id, suit, rank) {
    var card = {
      id: 'c' + id,
      suit: suit,
      rank: rank,
      type: typeForSuit(suit),
      label: rankLabel(rank),
      symbol: SUIT_SYMBOLS[suit]
    };
    card.image = imagePathForCard(card);
    return card;
  }

  // Builds the 44-card Scoundrel dungeon deck:
  //   26 monsters -> clubs & spades, ranks 2-14 (11=J, 12=Q, 13=K, 14=A)
  //    9 weapons  -> diamonds, ranks 2-10
  //    9 potions  -> hearts, ranks 2-10
  // (Red face cards, red aces, and jokers are simply never added.)
  function buildDungeonDeck() {
    var cards = [];
    var id = 0;
    var suit, rank;

    [SUITS.CLUBS, SUITS.SPADES].forEach(function (s) {
      for (rank = 2; rank <= 14; rank++) cards.push(makeCard(id++, s, rank));
    });
    for (rank = 2; rank <= 10; rank++) cards.push(makeCard(id++, SUITS.DIAMONDS, rank));
    for (rank = 2; rank <= 10; rank++) cards.push(makeCard(id++, SUITS.HEARTS, rank));

    return cards; // length 44
  }

  // Mulberry32: a tiny, fast, seedable PRNG. Same seed -> same shuffle -> same game,
  // which is what powers the "Restart" button and the debug seed display.
  function createRNG(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function randomSeed() {
    return Math.floor(Math.random() * 0xFFFFFFFF) >>> 0;
  }

  // Fisher-Yates: unbiased in-place shuffle, O(n). Walk backwards from the end,
  // swapping each card with a uniformly random earlier (or equal) position.
  function shuffle(list, rng) {
    var rand = rng || Math.random;
    var arr = list.slice();
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  global.Scoundrel = global.Scoundrel || {};
  global.Scoundrel.Deck = {
    SUITS: SUITS,
    SUIT_SYMBOLS: SUIT_SYMBOLS,
    SUIT_NAMES: SUIT_NAMES,
    DECK_BACK_IMAGE: DECK_BACK_IMAGE,
    rankLabel: rankLabel,
    imagePathForCard: imagePathForCard,
    buildDungeonDeck: buildDungeonDeck,
    createRNG: createRNG,
    randomSeed: randomSeed,
    shuffle: shuffle
  };
})(window);
