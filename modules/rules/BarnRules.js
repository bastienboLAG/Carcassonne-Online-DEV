/**
 * BarnRules — Extension Maire & Monastère : la Grange
 *
 * ✨ NOUVEAU. Fonctions STATIQUES pures (aucun état, aucun DOM) : géométrie des coins, zone de champ
 * d'un coin, disponibilité de la grange d'un joueur. Le stockage est dans
 * `gameState.extraState.barns` : { "corner:cx,cy" → id du propriétaire }.
 *
 * Un « coin » est l'intersection de 4 tuiles. Il est identifié par la tuile en haut à gauche du
 * bloc 2×2 : (cx,cy) ; les 3 autres sont (cx+1,cy), (cx,cy+1), (cx+1,cy+1).
 *
 * Règles de pose retenues :
 *  - les 4 tuiles du bloc sont posées ;
 *  - sur chacune, les deux segments d'arête qui touchent le coin appartiennent à une zone `field`,
 *    et les 4 champs sont le MÊME champ fusionné (ZoneRegistry) ;
 *  - ce champ ne porte pas déjà une grange (le coin lui-même non plus) ;
 *  - le joueur n'a pas déjà posé sa grange (une seule par joueur).
 * Le champ d'un coin n'est JAMAIS stocké (les ids de zones fusionnées changent à chaque fusion) :
 * il est recalculé à la demande depuis les tuiles.
 */

// Pour chaque tuile du bloc 2×2 : décalage depuis (cx,cy) et les deux segments d'arête (avant
// rotation) qui touchent le coin au centre du bloc.
const CORNER_EDGES = [
    { dx: 0, dy: 0, edges: ['south-right', 'east-bottom'] },  // tuile en haut à gauche  → coin SE
    { dx: 1, dy: 0, edges: ['south-left',  'west-bottom'] },  // tuile en haut à droite  → coin SO
    { dx: 0, dy: 1, edges: ['north-right', 'east-top']    },  // tuile en bas à gauche   → coin NE
    { dx: 1, dy: 1, edges: ['north-left',  'west-top']    },  // tuile en bas à droite   → coin NO
];

export class BarnRules {

    // ── Clés ────────────────────────────────────────────────────────────────

    static cornerKey(cx, cy) {
        return `corner:${cx},${cy}`;
    }

    static isCornerKey(key) {
        return typeof key === 'string' && key.startsWith('corner:');
    }

    static parseCornerKey(key) {
        const [cx, cy] = key.slice('corner:'.length).split(',').map(Number);
        return { cx, cy };
    }

    // ── Disponibilité ───────────────────────────────────────────────────────

    /**
     * La grange d'un joueur est disponible tant qu'aucune entrée de extraState.barns ne porte son id
     * (elle ne retourne jamais en réserve : ni mangée, ni capturée).
     */
    static isBarnAvailable(gameState, playerId) {
        return !Object.values(gameState?.extraState?.barns ?? {}).includes(playerId);
    }

    // ── Géométrie ───────────────────────────────────────────────────────────

    /**
     * Index de la zone de `tile` qui touche le segment d'arête `edgeName` (après rotation de la tuile).
     * Même logique que Tile.getEdgeType : arête exacte d'abord, puis arête générique (« south » pour
     * « south-right »). Retourne -1 si aucune zone.
     */
    static _zoneIndexAtEdge(tile, edgeName, zoneMerger) {
        const rotated = tile.zones.map(z =>
            (Array.isArray(z.edges) ? z.edges : (z.edges ? [z.edges] : []))
                .map(e => zoneMerger._rotateEdge(e, tile.rotation))
        );
        let idx = rotated.findIndex(list => list.includes(edgeName));
        if (idx !== -1) return idx;
        const generic = edgeName.split('-')[0];
        return rotated.findIndex(list => list.includes(generic));
    }

    /**
     * Champ fusionné (zone du ZoneRegistry) qui entoure le coin (cx,cy), ou null si le coin n'est pas
     * valide (tuile manquante, segment qui n'est pas un champ, champs non reliés).
     */
    static getCornerZone(cx, cy, plateau, zoneMerger) {
        let zoneId = null;
        for (const { dx, dy, edges } of CORNER_EDGES) {
            const x = cx + dx, y = cy + dy;
            const tile = plateau.placedTiles[`${x},${y}`];
            if (!tile) return null;

            const idxA = BarnRules._zoneIndexAtEdge(tile, edges[0], zoneMerger);
            const idxB = BarnRules._zoneIndexAtEdge(tile, edges[1], zoneMerger);
            if (idxA === -1 || idxA !== idxB) return null;          // coin à cheval sur deux zones
            if (tile.zones[idxA].type !== 'field') return null;     // ville/route sur ce coin

            const id = zoneMerger.tileToZone.get(`${x},${y},${idxA}`);
            if (!id) return null;
            if (zoneId === null) zoneId = id;
            else if (zoneId !== id) return null;                    // champs non reliés
        }
        return zoneMerger.registry.getZone(zoneId) ?? null;
    }

    /**
     * Ids des champs fusionnés qui portent déjà au moins une grange.
     * @returns {Set<string>}
     */
    static getBarnZoneIds(gameState, plateau, zoneMerger) {
        const ids = new Set();
        Object.keys(gameState?.extraState?.barns ?? {}).forEach(key => {
            const { cx, cy } = BarnRules.parseCornerKey(key);
            const zone = BarnRules.getCornerZone(cx, cy, plateau, zoneMerger);
            if (zone) ids.add(zone.id);
        });
        return ids;
    }

    /**
     * Tous les coins où `playerId` peut poser sa grange maintenant (n'importe où sur le plateau :
     * le coin n'a pas à appartenir à la dernière tuile posée).
     * @returns {Array<{cx:number, cy:number, zoneId:string}>}
     */
    static getPlaceableCorners(gameState, plateau, zoneMerger, playerId) {
        if (!BarnRules.isBarnAvailable(gameState, playerId)) return [];

        const barns       = gameState.extraState?.barns ?? {};
        const barnZoneIds = BarnRules.getBarnZoneIds(gameState, plateau, zoneMerger);

        // Coins candidats : les 4 coins de chaque tuile posée, sans doublon
        const seen = new Set();
        const result = [];
        Object.keys(plateau.placedTiles).forEach(coord => {
            const [x, y] = coord.split(',').map(Number);
            [[-1, -1], [0, -1], [-1, 0], [0, 0]].forEach(([dx, dy]) => {
                const cx = x + dx, cy = y + dy;
                if (cx < 1 || cy < 1) return;
                const key = BarnRules.cornerKey(cx, cy);
                if (seen.has(key)) return;
                seen.add(key);
                if (barns[key]) return;

                const zone = BarnRules.getCornerZone(cx, cy, plateau, zoneMerger);
                if (!zone) return;
                if (barnZoneIds.has(zone.id)) return;   // un champ ne porte pas deux granges à la pose
                result.push({ cx, cy, zoneId: zone.id });
            });
        });
        return result;
    }
}
