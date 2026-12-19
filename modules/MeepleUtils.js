/**
 * MeepleUtils — utilitaires génériques sur les meeples
 * Indépendant de toute règle ou module de scoring.
 */

export class MeepleUtils {

    /**
     * Poids d'un meeple pour le calcul de majorité dans une zone.
     *  - Grand Meeple (Large / Large-Farmer) : 2
     *  - Maire : nombre de blasons de la ville où il se trouve (0 s'il n'y en a pas)
     *  - Bâtisseur / Cochon : 0 (ne comptent pas pour la majorité)
     *  - Meeple normal / Abbé : 1
     *
     * ✨ NOUVEAU : paramètre `zone` (zone fusionnée) — nécessaire au Maire, dont la force dépend
     * de la zone au moment du scoring (jamais stockée). Sans zone, un Maire vaut 0.
     *
     * @param {Object} meeple  — objet { type, playerId, ... }
     * @param {Object} [zone]  — zone fusionnée (ZoneRegistry) dans laquelle se trouve le meeple
     * @returns {number}
     */
    static getMeepleWeight(meeple, zone = null) {
        if (meeple.type === 'Builder' || meeple.type === 'Pig') return 0;
        // ✨ NOUVEAU : le Maire vaut autant de points de force que de blasons dans sa ville
        if (meeple.type === 'Mayor') return zone?.type === 'city' ? (zone.shields ?? 0) : 0;
        return (meeple.type === 'Large' || meeple.type === 'Large-Farmer') ? 2 : 1;
    }
}
