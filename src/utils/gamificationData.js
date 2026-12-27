/**
 * gamificationData.js
 * Prestige-based Gamification System
 */

export const PRESTIGE_TIERS = [
    { id: 1, name: 'Bronze', color: 'from-amber-700 to-amber-900', border: 'border-amber-600' },
    { id: 2, name: 'Silver', color: 'from-slate-400 to-slate-600', border: 'border-slate-300' },
    { id: 3, name: 'Gold', color: 'from-yellow-400 to-yellow-600', border: 'border-yellow-400' },
    { id: 4, name: 'Platinum', color: 'from-cyan-300 to-blue-500', border: 'border-cyan-300' },
    { id: 5, name: 'Radiant', color: 'from-fuchsia-500 to-rose-500', border: 'border-fuchsia-400' }
];

export const SPECIES = [
    { id: 'virus', name: 'Virus', icon: '🦠', baseLogoId: 1, ranks: ['Dormant Virus', 'Weak-Strain Virus', 'Common Cold Virus', 'Mutating Virus', 'Weaponized Virus'] },
    { id: 'bacteria', name: 'Bacteria', icon: '🧫', baseLogoId: 6, ranks: ['Antibiotic-Sensitive', 'Struggling Colony', 'Rapidly Dividing', 'Resistant Bacteria', 'Superbug'] },
    { id: 'yeast', name: 'Yeast', icon: '🍞', baseLogoId: 11, ranks: ['Starved Yeast', 'Fermenting Yeast', 'Expanding Colony', 'Aggressive Fermenter', 'Industrial Strain'] },
    { id: 'beetle', name: 'Beetle', icon: '🪲', baseLogoId: 16, ranks: ['Soft-Shell Beetle', 'Burrowing Beetle', 'Armored Beetle', 'Rhinoceros Beetle', 'Titan Beetle'] },
    { id: 'spider', name: 'Spider', icon: '🕷️', baseLogoId: 21, ranks: ['Webless Spider', 'House Spider', 'Orb Weaver', 'Wolf Spider', 'Black Widow'] },
    { id: 'scorpion', name: 'Scorpion', icon: '🦂', baseLogoId: 26, ranks: ['Sand Scorpion', 'Stinger Ready', 'Venomous Scorpion', 'Deathstalker', 'Emperor Scorpion'] },

    // Realm 2.5
    { id: 'mouse', name: 'Mouse', icon: '🐭', baseLogoId: 31, ranks: ['Shivering Mouse', 'Field Mouse', 'Quick Mouse', 'Survivor Mouse', 'Plague Survivor'] },
    { id: 'rabbit', name: 'Rabbit', icon: '🐰', baseLogoId: 36, ranks: ['Timid Rabbit', 'Burrow Rabbit', 'Wild Hare', 'Jackrabbit', 'Alpha Hare'] },
    { id: 'deer', name: 'Deer', icon: '🦌', baseLogoId: 51, ranks: ['Newborn Fawn', 'Wobbly Fawn', 'Young Buck', 'Growing Stag', 'Antlered Stag'] },
    { id: 'sheep', name: 'Sheep', icon: '🐑', baseLogoId: 56, ranks: ['Lost Lamb', 'Grazing Sheep', 'Thick-Wool Sheep', 'Ram', 'Bighorn Ram'] },

    // Realm 2
    { id: 'trout', name: 'Trout', icon: '🐟', baseLogoId: 61, ranks: ['Small Fry', 'Stream Trout', 'River Trout', 'Silver Trout', 'Trophy Trout'] },
    { id: 'piranha', name: 'Piranha', icon: '🐠', baseLogoId: 66, ranks: ['Solo Piranha', 'Feeding Piranha', 'Frenzy Piranha', 'Blood-Frenzy', 'River Terror'] },
    { id: 'pike', name: 'Pike', icon: '🐊', baseLogoId: 71, ranks: ['Young Pike', 'Ambush Pike', 'River Stalker', 'Northern Pike', 'Apex Pike'] },
    { id: 'hawk', name: 'Hawk', icon: '🦅', baseLogoId: 76, ranks: ['Nestling Hawk', 'Hunting Hawk', 'Talon Hawk', 'Red-Tailed Hawk', 'Sky Hunter'] },
    { id: 'eagle', name: 'Eagle', icon: '🦅', baseLogoId: 81, ranks: ['Young Eagle', 'Soaring Eagle', 'Golden Eagle', 'Imperial Eagle', 'Apex Eagle'] },
    { id: 'wolf', name: 'Wolf', icon: '🐺', baseLogoId: 86, ranks: ['Lone Wolf', 'Pack Wolf', 'Alpha Wolf', 'Dire Wolf', 'Mythic Wolf'] },
    { id: 'lynx', name: 'Lynx', icon: '🐆', baseLogoId: 91, ranks: ['Silent Lynx', 'Snow Lynx', 'Predator Lynx', 'Shadow Lynx', 'Ghost Lynx'] },

    // Realm 3
    { id: 'elephant', name: 'Elephant', icon: '🐘', baseLogoId: 96, ranks: ['Young Bull', 'Tusked Bull', 'War Elephant', 'Mammoth Spirit', 'Earthshaker'] },
    { id: 'polar_bear', name: 'Polar Bear', icon: '🐻‍❄️', baseLogoId: 101, ranks: ['Arctic Bear', 'Ice Stalker', 'Apex Polar Bear', 'Glacier King', 'White Death'] },
    { id: 'shark', name: 'Great White', icon: '🦈', baseLogoId: 106, ranks: ['Juvenile Shark', 'Coastal Hunter', 'Deep Water Hunter', 'Great White', 'Ocean Apex'] },
    { id: 'orca', name: 'Killer Whale', icon: '🐋', baseLogoId: 111, ranks: ['Young Orca', 'Pod Hunter', 'Coordinated Hunter', 'Apex Orca', 'Ocean Dominator'] },

    // Realm 4
    { id: 'boar', name: 'Boar', icon: '🐗', baseLogoId: 116, ranks: ['Young Boar', 'Charging Boar', 'Battle Boar', 'Ironhide Boar', 'Juggernaut Boar'] },
    { id: 'chimpanzee', name: 'Chimpanzee', icon: '🦍', baseLogoId: 121, ranks: ['Young Chimpanzee', 'Tool User', 'Primate Strength', 'Alpha Chimpanzee', 'Primate King'] },
    { id: 'gorilla', name: 'Gorilla', icon: '🦍', baseLogoId: 126, ranks: ['Silverback Initiate', 'Young Silverback', 'Dominant Silverback', 'Mountain Gorilla', 'Alpha Silverback'] },
    { id: 'bear', name: 'Bear', icon: '🐻', baseLogoId: 131, ranks: ['Black Bear', 'Grizzly', 'Kodiak', 'Rage Bear', 'Apex Bear'] },
    { id: 'rhino', name: 'Rhino', icon: '🦏', baseLogoId: 136, ranks: ['Young Rhino', 'Charging Rhino', 'Battle Rhino', 'Ironhide Rhino', 'Juggernaut Rhino'] },


    // Realm 5
    { id: 'gladiator', name: 'Gladiator', icon: '🗡️', baseLogoId: 141, ranks: ['Arena Recruit', 'Blooded Fighter', 'Arena Veteran', 'Arena Champion', 'Colosseum Legend'] },
    { id: 'spartan', name: 'Spartan', icon: '🛡️', baseLogoId: 146, ranks: ['Spartan Initiate', 'Hoplite', 'Shield Bearer', 'Spartan Elite', 'Spartan Warlord'] },
    { id: 'knight', name: 'Knight', icon: '🏰', baseLogoId: 151, ranks: ['Squire', 'Armored Knight', 'Battle Knight', 'Crusader', 'High Knight'] },
    { id: 'warlord', name: 'Warlord', icon: '👑', baseLogoId: 156, ranks: ['Clan Leader', 'Raider', 'Conqueror', 'High Warlord', 'Supreme Warlord'] },

    // Realm 6
    { id: 'demigod', name: 'Demi-God', icon: '⚡', baseLogoId: 161, ranks: ['Awakened', 'Ascended', 'Radiant', 'Divine', 'God-Blooded'] },
    { id: 'titan', name: 'Titan', icon: '🗿', baseLogoId: 166, ranks: ['Rising Titan', 'Mountain Titan', 'Storm Titan', 'Worldbreaker', 'Colossus'] },
    { id: 'archangel', name: 'Archangel', icon: '🪽', baseLogoId: 171, ranks: ['Winged Herald', 'Flamebearer', 'Seraphic', 'Celestial', 'Divine Archangel'] },
    { id: 'god', name: 'God', icon: '☀️', baseLogoId: 176, ranks: ['Lesser God', 'War God', 'Storm God', 'Overlord', 'Eternal'] }
];

export const ALL_RANKS = [];

PRESTIGE_TIERS.forEach((tier, tierIndex) => {
    SPECIES.forEach((species, index) => {
        const customRankName = species.ranks[tierIndex];

        ALL_RANKS.push({
            realmName: `Prestige ${tier.id} - ${tier.name}`,     // Repurposed field for legacy compatibility
            realmIndex: tier.id - 1,
            speciesName: species.name,
            speciesIndex: index,
            speciesIcon: species.icon,
            rankName: customRankName,
            prestigeTier: tier.id,
            prestigeName: tier.name,
            prestigeColor: tier.color,
            prestigeBorder: tier.border,
            logoId: species.baseLogoId + (tier.id - 1),
            id: `p${tier.id}_${species.id}`
        });
    });
});
