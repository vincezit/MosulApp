/**
 * AvatarRenderer.jsx
 * Master SVG paper-doll compositor for the customizable fitness character.
 * Assembles all layers in calibrated anatomical z-order with dynamic colors,
 * e1RM barbell progression, and selectable display sizes.
 */

import React from 'react';
import { BodySilhouette } from './parts/BodySilhouette.jsx';
import { BarbellBackItem } from './parts/BarbellBackItem.jsx';
import { HairAndFace } from './parts/HairAndFace.jsx';
import { ClothingTops } from './parts/ClothingTops.jsx';
import { ClothingBottoms } from './parts/ClothingBottoms.jsx';
import { FootwearParts } from './parts/FootwearParts.jsx';
import { BeltsAndGear } from './parts/BeltsAndGear.jsx';
import { HeadwearParts } from './parts/HeadwearParts.jsx';
import { AuraEffects } from './parts/AuraEffects.jsx';
import { DEFAULT_AVATAR_CONFIG } from '../../utils/avatar/avatarConstants.js';

export function AvatarRenderer({
    avatarConfig = DEFAULT_AVATAR_CONFIG,
    size = 'md', // 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'custom'
    animated = true,
    interactive = false,
    onBodyPartClick = null,
    className = ''
}) {
    const config = {
        ...DEFAULT_AVATAR_CONFIG,
        ...(avatarConfig || {}),
        equipped: {
            ...DEFAULT_AVATAR_CONFIG.equipped,
            ...(avatarConfig?.equipped || {})
        },
        colors: {
            ...DEFAULT_AVATAR_CONFIG.colors,
            ...(avatarConfig?.colors || {})
        }
    };

    const {
        gender = 'masculine',
        muscleDefinition = 'toned',
        skinTone = 'tanned',
        hairStyle = 'fade',
        hairColor = 'jet_black',
        facialHair = 'stubble',
        equipped = {},
        colors = {},
        simulated1RM = 100
    } = config;

    // Dimensions lookup based on size
    const sizeMap = {
        xs: 'w-8 h-12',
        sm: 'w-12 h-18',
        md: 'w-20 h-30',
        lg: 'w-40 h-60',
        xl: 'w-64 h-96 max-w-full'
    };

    const sizeClass = sizeMap[size] || '';

    return (
        <div className={`relative inline-flex items-center justify-center select-none ${sizeClass} ${className}`}>
            <svg
                viewBox="0 0 200 320"
                className={`w-full h-full drop-shadow-md overflow-visible ${animated ? 'hover:scale-[1.02] transition-transform duration-300' : ''}`}
                xmlns="http://www.w3.org/2000/svg"
            >
                {/* 1. BACKGROUND AURAS */}
                <AuraEffects auraId={equipped.aura} layer="back" />

                {/* 2. BACK ITEM: DYNAMIC OLYMPIC BARBELL (Scales with 1RM) */}
                {equipped.back === 'back_barbell_dynamic' && (
                    <BarbellBackItem
                        e1rm={simulated1RM || 100}
                        plateColor={colors.plateColor}
                    />
                )}

                {/* 3. BASE ATHLETIC BODY SILHOUETTE */}
                <g
                    className={interactive ? 'cursor-pointer hover:opacity-90' : ''}
                    onClick={() => interactive && onBodyPartClick && onBodyPartClick('identity')}
                >
                    <BodySilhouette
                        gender={gender}
                        skinTone={skinTone}
                        muscleTier={muscleDefinition}
                    />
                </g>

                {/* 4. HAIR & FACIAL FEATURES */}
                <g
                    className={interactive ? 'cursor-pointer hover:opacity-90' : ''}
                    onClick={() => interactive && onBodyPartClick && onBodyPartClick('identity')}
                >
                    <HairAndFace
                        hairStyle={hairStyle}
                        hairColor={hairColor}
                        facialHair={facialHair}
                        gender={gender}
                    />
                </g>

                {/* 5. BOTTOMS (Shorts, Tights, Joggers, Titan Greaves) */}
                <g
                    className={interactive ? 'cursor-pointer hover:opacity-90' : ''}
                    onClick={() => interactive && onBodyPartClick && onBodyPartClick('bottoms')}
                >
                    <ClothingBottoms
                        bottomId={equipped.bottom}
                        primaryColor={colors.bottomPrimary}
                        secondaryColor={colors.bottomSecondary}
                        gender={gender}
                    />
                </g>

                {/* 6. FOOTWEAR (Slippers, High-tops, Squat boots, Sabatons) */}
                <g
                    className={interactive ? 'cursor-pointer hover:opacity-90' : ''}
                    onClick={() => interactive && onBodyPartClick && onBodyPartClick('shoes')}
                >
                    <FootwearParts
                        shoesId={equipped.shoes}
                        primaryColor={colors.bottomPrimary}
                    />
                </g>

                {/* 7. TOPS (Stringer, Pump cover, Compression, Armor) */}
                <g
                    className={interactive ? 'cursor-pointer hover:opacity-90' : ''}
                    onClick={() => interactive && onBodyPartClick && onBodyPartClick('tops')}
                >
                    <ClothingTops
                        topId={equipped.top}
                        primaryColor={colors.topPrimary}
                        secondaryColor={colors.topSecondary}
                        gender={gender}
                    />
                </g>

                {/* 8. BELTS & GEAR (Lever belt, Knee sleeves, Chalked wraps) */}
                <g
                    className={interactive ? 'cursor-pointer hover:opacity-90' : ''}
                    onClick={() => interactive && onBodyPartClick && onBodyPartClick('belt')}
                >
                    <BeltsAndGear
                        beltId={equipped.belt}
                        accessoryId={equipped.accessory}
                    />
                </g>

                {/* 9. HEADWEAR (Beanie, Snapback, Corinthian Helm, Crown) */}
                <g
                    className={interactive ? 'cursor-pointer hover:opacity-90' : ''}
                    onClick={() => interactive && onBodyPartClick && onBodyPartClick('head')}
                >
                    <HeadwearParts
                        headId={equipped.head}
                        primaryColor={colors.topPrimary}
                    />
                </g>

                {/* 10. FOREGROUND AURAS (Chalk dust, floating sparks) */}
                <AuraEffects auraId={equipped.aura} layer="front" />
            </svg>
        </div>
    );
}
