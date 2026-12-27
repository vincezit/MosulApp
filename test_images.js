import fs from 'fs';
import { PRESTIGE_TIERS, SPECIES } from './src/utils/gamificationData.js';

const ALL_RANKS = [];
PRESTIGE_TIERS.forEach((tier, tierIndex) => {
    SPECIES.forEach((species, index) => {
        ALL_RANKS.push({
            logoId: species.baseLogoId + (tier.id - 1),
        });
    });
});

const missing = [];
ALL_RANKS.forEach(r => {
    if (!fs.existsSync(`./public/ranks/${r.logoId}.webp`)) {
        missing.push(r.logoId);
    }
});

console.log("Missing images:", missing);
