// i18n.js — translation strings for EN and ES
window.I18N = {
  es: {
    // Start screen
    title: 'Continental',
    subtitle: 'El juego de cartas español de 7 manos, online con tus amigos.',
    yourName: 'Tu nombre',
    namePlaceholder: 'ej. Brian',
    createGame: 'Crear nueva partida',
    or: '— o —',
    roomCode: 'Código de sala',
    joinGame: 'Unirse a partida',
    enterName: 'Ingresá tu nombre primero',
    enterCode: 'Ingresá un código de sala',
    // Lobby
    roomLabel: 'Sala',
    shareCode: 'Compartí este código con tus amigos para que se unan.',
    players: 'Jugadores',
    you: ' (tú)',
    startGame: 'Empezar partida',
    leave: 'Salir',
    minPlayers: 'Necesitas 2-6 jugadores. El anfitrión empieza la partida.',
    settings: 'Opciones',
    hintsOn: 'Pistas (mostrar si podés bajarte)',
    contraEnabled: 'Permitir robar de contra',
    contraSeconds: 'Segundos para robar de contra',
    language: 'Idioma',
    handRows: 'Filas de tu mano',
    oneRow: '1 fila',
    threeRows: '3 filas',
    // Game UI
    handOf: 'Mano',
    of: 'de',
    contractLabel: 'Contrato',
    deck: 'Mazo',
    discard: 'Pozo',
    clickToDraw: 'click para tomar',
    clickToTake: 'click para tomar',
    empty: 'vacío',
    yourTurnDraw: 'Tu turno — tomá una carta',
    yourTurnAct: 'Tu turno — bajate / coloca / descartá',
    waitingFor: 'Esperando a',
    cards: 'cartas',
    pts: 'pts',
    laid: 'bajado',
    offline: '(desconectado)',
    layDown: 'Bajarme',
    layOff: 'Colocar carta',
    swapJoker: 'Cambiar comodín',
    discardBtn: 'Descartar',
    clearSel: 'Limpiar selección',
    selected: 'seleccionada(s)',
    scoreboard: 'Tabla',
    rules: 'Reglas',
    closeBtn: 'Cerrar',
    // Lay-down builder
    buildMelds: 'Armá tus combinaciones',
    builderHelp: 'Seleccioná cartas, hacé click en "Trío" o "Escalera". Cuando completes el contrato, confirmá.',
    addTrio: 'Agregar como trío',
    addRun: 'Agregar como escalera',
    confirmDown: 'Confirmar bajada',
    cancelDown: 'Cancelar',
    selectFirst: 'Seleccioná cartas primero',
    addFirst: 'Agregá combinaciones primero',
    // Lay off picker
    pickMeld: 'Elegí una combinación',
    cancel: 'Cancelar',
    // Contra
    contraTitle: '¿Robar de contra?',
    contraExplain: 'Tomarías la carta del pozo + 1 carta de penalización del mazo.',
    yes: 'Sí',
    no: 'No',
    contraTaken: 'tomó de contra',
    contraExpired: 'Tiempo agotado',
    contraDiscarded: 'descartó',
    waitingContra: 'Esperando "robar de contra"...',
    timeLeft: 'Tiempo',
    // Scoreboard
    player: 'Jugador',
    total: 'Total',
    finalResult: '🏆 Resultado final — ganador:',
    endOfHand: 'Fin de mano',
    nextContract: 'Próximo contrato',
    nextHand: 'Siguiente mano',
    // Hints
    canLayDownHint: '✓ Podés bajarte ahora',
    cannotLayDownHint: 'Aún no podés bajarte',
    // Chat actions
    actionDrewDeck: 'tomó del mazo',
    actionDrewDiscard: 'tomó del pozo',
    actionLaidDown: 'se bajó',
    actionLayOff: 'colocó una carta en',
    actionJokerSwap: 'cambió un comodín',
    actionWentOut: 'cerró el juego',
    actionStartHand: 'Empezó la mano',
    actionContraTaken: 'robó de contra',
    bonusMinusTen: '(-10 puntos por bajar y cerrar mismo turno)',
    // Misc
    rulesText: `<p>7 manos. Cada mano tiene un contrato que tenés que completar para "bajarte":</p>
      <ol>
        <li>Mano 1 (TT, reparto 7) — 2 tríos</li>
        <li>Mano 2 (TE, reparto 8) — 1 trío + 1 escalera</li>
        <li>Mano 3 (EE, reparto 9) — 2 escaleras</li>
        <li>Mano 4 (TTT, reparto 10) — 3 tríos</li>
        <li>Mano 5 (TET, reparto 11) — 2 tríos + 1 escalera</li>
        <li>Mano 6 (ETE, reparto 12) — 1 trío + 2 escaleras</li>
        <li>Mano 7 (EEE, reparto 13) — 3 escaleras</li>
      </ol>
      <p><strong>Trío:</strong> 3+ cartas del mismo número/letra. <strong>Escalera:</strong> 4+ cartas consecutivas del mismo palo. Comodines son comodines. As puede ir bajo (A-2-3-4) o alto (10-J-Q-K-A).</p>
      <p>En tu turno: tomá 1 carta (mazo o pozo) → opcionalmente bajate → opcionalmente colocá cartas en combinaciones bajadas → descartá 1 carta. La mano termina cuando alguien se queda sin cartas. Los demás suman: 2-9 = 5, 10/J/Q/K = 10, As = 20, Comodín = 50. Si te bajás y cerrás en el mismo turno, ganás <strong>-10 puntos</strong>. Menor puntaje al final de las 7 manos gana.</p>
      <p><strong>Robar de contra:</strong> Cuando otro jugador descarta, podés tomar esa carta fuera de tu turno apretando "Sí", pero recibís una carta de penalización extra del mazo.</p>`,
  },
  en: {
    title: 'Continental',
    subtitle: 'The Spanish 7-hand card game, online with your friends.',
    yourName: 'Your name',
    namePlaceholder: 'e.g. Brian',
    createGame: 'Create new game',
    or: '— or —',
    roomCode: 'Room code',
    joinGame: 'Join game',
    enterName: 'Enter your name first',
    enterCode: 'Enter a room code',
    roomLabel: 'Room',
    shareCode: 'Share this code with friends to let them join.',
    players: 'Players',
    you: ' (you)',
    startGame: 'Start game',
    leave: 'Leave',
    minPlayers: 'Need 2-6 players. The host starts the game.',
    settings: 'Settings',
    hintsOn: 'Hints (show if you can lay down)',
    contraEnabled: 'Allow robar de contra',
    contraSeconds: 'Seconds to call contra',
    language: 'Language',
    handRows: 'Hand rows',
    oneRow: '1 row',
    threeRows: '3 rows',
    handOf: 'Hand',
    of: 'of',
    contractLabel: 'Contract',
    deck: 'Deck',
    discard: 'Discard',
    clickToDraw: 'click to draw',
    clickToTake: 'click to take',
    empty: 'empty',
    yourTurnDraw: 'Your turn — draw a card',
    yourTurnAct: 'Your turn — lay down / lay off / discard',
    waitingFor: 'Waiting for',
    cards: 'cards',
    pts: 'pts',
    laid: 'down',
    offline: '(offline)',
    layDown: 'Go down',
    layOff: 'Lay off',
    swapJoker: 'Swap joker',
    discardBtn: 'Discard',
    clearSel: 'Clear selection',
    selected: 'selected',
    scoreboard: 'Scoreboard',
    rules: 'Rules',
    closeBtn: 'Close',
    buildMelds: 'Build your melds',
    builderHelp: 'Select cards, click "Trio" or "Run". When the contract is satisfied, confirm.',
    addTrio: 'Add as Trio',
    addRun: 'Add as Run',
    confirmDown: 'Confirm Go Down',
    cancelDown: 'Cancel',
    selectFirst: 'Select cards first',
    addFirst: 'Add melds first',
    pickMeld: 'Pick a meld',
    cancel: 'Cancel',
    contraTitle: 'Take from discard?',
    contraExplain: 'You take the discard + 1 penalty card from the deck.',
    yes: 'Yes',
    no: 'No',
    contraTaken: 'took the discard',
    contraExpired: 'Time expired',
    contraDiscarded: 'discarded',
    waitingContra: 'Waiting for contra calls...',
    timeLeft: 'Time',
    player: 'Player',
    total: 'Total',
    finalResult: '🏆 Final result — winner:',
    endOfHand: 'End of hand',
    nextContract: 'Next contract',
    nextHand: 'Next hand',
    canLayDownHint: '✓ You can lay down now',
    cannotLayDownHint: 'Cannot lay down yet',
    actionDrewDeck: 'drew from the deck',
    actionDrewDiscard: 'took the discard',
    actionLaidDown: 'laid down',
    actionLayOff: 'laid off a card on',
    actionJokerSwap: 'swapped a joker',
    actionWentOut: 'went out',
    actionStartHand: 'Hand started',
    actionContraTaken: 'took de contra',
    bonusMinusTen: '(-10 pts: laid down + closed same turn)',
    rulesText: `<p>7 hands. Each hand has a contract you need to fulfill before you can "go down":</p>
      <ol>
        <li>Hand 1 (TT, deal 7) — 2 trios</li>
        <li>Hand 2 (TE, deal 8) — 1 trio + 1 run</li>
        <li>Hand 3 (EE, deal 9) — 2 runs</li>
        <li>Hand 4 (TTT, deal 10) — 3 trios</li>
        <li>Hand 5 (TET, deal 11) — 2 trios + 1 run</li>
        <li>Hand 6 (ETE, deal 12) — 1 trio + 2 runs</li>
        <li>Hand 7 (EEE, deal 13) — 3 runs</li>
      </ol>
      <p><strong>Trio:</strong> 3+ cards of same rank. <strong>Run:</strong> 4+ consecutive same-suit cards. Jokers wild. Ace can be low (A-2-3-4) or high (10-J-Q-K-A).</p>
      <p>On your turn: draw (deck or discard) → optionally go down → optionally lay off cards on melds → discard. Hand ends when someone empties their hand. Others score: 2-9 = 5, 10/J/Q/K = 10, Ace = 20, Joker = 50. If you lay down + close in the same turn, you get <strong>-10 points</strong>. Lowest total after 7 hands wins.</p>
      <p><strong>Robar de contra:</strong> When someone discards, you can take it out of turn by clicking "Yes" — but you receive a penalty card from the deck.</p>`,
  },
};

window.t = function (key, lang) {
  lang = lang || (window.currentLang || 'es');
  const dict = window.I18N[lang] || window.I18N.es;
  return dict[key] != null ? dict[key] : key;
};
