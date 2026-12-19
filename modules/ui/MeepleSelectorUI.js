import { getMeepleSize } from '../MeepleConfig.js';

/**
 * MeepleSelectorUI - Gère le sélecteur de type de meeple
 * CODE COPIÉ EXACTEMENT de afficherSelecteurMeeple et getPlayerColor
 */
export class MeepleSelectorUI {
    constructor(multiplayer, gameState, config = {}) {
        this.multiplayer   = multiplayer;
        this.gameState     = gameState;
        this.config        = config;
        this.zoneMerger    = null; // injecté depuis home.js
        this.placedMeeples = {};   // injecté depuis home.js
    }

    /**
     * Obtenir la couleur du joueur - COPIE EXACTE de getPlayerColor()
     */
    getPlayerColor() {
        if (!this.gameState || !this.multiplayer) return 'Blue';
        const player = this.gameState.players.find(p => p.id === this.multiplayer.playerId);
        return player ? player.color.charAt(0).toUpperCase() + player.color.slice(1) : 'Blue';
    }

    /**
     * Afficher le sélecteur de meeple - COPIE EXACTE de afficherSelecteurMeeple()
     */
    show(x, y, position, zoneType, mouseX, mouseY, onMeepleSelected) {
        const player = this.gameState.players.find(p => p.id === this.multiplayer.playerId);
        console.log('📋 Sélecteur meeple — zone:', zoneType, '— hasAbbot:', player?.hasAbbot, '— meeples:', player?.meeples, '— config.extensions.abbot:', this.config?.extensions?.abbot);
        console.log('📋 playerId recherché:', this.multiplayer.playerId, '— joueurs dispo:', this.gameState.players.map(p => p.id + ':hasAbbot=' + p.hasAbbot));
        
        // Nettoyer l'ancien sélecteur
        const oldSelector = document.getElementById('meeple-selector');
        if (oldSelector) oldSelector.remove();
        
        // Créer le sélecteur
        const selector = document.createElement('div');
        selector.id = 'meeple-selector';
        selector.style.position = 'fixed';
        selector.style.left = `${mouseX}px`;
        selector.style.top = `${mouseY - 80}px`;
        selector.style.transform = 'translateX(-50%)';
        selector.style.zIndex = '1000';
        selector.style.display = 'flex';
        selector.style.alignItems = 'flex-end';
        selector.style.gap = '0px';
        selector.style.padding = '2px';
        selector.style.background = 'rgba(44, 62, 80, 0.5)';
        selector.style.borderRadius = '8px';
        selector.style.border = '2px solid gold';
        selector.style.boxShadow = '0 4px 20px rgba(0,0,0,0.5)';
        
        // ✅ Proposer les meeples selon le type de zone
        let meepleTypes = [];
        const hasLarge   = player?.hasLargeMeeple === true && this.config?.extensions?.largeMeeple;
        const hasBuilder = player?.hasBuilder === true && this.config?.extensions?.tradersBuilders;
        const hasPig     = player?.hasPig     === true && this.config?.extensions?.pig;
        const hasMayor   = player?.hasMayor   === true && this.config?.extensions?.mayor; // ✨ NOUVEAU : Maire

        if (zoneType === 'field') {
            // Vérifier si le joueur a déjà un meeple dans ce field
            let hasOwnFarmerInZone = false;
            if (this.zoneMerger) {
                const mergedZone = this.zoneMerger.findMergedZoneForPosition(x, y, position);
                if (mergedZone) {
                    const meeplesInZone = this.zoneMerger.getZoneMeeples(mergedZone, this.placedMeeples);
                    // Ignorer les cochons pour ce check (ils ne bloquent pas)
                    const realMeeples = meeplesInZone.filter(m => m.type !== 'Pig');
                    hasOwnFarmerInZone = realMeeples.some(m => m.playerId === player?.id);

                    if (realMeeples.length > 0 && hasOwnFarmerInZone) {
                        // Zone déjà occupée par un meeple du joueur → cochon uniquement
                        if (hasPig) {
                            meepleTypes.push({ type: 'Pig', image: `./assets/Meeples/${this.getPlayerColor()}/Pig.png` });
                        }
                        // Pas de Farmer/Large-Farmer supplémentaire
                    } else if (realMeeples.length > 0) {
                        // Zone occupée par un adversaire uniquement → rien à proposer
                    } else {
                        // Zone libre → Farmer (+ Large-Farmer si dispo)
                        if (player?.meeples > 0) {
                            meepleTypes.push({ type: 'Farmer', image: `./assets/Meeples/${this.getPlayerColor()}/Farmer.png` });
                        }
                        if (hasLarge) {
                            meepleTypes.push({ type: 'Large-Farmer', image: `./assets/Meeples/${this.getPlayerColor()}/Large-Farmer.png` });
                        }
                    }
                }
            } else {
                // Pas de zoneMerger : fallback
                if (player?.meeples > 0) {
                    meepleTypes.push({ type: 'Farmer', image: `./assets/Meeples/${this.getPlayerColor()}/Farmer.png` });
                }
                if (hasLarge) {
                    meepleTypes.push({ type: 'Large-Farmer', image: `./assets/Meeples/${this.getPlayerColor()}/Large-Farmer.png` });
                }
            }
        } else if (zoneType === 'road' || zoneType === 'city') {
            // Vérifier si la zone contient déjà un meeple (non-bâtisseur)
            let zoneHasOwnMeeple = false;
            if (this.zoneMerger) {
                const mergedZone = this.zoneMerger.findMergedZoneForPosition(x, y, position);
                if (mergedZone) {
                    const meeplesInZone = this.zoneMerger.getZoneMeeples(mergedZone, this.placedMeeples);
                    const blockingMeeples = meeplesInZone.filter(m => m.type !== 'Builder');
                    if (blockingMeeples.length > 0) {
                        // Zone occupée : seul le Builder est proposé, et uniquement si c'est un meeple du joueur
                        zoneHasOwnMeeple = blockingMeeples.some(
                            m => m.playerId === player?.id &&
                                 m.type !== 'Farmer' && m.type !== 'Large-Farmer'
                        );
                        if (hasBuilder && zoneHasOwnMeeple) {
                            meepleTypes.push({ type: 'Builder', image: `./assets/Meeples/${this.getPlayerColor()}/Builder.png` });
                        }
                        // Pas de Normal/Large sur une zone déjà occupée
                    } else {
                        // Zone libre : Normal + Large (pas de Builder car pas de meeple du joueur ici)
                        if (player?.meeples > 0) {
                            meepleTypes.push({ type: 'Normal', image: `./assets/Meeples/${this.getPlayerColor()}/Normal.png` });
                        }
                        if (hasLarge) {
                            meepleTypes.push({ type: 'Large', image: `./assets/Meeples/${this.getPlayerColor()}/Large.png` });
                        }
                        // ✨ NOUVEAU : Maire, uniquement sur une ville libre
                        if (hasMayor && zoneType === 'city') {
                            meepleTypes.push({ type: 'Mayor', image: `./assets/Meeples/${this.getPlayerColor()}/Mayor.png` });
                        }
                    }
                }
            } else {
                // Pas de zoneMerger : comportement par défaut
                if (player?.meeples > 0) {
                    meepleTypes.push({ type: 'Normal', image: `./assets/Meeples/${this.getPlayerColor()}/Normal.png` });
                }
                if (hasLarge) {
                    meepleTypes.push({ type: 'Large', image: `./assets/Meeples/${this.getPlayerColor()}/Large.png` });
                }
                if (hasMayor && zoneType === 'city') { // ✨ NOUVEAU : Maire
                    meepleTypes.push({ type: 'Mayor', image: `./assets/Meeples/${this.getPlayerColor()}/Mayor.png` });
                }
            }
        } else if (zoneType === 'garden') {
            // Garden → Abbé uniquement (si disponible)
            if (player?.hasAbbot) {
                meepleTypes = [
                    { type: 'Abbot', image: `./assets/Meeples/${this.getPlayerColor()}/Abbot.png` }
                ];
            }
        } else if (zoneType === 'fairy-attach') {
            // Fée — toujours disponible (peut être posée ou volée à un autre joueur)
            meepleTypes = [
                { type: 'Fairy', image: `./assets/Meeples/Fairy.png` }
            ];
        } else if (zoneType === 'dragon-move') {
            // Déplacement dragon — une seule option
            meepleTypes = [
                { type: 'Dragon', image: `./assets/Meeples/Dragon.png` }
            ];
        } else if (zoneType === 'abbe-recall') {
            // Rappel abbé : image abbé avec ↩️ centré + fée si fée active et abbé pas déjà lié
            const _fairyActiveForAbbe = this.config?.extensions?.fairyProtection
                                     || this.config?.extensions?.fairyScoreTurn
                                     || this.config?.extensions?.fairyScoreZone;
            meepleTypes = [
                { type: 'AbbeRecall', image: `./assets/Meeples/${this.getPlayerColor()}/Abbot.png`, overlay: '↩️' }
            ];
            if (_fairyActiveForAbbe && this.currentFairyKey !== `${x},${y},${position}`) {
                meepleTypes.push({ type: 'Fairy', image: `./assets/Meeples/Fairy.png` });
            }
        } else if (zoneType === 'abbey') {
            // Abbey → Normal (si dispo) + Abbé (si dispo) + Large (si dispo)
            if (player?.meeples > 0) {
                meepleTypes.push({ type: 'Normal', image: `./assets/Meeples/${this.getPlayerColor()}/Normal.png` });
            }
            if (player?.hasAbbot) {
                meepleTypes.push({ type: 'Abbot', image: `./assets/Meeples/${this.getPlayerColor()}/Abbot.png` });
            }
            if (hasLarge) {
                meepleTypes.push({ type: 'Large', image: `./assets/Meeples/${this.getPlayerColor()}/Large.png` });
            }
        } else {
            // Par défaut → Normal
            if (player?.meeples > 0) {
                meepleTypes.push({ type: 'Normal', image: `./assets/Meeples/${this.getPlayerColor()}/Normal.png` });
            }
            if (hasLarge) {
                meepleTypes.push({ type: 'Large', image: `./assets/Meeples/${this.getPlayerColor()}/Large.png` });
            }
        }
        
        meepleTypes.forEach(meeple => {
            const option = document.createElement('div');
            option.style.cursor = 'pointer';
            option.style.padding = '2px';
            option.style.borderRadius = '5px';
            option.style.transition = 'background 0.2s';
            
            const img = document.createElement('img');
            img.src = meeple.image;
            const { width, height } = getMeepleSize(meeple.type, 'selector');
            img.style.width  = width;
            img.style.height = height;
            img.style.display = 'block';

            if (meeple.overlay) {
                // Wrapper relatif pour superposer l'emoji
                option.style.position = 'relative';
                const wrapper = document.createElement('div');
                wrapper.style.position = 'relative';
                wrapper.style.display  = 'inline-block';
                wrapper.appendChild(img);
                const badge = document.createElement('span');
                badge.textContent = meeple.overlay;
                badge.style.position  = 'absolute';
                badge.style.top       = '50%';
                badge.style.left      = '50%';
                badge.style.transform = 'translate(-50%, -50%)';
                badge.style.fontSize  = '11px';
                badge.style.lineHeight = '1';
                badge.style.pointerEvents = 'none';
                badge.style.textShadow = '0 0 3px rgba(0,0,0,0.8)';
                wrapper.appendChild(badge);
                option.appendChild(wrapper);
            } else {
                option.appendChild(img);
            }
            
            option.onmouseenter = () => {
                option.style.background = 'rgba(255, 215, 0, 0.2)';
            };
            
            option.onmouseleave = () => {
                option.style.background = 'transparent';
            };
            
            option.onclick = (e) => {
                e.stopPropagation();
                onMeepleSelected(x, y, position, meeple.type);
                setTimeout(() => selector.remove(), 0);
            };
            
            selector.appendChild(option);
        });
        
        // Fermer quand on clique ailleurs
        setTimeout(() => {
            const closeOnClickOutside = (e) => {
                if (!selector.contains(e.target)) {
                    selector.remove();
                    document.removeEventListener('click', closeOnClickOutside);
                }
            };
            document.addEventListener('click', closeOnClickOutside);
        }, 10);
        
        document.body.appendChild(selector);
    }

    /**
     * Cacher le sélecteur
     */
    hide() {
        const selector = document.getElementById('meeple-selector');
        if (selector) selector.remove();
    }

    /**
     * Sélecteur pour le portail magique — mêmes types que normal sauf Bâtisseur/Cochon interdits.
     */
    showPortal(x, y, position, zoneType, mouseX, mouseY, onMeepleSelected) {
        const player = this.gameState.players.find(p => p.id === this.multiplayer.playerId);
        if (!player) return;

        const colorCap = this.getPlayerColor();
        const meepleTypes = [];

        // Meeple normal
        if ((player.meeples ?? 0) > 0) {
            if (zoneType === 'field') {
                meepleTypes.push({ type: 'Farmer', image: `./assets/Meeples/${colorCap}/Farmer.png` });
            } else {
                meepleTypes.push({ type: 'Normal', image: `./assets/Meeples/${colorCap}/Normal.png` });
            }
        }
        // Grand meeple
        if (player.hasLargeMeeple && this.config?.extensions?.largeMeeple) {
            if (zoneType === 'field') {
                meepleTypes.push({ type: 'Large-Farmer', image: `./assets/Meeples/${colorCap}/Large-Farmer.png` });
            } else {
                meepleTypes.push({ type: 'Large', image: `./assets/Meeples/${colorCap}/Large.png` });
            }
        }
        // Abbé uniquement sur abbey/garden
        if (player.hasAbbot && this.config?.extensions?.abbot && (zoneType === 'abbey' || zoneType === 'garden')) {
            meepleTypes.push({ type: 'Abbot', image: `./assets/Meeples/${colorCap}/Abbot.png` });
        }
        // ✨ NOUVEAU : Maire uniquement sur une ville
        if (player.hasMayor && this.config?.extensions?.mayor && zoneType === 'city') {
            meepleTypes.push({ type: 'Mayor', image: `./assets/Meeples/${colorCap}/Mayor.png` });
        }
        // Bâtisseur et Cochon interdits via portail

        if (meepleTypes.length === 0) return;

        const selector = document.createElement('div');
        selector.id = 'meeple-selector';
        selector.style.cssText = `position:fixed;left:${mouseX}px;top:${mouseY - 80}px;transform:translateX(-50%);z-index:1000;display:flex;align-items:flex-end;gap:0;padding:2px;background:rgba(44,62,80,0.5);border-radius:8px;border:2px solid #8e44ad;box-shadow:0 4px 20px rgba(0,0,0,0.5);`;

        meepleTypes.forEach(({ type, image }) => {
            const option = document.createElement('div');
            option.style.cssText = 'cursor:pointer;padding:4px;border-radius:5px;';
            const img = document.createElement('img');
            const cfg = { Normal: 0.44, Farmer: 0.44, Large: 0.44, 'Large-Farmer': 0.44, Abbot: 0.44, Mayor: 0.44 };
            const sizes = { Normal: [69,70], Farmer: [70,69], Large: [79,80], 'Large-Farmer': [80,79], Abbot: [62,80], Mayor: [79,80] };
            const s = cfg[type] ?? 0.44;
            const [w, h] = sizes[type] ?? [69, 70];
            img.src = image;
            img.style.cssText = `width:${Math.round(w*s)}px;height:${Math.round(h*s)}px;display:block;`;
            option.appendChild(img);
            option.onmouseenter = () => { option.style.background = 'rgba(142,68,173,0.2)'; };
            option.onmouseleave = () => { option.style.background = 'transparent'; };
            option.onclick = (e) => {
                e.stopPropagation();
                selector.remove();
                onMeepleSelected(x, y, position, type);
            };
            selector.appendChild(option);
        });

        document.body.appendChild(selector);
        setTimeout(() => {
            const close = (e) => { if (!selector.contains(e.target)) { selector.remove(); document.removeEventListener('click', close); } };
            document.addEventListener('click', close);
        }, 0);
    }

    /**
     * Détruire le module et nettoyer
     */
    destroy() {
        console.log('🧹 MeepleSelectorUI: cleanup');
        this.hide();
    }
}
