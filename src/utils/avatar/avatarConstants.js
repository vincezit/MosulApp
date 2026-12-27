/**
 * avatarConstants.js
 * Catalog, default configurations, color palettes, and unlock rules
 * for the Sims-esque Fitness Avatar Designer.
 */

export const SKIN_TONES = [
    { id: 'pale', name: 'Ivory', hex: '#fadcbe', shadow: '#e0b796' },
    { id: 'light', name: 'Warm Beige', hex: '#f0c299', shadow: '#d69e74' },
    { id: 'tanned', name: 'Athletic Bronze', hex: '#d99a6c', shadow: '#b8764a' },
    { id: 'olive', name: 'Sun-Kissed Olive', hex: '#ba8053', shadow: '#965e34' },
    { id: 'brown', name: 'Deep Caramel', hex: '#8c532b', shadow: '#6a3b1a' },
    { id: 'dark', name: 'Ebony Gold', hex: '#543019', shadow: '#381c0c' }
];

export const HAIR_COLORS = [
    { id: 'jet_black', name: 'Jet Black', hex: '#1c1917', highlight: '#3f3f46' },
    { id: 'dark_brown', name: 'Dark Chestnut', hex: '#3d2516', highlight: '#633c24' },
    { id: 'light_brown', name: 'Amber Brown', hex: '#6b4226', highlight: '#925c36' },
    { id: 'dirty_blonde', name: 'Dirty Blonde', hex: '#a8854c', highlight: '#cbb075' },
    { id: 'platinum', name: 'Platinum Ice', hex: '#e2e8f0', highlight: '#ffffff' },
    { id: 'crimson', name: 'Gym Bro Crimson', hex: '#991b1b', highlight: '#dc2626' },
    { id: 'neon_cyan', name: 'Cyber Blue', hex: '#0284c7', highlight: '#38bdf8' }
];

export const DYE_PALETTES = [
    { id: 'stealth_black', name: 'Stealth Black', primary: '#18181b', secondary: '#27272a', accent: '#71717a' },
    { id: 'titan_blue', name: 'Titan Cobalt', primary: '#1d4ed8', secondary: '#1e40af', accent: '#60a5fa' },
    { id: 'blood_red', name: 'Berserker Crimson', primary: '#991b1b', secondary: '#7f1d1d', accent: '#ef4444' },
    { id: 'gold_glory', name: 'Olympic Gold', primary: '#d97706', secondary: '#b45309', accent: '#fbbf24' },
    { id: 'military_olive', name: 'Military Olive', primary: '#3f4f34', secondary: '#2c3724', accent: '#84a96c' },
    { id: 'chalk_white', name: 'Raw Chalk White', primary: '#f1f5f9', secondary: '#cbd5e1', accent: '#94a3b8' },
    { id: 'deep_purple', name: 'Radiant Amethyst', primary: '#6b21a8', secondary: '#581c87', accent: '#c084fc' }
];

/**
 * Barbell Plate Thresholds (e1RM in kg)
 * Progresses the visual plates stacked on the barbell:
 * - Empty Bar: 20kg - 59kg (Bar only)
 * - 1 Plate (60kg+ / 135lb): 1 x 20kg plate per side
 * - 2 Plates (100kg+ / 225lb): 2 x 20kg plates per side
 * - 3 Plates (140kg+ / 315lb): 3 x 20kg plates per side
 * - 4 Plates (180kg+ / 405lb): 4 x 20kg plates per side
 * - 5 Plates (220kg+ / 495lb): 5 x 20kg plates per side
 * - 6 Plates (260kg+ / 585lb): 6 x 20kg plates per side (Bending barbell!)
 */
export const BARBELL_PLATE_TIERS = [
    { platesPerSide: 0, minKg: 0, label: 'Empty Olympic Bar (20kg)', totalWeightKg: 20 },
    { platesPerSide: 1, minKg: 60, label: '1 Plate Club (60kg / 135lb)', totalWeightKg: 60 },
    { platesPerSide: 2, minKg: 100, label: '2 Plates Club (100kg / 225lb)', totalWeightKg: 100 },
    { platesPerSide: 3, minKg: 140, label: '3 Plates Club (140kg / 315lb)', totalWeightKg: 140 },
    { platesPerSide: 4, minKg: 180, label: '4 Plates Club (180kg / 405lb)', totalWeightKg: 180 },
    { platesPerSide: 5, minKg: 220, label: '5 Plates Club (220kg / 495lb)', totalWeightKg: 220 },
    { platesPerSide: 6, minKg: 260, label: '6 Plates Mythic (260kg+ / 585lb+)', totalWeightKg: 260 }
];

export function getPlateCountForWeight(e1rmKg = 20) {
    let result = BARBELL_PLATE_TIERS[0];
    for (let i = BARBELL_PLATE_TIERS.length - 1; i >= 0; i--) {
        if (e1rmKg >= BARBELL_PLATE_TIERS[i].minKg) {
            result = BARBELL_PLATE_TIERS[i];
            break;
        }
    }
    return result;
}

/**
 * Complete Item Catalog with Slot, Rarity, and Unlock Rules
 */
export const ITEM_CATALOG = {
    // ----------------------------------------------------
    // TOPS (Torso / Chest / Back)
    // ----------------------------------------------------
    tops: [
        {
            id: 'top_bare_chest',
            name: 'Bare Torso (Chiseled)',
            rarity: 'Common',
            unlock: { type: 'default', desc: 'Unlocked by default' }
        },
        {
            id: 'top_cotton_stringer',
            name: 'Old-School Cotton Stringer',
            rarity: 'Common',
            unlock: { type: 'default', desc: 'Unlocked by default' }
        },
        {
            id: 'top_oversized_tee',
            name: 'Heavyweight Pump Cover',
            rarity: 'Rare',
            unlock: { type: 'muscle_sessions', muscle: 'chest', count: 10, desc: 'Complete 10 Chest Workouts' }
        },
        {
            id: 'top_compression_rashguard',
            name: 'Aero Compression Rashguard',
            rarity: 'Rare',
            unlock: { type: 'muscle_sessions', muscle: 'chest', count: 25, desc: 'Complete 25 Chest Workouts' }
        },
        {
            id: 'top_sleeveless_hoodie',
            name: 'V-Taper Sleeveless Hoodie',
            rarity: 'Epic',
            unlock: { type: 'muscle_sessions', muscle: 'lats', count: 25, desc: 'Complete 25 Back/Lat Workouts' }
        },
        {
            id: 'top_gladiator_aegis',
            name: 'Colosseum Leather Aegis',
            rarity: 'Epic',
            unlock: { type: 'muscle_sessions', muscle: 'chest', count: 50, desc: 'Complete 50 Chest Workouts' }
        },
        {
            id: 'top_titan_steel_cuirass',
            name: 'Titan Forged Breastplate',
            rarity: 'Legendary',
            unlock: { type: 'muscle_sessions', muscle: 'chest', count: 80, desc: 'Complete 80 Chest Workouts' }
        },
        {
            id: 'top_archangel_cuirass',
            name: 'Celestial Radiant Armor',
            rarity: 'Mythic',
            unlock: { type: 'prestige_tier', tier: 5, desc: 'Reach Radiant Prestige Tier' }
        }
    ],

    // ----------------------------------------------------
    // BOTTOMS (Legs / Quads / Hamstrings)
    // ----------------------------------------------------
    bottoms: [
        {
            id: 'bottom_mesh_shorts',
            name: 'Classic Mesh Gym Shorts',
            rarity: 'Common',
            unlock: { type: 'default', desc: 'Unlocked by default' }
        },
        {
            id: 'bottom_quad_tights',
            name: 'Iron Thread Compression Tights',
            rarity: 'Rare',
            unlock: { type: 'muscle_sessions', muscle: 'quads', count: 10, desc: 'Complete 10 Leg Workouts' }
        },
        {
            id: 'bottom_street_joggers',
            name: 'The "Never Skip" Joggers',
            rarity: 'Rare',
            unlock: { type: 'muscle_sessions', muscle: 'quads', count: 25, desc: 'Complete 25 Leg Workouts' }
        },
        {
            id: 'bottom_gladiator_kilt',
            name: 'Spartan Battle Kilt & Tassets',
            rarity: 'Epic',
            unlock: { type: 'muscle_sessions', muscle: 'quads', count: 50, desc: 'Complete 50 Leg Workouts' }
        },
        {
            id: 'bottom_titan_plate_greaves',
            name: 'Titan Heavy Plate Greaves',
            rarity: 'Legendary',
            unlock: { type: 'muscle_sessions', muscle: 'quads', count: 80, desc: 'Complete 80 Leg Workouts' }
        },
        {
            id: 'bottom_hermes_winged_greaves',
            name: 'Hermes Winged Greaves',
            rarity: 'Mythic',
            unlock: { type: 'muscle_sessions', muscle: 'quads', count: 120, desc: 'Complete 120 Leg Workouts' }
        }
    ],

    // ----------------------------------------------------
    // FOOTWEAR
    // ----------------------------------------------------
    shoes: [
        {
            id: 'shoes_barefoot',
            name: 'Barefoot Lifter',
            rarity: 'Common',
            unlock: { type: 'default', desc: 'Unlocked by default' }
        },
        {
            id: 'shoes_deadlift_slippers',
            name: 'Flat Grip Deadlift Slippers',
            rarity: 'Common',
            unlock: { type: 'default', desc: 'Unlocked by default' }
        },
        {
            id: 'shoes_high_top_sneakers',
            name: 'Vintage High-Top Canvas',
            rarity: 'Rare',
            unlock: { type: 'total_workouts', count: 20, desc: 'Log 20 Total Workouts' }
        },
        {
            id: 'shoes_olympic_lifters',
            name: 'Iron-Heel Olympic Squat Boots',
            rarity: 'Epic',
            unlock: { type: 'muscle_sessions', muscle: 'quads', count: 35, desc: 'Complete 35 Leg Workouts' }
        },
        {
            id: 'shoes_titan_sabatons',
            name: 'Steel Forged Sabatons',
            rarity: 'Legendary',
            unlock: { type: 'muscle_sessions', muscle: 'quads', count: 70, desc: 'Complete 70 Leg Workouts' }
        }
    ],

    // ----------------------------------------------------
    // HEADWEAR & HELMETS
    // ----------------------------------------------------
    head: [
        {
            id: 'head_none',
            name: 'No Headwear',
            rarity: 'Common',
            unlock: { type: 'default', desc: 'Unlocked by default' }
        },
        {
            id: 'head_gym_beanie',
            name: 'Slouchy Folded Beanie',
            rarity: 'Common',
            unlock: { type: 'default', desc: 'Unlocked by default' }
        },
        {
            id: 'head_backward_snapback',
            name: 'Backward Snapback Cap',
            rarity: 'Common',
            unlock: { type: 'total_workouts', count: 5, desc: 'Log 5 Workouts' }
        },
        {
            id: 'head_sweat_headband',
            name: 'Retro 80s Sweat Headband',
            rarity: 'Rare',
            unlock: { type: 'streak_days', count: 7, desc: 'Maintain a 7-Day Workout Streak' }
        },
        {
            id: 'head_oni_mask',
            name: 'Demon Training Mask',
            rarity: 'Epic',
            unlock: { type: 'total_workouts', count: 50, desc: 'Log 50 Total Workouts' }
        },
        {
            id: 'head_spartan_corinthian',
            name: 'Spartan War Crest Helmet',
            rarity: 'Legendary',
            unlock: { type: 'level', level: 30, desc: 'Reach Level 30' }
        },
        {
            id: 'head_champion_crown',
            name: 'Golden Victor Crown',
            rarity: 'Mythic',
            unlock: { type: 'league_tier', tier: 'Diamond', desc: 'Achieve Diamond League Tier' }
        }
    ],

    // ----------------------------------------------------
    // BELTS & CORE GEAR
    // ----------------------------------------------------
    belt: [
        {
            id: 'belt_none',
            name: 'No Belt',
            rarity: 'Common',
            unlock: { type: 'default', desc: 'Unlocked by default' }
        },
        {
            id: 'belt_neoprene_support',
            name: 'Neoprene Lumbar Belt',
            rarity: 'Rare',
            unlock: { type: 'muscle_sessions', muscle: 'core', count: 10, desc: 'Complete 10 Core Workouts' }
        },
        {
            id: 'belt_heavy_leather_lever',
            name: '13mm Heavy Steel Lever Belt',
            rarity: 'Epic',
            unlock: { type: 'muscle_sessions', muscle: 'core', count: 30, desc: 'Complete 30 Core/Heavy Workouts' }
        },
        {
            id: 'belt_gold_buckle_championship',
            name: 'Gold Eagle Championship Belt',
            rarity: 'Legendary',
            unlock: { type: 'muscle_sessions', muscle: 'core', count: 60, desc: 'Complete 60 Core Workouts' }
        }
    ],

    // ----------------------------------------------------
    // BACK ITEMS (Barbell, Cloak, Shaker)
    // ----------------------------------------------------
    back: [
        {
            id: 'back_none',
            name: 'No Back Item',
            rarity: 'Common',
            unlock: { type: 'default', desc: 'Unlocked by default' }
        },
        {
            id: 'back_barbell_dynamic',
            name: 'Olympic Barbell (Scales with 1RM!)',
            rarity: 'Epic',
            unlock: { type: 'default', desc: 'Unlocked! Automatically loads plates matching your 1RM.' }
        },
        {
            id: 'back_weighted_vest',
            name: 'Tac-Ops Weighted Vest',
            rarity: 'Rare',
            unlock: { type: 'total_workouts', count: 25, desc: 'Log 25 Workouts' }
        },
        {
            id: 'back_dragon_cloak',
            name: 'Dragonhide Warlord Cape',
            rarity: 'Legendary',
            unlock: { type: 'muscle_sessions', muscle: 'lats', count: 60, desc: 'Complete 60 Back Workouts' }
        }
    ],

    // ----------------------------------------------------
    // ACCESSORIES (Wraps, Sleeves, Shaker)
    // ----------------------------------------------------
    accessory: [
        {
            id: 'acc_none',
            name: 'No Accessories',
            rarity: 'Common',
            unlock: { type: 'default', desc: 'Unlocked by default' }
        },
        {
            id: 'acc_chalked_hands',
            name: 'Powdered Chalk Hands & Wrist Wraps',
            rarity: 'Common',
            unlock: { type: 'default', desc: 'Unlocked by default' }
        },
        {
            id: 'acc_knee_sleeves',
            name: '7mm Heavy Neoprene Knee Sleeves',
            rarity: 'Rare',
            unlock: { type: 'muscle_sessions', muscle: 'quads', count: 15, desc: 'Complete 15 Leg Workouts' }
        },
        {
            id: 'acc_smart_watch',
            name: 'Titan Bio-Tracker Watch',
            rarity: 'Rare',
            unlock: { type: 'streak_days', count: 5, desc: 'Maintain a 5-Day Workout Streak' }
        },
        {
            id: 'acc_shaker_cup',
            name: 'Stainless Steel Protein Shaker',
            rarity: 'Common',
            unlock: { type: 'total_workouts', count: 10, desc: 'Log 10 Workouts' }
        }
    ],

    // ----------------------------------------------------
    // AURAS & VISUAL EFFECTS
    // ----------------------------------------------------
    aura: [
        {
            id: 'aura_none',
            name: 'No Aura',
            rarity: 'Common',
            unlock: { type: 'default', desc: 'Unlocked by default' }
        },
        {
            id: 'aura_chalk_dust',
            name: 'Floating Chalk Cloud',
            rarity: 'Rare',
            unlock: { type: 'total_workouts', count: 30, desc: 'Log 30 Total Workouts' }
        },
        {
            id: 'aura_golden_shockwave',
            name: 'Golden Shockwave Pulse',
            rarity: 'Legendary',
            unlock: { type: 'prestige_tier', tier: 3, desc: 'Reach Gold Prestige Tier' }
        },
        {
            id: 'aura_electric_surge',
            name: 'Titan Blue Lightning Surge',
            rarity: 'Mythic',
            unlock: { type: 'prestige_tier', tier: 4, desc: 'Reach Platinum Prestige Tier' }
        }
    ]
};

/**
 * Hair & Facial Features
 */
export const HAIR_STYLES = [
    { id: 'buzz', name: 'Buzz Cut' },
    { id: 'fade', name: 'High & Tight Fade' },
    { id: 'spiky', name: 'Athletic Spiky' },
    { id: 'messy_top', name: 'Messy Textured Top' },
    { id: 'man_bun', name: 'Lifter Topknot / Bun' },
    { id: 'long_flow', name: 'Long Flow' }
];

export const FACIAL_HAIR_STYLES = [
    { id: 'clean', name: 'Clean Shaven' },
    { id: 'stubble', name: 'Heavy Stubble' },
    { id: 'groomed_beard', name: 'Groomed Box Beard' },
    { id: 'spartan_beard', name: 'Full Spartan Beard' }
];

export const MUSCLE_DEFINITIONS = [
    { id: 'novice', name: 'Novice (Lean Athletic)' },
    { id: 'toned', name: 'Toned (Defined Abs)' },
    { id: 'chiseled', name: 'Chiseled (V-Taper & Quad Cuts)' },
    { id: 'colossus', name: 'Colossus (Titan Mass & Striations)' }
];

/**
 * Default starting avatar state
 */
export const DEFAULT_AVATAR_CONFIG = {
    gender: 'masculine', // 'masculine' | 'feminine'
    muscleDefinition: 'toned',
    skinTone: 'tanned',
    hairStyle: 'fade',
    hairColor: 'jet_black',
    facialHair: 'stubble',
    equipped: {
        top: 'top_cotton_stringer',
        bottom: 'bottom_mesh_shorts',
        shoes: 'shoes_deadlift_slippers',
        head: 'head_none',
        belt: 'belt_none',
        back: 'back_barbell_dynamic',
        accessory: 'acc_chalked_hands',
        aura: 'aura_none'
    },
    colors: {
        topPrimary: '#18181b',
        topSecondary: '#3b82f6',
        bottomPrimary: '#27272a',
        bottomSecondary: '#3b82f6',
        plateColor: '#1e293b' // cast iron dark grey or Olympic color
    },
    simulated1RM: 100 // default 100kg (2 plates) for testing
};
