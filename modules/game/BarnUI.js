/**
 * BarnUI — UI et orchestration de la Grange (extension Maire & Monastère)
 *
 * ✨ NOUVEAU. Calqué sur TowerUI : dépendances injectées via initBarnUI(), requête invité → hôte,
 * mutation appliquée à l'identique par l'hôte et les invités (applyBarnPlaced).
 *
 * Dépendances injectées via initBarnUI() :
 *   getGameState()      → GameState
 *   getGameConfig()     → gameConfig
 *   getMultiplayer()    → multiplayer
 *   getGameSync()       → gameSync
 *   getZoneMerger()     → zoneMerger
 *   getPlateau()        → plateau (Board)
 *   getUndoManager()    → undoManager
 *   getIsHost()         → boolean
 *   getIsMyTurn()       → boolean
 *   onUpdateTurnDisplay() → callback
 *   hideAllCursors()    → callback (nettoie TOUS les curseurs, pas seulement ceux de la grange)
 *
 * État : gameState.extraState.barns = { "corner:cx,cy" → playerId } (persistant, restauré
 * génériquement par l'undo et le réseau). gameState._pendingBarnPlacement = clé du coin posé CE tour
 * (transitoire, non sérialisé — sert au décompte de pose, étape suivante).
 */

import { BarnRules } from '../rules/BarnRules.js';
import { getMeepleSize } from '../MeepleConfig.js';

let _deps = null;

function gs()   { return _deps.getGameState(); }
function mp()   { return _deps.getMultiplayer(); }
function sync() { return _deps.getGameSync(); }

export function initBarnUI(deps) {
    _deps = deps;
}

// ── Curseurs de pose ───────────────────────────────────────────────────────

export function clearBarnCursors() {
    document.querySelectorAll('.barn-cursor-overlay').forEach(el => el.remove());
}

/**
 * Affiche un curseur à chaque coin où le joueur local peut poser sa grange. Appelé par
 * MeepleActionsUI.showMeepleActionCursors (après la pose de la tuile, comme les curseurs de tour).
 * Conditions : option Grange active, mon tour, tuile posée ce tour, phase meeple libre (ni meeple,
 * ni étage, ni rappel d'abbé), pas de phase dragon, grange disponible.
 */
export function showBarnCursors() {
    clearBarnCursors();

    const gameConfig = _deps.getGameConfig();
    if (!gameConfig?.extensions?.barn || gameConfig.playFields === false) return;
    if (!_deps.getIsMyTurn()) return;

    const gameState = gs();
    if (!gameState?.currentTilePlaced) return;
    if (gameState.dragonPhase?.active) return;

    const undoManager = _deps.getUndoManager();
    if (undoManager?.meeplePlacedThisTurn || undoManager?.abbeRecalledThisTurn) return;

    const corners = BarnRules.getPlaceableCorners(
        gameState, _deps.getPlateau(), _deps.getZoneMerger(), mp().playerId
    );
    if (corners.length === 0) return;

    const boardEl = document.getElementById('board');
    if (!boardEl) return;

    corners.forEach(({ cx, cy }) => {
        // Overlay dans la case de la tuile en haut à gauche du bloc ; le curseur est posé sur son
        // coin bas-droit (208,208), c'est-à-dire exactement à l'intersection des 4 tuiles.
        const overlay = document.createElement('div');
        overlay.className = 'barn-cursor-overlay';
        overlay.style.cssText = `grid-column:${cx};grid-row:${cy};position:relative;width:208px;height:208px;pointer-events:none;z-index:103;`;

        const btn = document.createElement('div');
        btn.className = 'barn-cursor';
        btn.style.cssText = 'position:absolute;left:208px;top:208px;width:30px;height:30px;border-radius:50%;border:3px solid #e67e22;box-shadow:0 0 10px 3px rgba(230,126,34,0.7),inset 0 0 4px rgba(0,0,0,0.8);cursor:pointer;pointer-events:auto;transform:translate(-50%,-50%);animation:abbeRecallPulse 1.2s ease-in-out infinite;';
        btn.title = 'Poser la grange ici';

        btn.addEventListener('click', (e) => { e.stopPropagation(); _openBarnSelector(cx, cy, e.clientX, e.clientY); });
        btn.addEventListener('touchend', (e) => {
            e.preventDefault(); e.stopPropagation();
            _openBarnSelector(cx, cy, e.changedTouches[0].clientX, e.changedTouches[0].clientY);
        }, { passive: false });

        overlay.appendChild(btn);
        boardEl.appendChild(overlay);
    });
}

/**
 * Mini-sélecteur de confirmation (même pattern que le sélecteur de la tour) : l'icône de la grange
 * à la couleur du joueur.
 */
function _openBarnSelector(cx, cy, clientX, clientY) {
    document.getElementById('meeple-selector')?.remove();

    const selector = document.createElement('div');
    selector.id = 'meeple-selector';
    selector.style.cssText = `position:fixed;left:${clientX}px;top:${clientY - 80}px;transform:translateX(-50%);z-index:1000;display:flex;align-items:flex-end;gap:0;padding:2px;background:rgba(44,62,80,0.5);border-radius:8px;border:2px solid #e67e22;box-shadow:0 4px 20px rgba(0,0,0,0.5);`;

    const player = gs().players.find(p => p.id === mp().playerId);
    if (!player) return;
    const colorCap = player.color.charAt(0).toUpperCase() + player.color.slice(1);

    const option = document.createElement('div');
    option.style.cssText = 'cursor:pointer;padding:4px;border-radius:5px;';
    const img = document.createElement('img');
    img.src = `./assets/Meeples/${colorCap}/Barn.png`;
    const { width, height } = getMeepleSize('Barn', 'selector');
    img.style.cssText = `width:${width};height:${height};display:block;`;
    option.appendChild(img);
    option.title = 'Poser la grange';
    option.onmouseenter = () => { option.style.background = 'rgba(230,126,34,0.25)'; };
    option.onmouseleave = () => { option.style.background = 'transparent'; };
    option.onclick = (e) => {
        e.stopPropagation();
        selector.remove();
        onBarnConfirm(cx, cy);
    };
    selector.appendChild(option);

    document.body.appendChild(selector);
    setTimeout(() => {
        const close = (e) => { if (!selector.contains(e.target)) { selector.remove(); document.removeEventListener('click', close); } };
        document.addEventListener('click', close);
    }, 0);
}

// ── Pose ───────────────────────────────────────────────────────────────────

export function onBarnConfirm(cx, cy) {
    clearBarnCursors();
    if (_deps.getIsHost()) {
        executeBarnPlaceHost(cx, cy, mp().playerId);
    } else {
        const hostConn = sync()?.multiplayer?.connections?.[0];
        if (hostConn?.open) {
            hostConn.send({ type: 'barn-place-request', cx, cy, playerId: mp().playerId });
        }
    }
}

/**
 * [HÔTE] Revalide (l'hôte ne fait jamais confiance au client) puis applique et diffuse.
 * Le champ du coin est recalculé ici : on ne se fie pas à ce que le client a affiché.
 */
export function executeBarnPlaceHost(cx, cy, playerId) {
    const gameState = gs();
    const gameConfig = _deps.getGameConfig();

    if (!gameConfig?.extensions?.barn || gameConfig.playFields === false) return;
    if (gameState.getCurrentPlayer()?.id !== playerId) { console.warn('⚠️ barn-place rejeté : pas le tour de', playerId); return; }
    if (!gameState.currentTilePlaced) { console.warn('⚠️ barn-place rejeté : tuile non posée'); return; }
    if (gameState.dragonPhase?.active) return;

    const undoManager = _deps.getUndoManager();
    if (undoManager?.meeplePlacedThisTurn || undoManager?.abbeRecalledThisTurn) { console.warn('⚠️ barn-place rejeté : phase meeple déjà consommée'); return; }

    const valid = BarnRules
        .getPlaceableCorners(gameState, _deps.getPlateau(), _deps.getZoneMerger(), playerId)
        .some(c => c.cx === cx && c.cy === cy);
    if (!valid) { console.warn('⚠️ barn-place rejeté : coin invalide', cx, cy); return; }

    applyBarnPlaced(cx, cy, playerId);

    // Diffusion aux invités (méthode ajoutée à GameSync à l'étape réseau)
    sync()?.syncBarnPlaced?.(cx, cy, playerId);
}

/**
 * Applique la pose de façon identique côté hôte ET invités : état, rendu, consommation de la phase
 * meeple, nettoyage des curseurs.
 */
export function applyBarnPlaced(cx, cy, playerId) {
    const gameState = gs();
    const key = BarnRules.cornerKey(cx, cy);

    if (!gameState.extraState.barns) gameState.extraState.barns = {};
    gameState.extraState.barns[key] = playerId;
    gameState._pendingBarnPlacement = key; // transitoire : sert au décompte de pose (fin de tour)

    const owner = gameState.players.find(p => p.id === playerId);
    if (owner) renderBarnPiece(cx, cy, owner.color);

    // Consomme la phase meeple (comme un étage de tour) : pour le joueur concerné, et toujours côté
    // hôte (qui porte l'undo centralisé de tous les joueurs).
    if (_deps.getIsHost() || playerId === mp().playerId) {
        const undoManager = _deps.getUndoManager();
        if (undoManager) undoManager.markMeeplePlaced(cx, cy, -1, null);
    }
    // Nettoyer TOUS les curseurs (meeple, fée, tour, grange) : la phase meeple est consommée.
    if (playerId === mp().playerId) _deps.hideAllCursors?.();
    else clearBarnCursors();

    _deps.onUpdateTurnDisplay();
}

// ── Rendu ──────────────────────────────────────────────────────────────────

/**
 * Dessine la grange à l'intersection des 4 tuiles du bloc (cx,cy). Elle vit dans le
 * `.meeple-container` de la tuile en haut à gauche (créé au besoin), décalée de (208,208) — donc à
 * cheval sur les 4 cases. Vidée avec le conteneur au retour lobby / à la resynchronisation.
 */
export function renderBarnPiece(cx, cy, color) {
    const boardEl = document.getElementById('board');
    if (!boardEl) return;

    let container = boardEl.querySelector(`.meeple-container[data-pos="${cx},${cy}"]`);
    if (!container) {
        container = document.createElement('div');
        container.className = 'meeple-container';
        container.dataset.pos = `${cx},${cy}`;
        container.style.gridColumn = cx;
        container.style.gridRow    = cy;
        container.style.position   = 'relative';
        container.style.width      = '208px';
        container.style.height     = '208px';
        container.style.pointerEvents = 'none';
        container.style.zIndex     = '50';
        boardEl.appendChild(container);
    }

    container.querySelector(`.barn-piece[data-corner="${cx},${cy}"]`)?.remove();

    const colorCap = color.charAt(0).toUpperCase() + color.slice(1);
    const img = document.createElement('img');
    img.className = 'barn-piece';
    img.dataset.corner = `${cx},${cy}`;
    img.src = `./assets/Meeples/${colorCap}/Barn.png`;
    const { width, height } = getMeepleSize('Barn', 'plate');
    img.style.position  = 'absolute';
    img.style.left      = '208px';
    img.style.top       = '208px';
    img.style.transform = 'translate(-50%, -50%)';
    img.style.width     = width;
    img.style.height    = height;
    img.style.zIndex    = '56';
    img.style.pointerEvents = 'none';
    container.appendChild(img);
}

/**
 * (Re)dessine TOUTES les granges depuis gameState.extraState.barns, après avoir effacé celles
 * affichées. À brancher (étape réseau) sur l'annulation et la resynchronisation d'état, comme
 * TowerUI.renderAllTowersFromState.
 */
export function renderAllBarnsFromState() {
    document.querySelectorAll('.barn-piece').forEach(el => el.remove());
    const barns = gs()?.extraState?.barns ?? {};
    Object.entries(barns).forEach(([key, ownerId]) => {
        const { cx, cy } = BarnRules.parseCornerKey(key);
        const owner = gs().players.find(p => p.id === ownerId);
        if (owner) renderBarnPiece(cx, cy, owner.color);
    });
}
