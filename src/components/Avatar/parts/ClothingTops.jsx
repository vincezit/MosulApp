/**
 * ClothingTops.jsx
 * Gym stringers, oversized tees, compression shirts, and unlockable fantasy armor.
 */

import React from 'react';

export function ClothingTops({
    topId = 'top_cotton_stringer',
    primaryColor = '#18181b',
    secondaryColor = '#3b82f6',
    gender = 'masculine'
}) {
    if (topId === 'top_bare_chest') {
        return null; // Bare torso lets the muscular body base show
    }

    return (
        <g id="clothing-tops">
            <defs>
                <linearGradient id="armorSteel" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#94a3b8" />
                    <stop offset="40%" stopColor="#475569" />
                    <stop offset="100%" stopColor="#1e293b" />
                </linearGradient>
                <linearGradient id="goldTrim" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#fbbf24" />
                    <stop offset="100%" stopColor="#d97706" />
                </linearGradient>
                <linearGradient id="leatherBrown" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#78350f" />
                    <stop offset="100%" stopColor="#451a03" />
                </linearGradient>
            </defs>

            {/* 1. OLD-SCHOOL COTTON STRINGER */}
            {topId === 'top_cotton_stringer' && (
                <g id="cotton-stringer">
                    {/* Deep cut gym stringer showing delts & lats */}
                    <path
                        d="M 91 62 L 91 76 C 82 85 76 102 78 135 L 82 170 L 118 170 L 122 135 C 124 102 118 85 109 76 L 109 62 C 104 64 96 64 91 62 Z"
                        fill={primaryColor}
                        stroke="#0f172a"
                        strokeWidth="1.2"
                    />
                    {/* Neckline scoop */}
                    <path d="M 91 63 Q 100 82 109 63" fill="none" stroke={secondaryColor} strokeWidth="1.5" />
                    {/* Deep armhole piping */}
                    <path d="M 91 62 Q 80 88 78 135" fill="none" stroke={secondaryColor} strokeWidth="1.2" />
                    <path d="M 109 62 Q 120 88 122 135" fill="none" stroke={secondaryColor} strokeWidth="1.2" />
                    {/* Center chest gym emblem */}
                    <circle cx="100" cy="100" r="3" fill={secondaryColor} />
                </g>
            )}

            {/* 2. OVERSIZED HEAVYWEIGHT PUMP COVER TEE */}
            {topId === 'top_oversized_tee' && (
                <g id="oversized-tee">
                    {/* Wide boxy body & drop shoulders */}
                    <path
                        d="M 88 58 L 62 82 L 56 122 L 68 124 L 72 104 L 74 175 L 126 175 L 128 104 L 132 124 L 144 122 L 138 82 L 112 58 Q 100 64 88 58 Z"
                        fill={primaryColor}
                        stroke="#0f172a"
                        strokeWidth="1.5"
                    />
                    {/* Crew neck collar */}
                    <path d="M 88 58 Q 100 66 112 58" fill="none" stroke={secondaryColor} strokeWidth="2" />
                    {/* Distressed hem / fabric creases */}
                    <path d="M 82 140 Q 100 144 118 140" fill="none" stroke="#000000" strokeWidth="0.8" opacity="0.3" />
                </g>
            )}

            {/* 3. AERO COMPRESSION RASHGUARD */}
            {topId === 'top_compression_rashguard' && (
                <g id="compression-rashguard">
                    {/* Form-fitting silhouette */}
                    <path
                        d="M 86 58 L 64 84 L 52 140 L 60 142 L 70 100 L 75 172 L 125 172 L 130 100 L 140 142 L 148 140 L 136 84 L 114 58 Q 100 62 86 58 Z"
                        fill={primaryColor}
                        stroke="#0f172a"
                        strokeWidth="1.2"
                    />
                    {/* Ergonomic seamlines */}
                    <path d="M 82 82 L 95 125 L 94 172" fill="none" stroke={secondaryColor} strokeWidth="1.5" />
                    <path d="M 118 82 L 105 125 L 106 172" fill="none" stroke={secondaryColor} strokeWidth="1.5" />
                    <path d="M 86 58 Q 100 64 114 58" fill="none" stroke={secondaryColor} strokeWidth="1.8" />
                </g>
            )}

            {/* 4. V-TAPER SLEEVELESS HOODIE */}
            {topId === 'top_sleeveless_hoodie' && (
                <g id="sleeveless-hoodie">
                    {/* Cowl hood folds draped around neck */}
                    <path
                        d="M 80 54 Q 100 48 120 54 Q 128 72 114 74 Q 100 78 86 74 Q 72 72 80 54 Z"
                        fill={secondaryColor}
                        stroke="#0f172a"
                        strokeWidth="1.2"
                    />
                    {/* Torso body */}
                    <path
                        d="M 82 72 C 75 95 74 125 76 172 L 124 172 C 126 125 125 95 118 72 Z"
                        fill={primaryColor}
                        stroke="#0f172a"
                        strokeWidth="1.2"
                    />
                    {/* Kangaroo front pocket */}
                    <path d="M 85 140 L 115 140 L 118 165 L 82 165 Z" fill={secondaryColor} opacity="0.35" stroke="#0f172a" strokeWidth="0.8" />
                </g>
            )}

            {/* 5. COLOSSEUM LEATHER AEGIS */}
            {topId === 'top_gladiator_aegis' && (
                <g id="gladiator-aegis">
                    {/* Cross-chest diagonal leather harness */}
                    <path d="M 68 76 L 120 165 L 112 170 L 62 82 Z" fill="url(#leatherBrown)" stroke="#271103" strokeWidth="1.2" />
                    {/* Center bronze medallion */}
                    <circle cx="92" cy="120" r="7" fill="url(#goldTrim)" stroke="#78350f" strokeWidth="1.5" />
                    {/* Left shoulder leather pauldron */}
                    <path d="M 52 74 Q 68 62 76 76 Q 74 94 56 94 Z" fill="url(#leatherBrown)" stroke="#271103" strokeWidth="1.2" />
                    <circle cx="64" cy="80" r="2.5" fill="url(#goldTrim)" />
                </g>
            )}

            {/* 6. TITAN FORGED BREASTPLATE */}
            {topId === 'top_titan_steel_cuirass' && (
                <g id="titan-cuirass">
                    {/* Chiseled steel torso */}
                    <path
                        d="M 80 62 L 68 82 L 72 170 L 128 170 L 132 82 L 120 62 Z"
                        fill="url(#armorSteel)"
                        stroke="#0f172a"
                        strokeWidth="1.5"
                    />
                    {/* Anatomical chest plate embossing */}
                    <path d="M 80 84 Q 100 96 100 120 Q 100 96 120 84" fill="none" stroke="url(#goldTrim)" strokeWidth="2" />
                    {/* Gold trim along edges */}
                    <line x1="72" y1="168" x2="128" y2="168" stroke="url(#goldTrim)" strokeWidth="3" />
                    {/* Shoulder pauldrons */}
                    <path d="M 54 78 Q 66 66 76 76 L 70 94 Q 58 92 54 78 Z" fill="url(#armorSteel)" stroke="url(#goldTrim)" strokeWidth="1.2" />
                    <path d="M 146 78 Q 134 66 124 76 L 130 94 Q 142 92 146 78 Z" fill="url(#armorSteel)" stroke="url(#goldTrim)" strokeWidth="1.2" />
                </g>
            )}

            {/* 7. CELESTIAL RADIANT ARMOR */}
            {topId === 'top_archangel_cuirass' && (
                <g id="archangel-cuirass" className="filter drop-shadow-[0_0_8px_rgba(251,191,36,0.5)]">
                    {/* Pure white & golden armor */}
                    <path
                        d="M 80 60 L 66 82 L 72 172 L 128 172 L 134 82 L 120 60 Z"
                        fill="#f8fafc"
                        stroke="url(#goldTrim)"
                        strokeWidth="2"
                    />
                    {/* Angelic wing crest in center */}
                    <path d="M 88 105 Q 100 115 100 135 Q 100 115 112 105 Q 100 95 88 105 Z" fill="url(#goldTrim)" />
                    {/* Radiant pauldrons with gold spikes */}
                    <polygon points="50,70 66,60 76,74 60,88" fill="#f8fafc" stroke="url(#goldTrim)" strokeWidth="1.5" />
                    <polygon points="150,70 134,60 124,74 140,88" fill="#f8fafc" stroke="url(#goldTrim)" strokeWidth="1.5" />
                </g>
            )}
        </g>
    );
}
