/**
 * ClothingBottoms.jsx
 * Gym shorts, compression tights, joggers, and unlockable leg armor (Titan Greaves).
 */

import React from 'react';

export function ClothingBottoms({
    bottomId = 'bottom_mesh_shorts',
    primaryColor = '#27272a',
    secondaryColor = '#3b82f6',
    gender = 'masculine'
}) {
    return (
        <g id="clothing-bottoms">
            <defs>
                <linearGradient id="greaveSteel" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#94a3b8" />
                    <stop offset="50%" stopColor="#475569" />
                    <stop offset="100%" stopColor="#1e293b" />
                </linearGradient>
                <linearGradient id="greaveGold" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#fbbf24" />
                    <stop offset="100%" stopColor="#d97706" />
                </linearGradient>
            </defs>

            {/* 1. CLASSIC MESH GYM SHORTS (Above-the-knee quad show) */}
            {bottomId === 'bottom_mesh_shorts' && (
                <g id="mesh-shorts">
                    {/* Left & Right short legs */}
                    <path
                        d="M 78 165 L 68 220 L 92 220 L 98 185 L 102 185 L 108 220 L 132 220 L 122 165 Z"
                        fill={primaryColor}
                        stroke="#0f172a"
                        strokeWidth="1.2"
                    />
                    {/* Elastic waistband */}
                    <rect x="76" y="165" width="48" height="6" rx="2" fill={secondaryColor} stroke="#0f172a" strokeWidth="0.8" />
                    {/* Side athletic racing stripes */}
                    <line x1="77" y1="171" x2="69" y2="220" stroke={secondaryColor} strokeWidth="2.5" />
                    <line x1="123" y1="171" x2="131" y2="220" stroke={secondaryColor} strokeWidth="2.5" />
                    {/* Drawstring */}
                    <line x1="98" y1="171" x2="97" y2="178" stroke="#ffffff" strokeWidth="1" />
                    <line x1="102" y1="171" x2="103" y2="178" stroke="#ffffff" strokeWidth="1" />
                </g>
            )}

            {/* 2. IRON THREAD COMPRESSION TIGHTS */}
            {bottomId === 'bottom_quad_tights' && (
                <g id="compression-tights">
                    {/* Full length tights */}
                    <path
                        d="M 78 165 L 67 225 L 72 288 L 86 288 L 88 260 L 98 180 L 102 180 L 112 260 L 114 288 L 128 288 L 133 225 L 122 165 Z"
                        fill={primaryColor}
                        stroke="#0f172a"
                        strokeWidth="1.2"
                    />
                    {/* High-visibility compression contour lines */}
                    <path d="M 75 185 Q 70 220 74 250" fill="none" stroke={secondaryColor} strokeWidth="1.5" />
                    <path d="M 85 185 Q 89 220 85 250" fill="none" stroke={secondaryColor} strokeWidth="1.5" />
                    <path d="M 125 185 Q 130 220 126 250" fill="none" stroke={secondaryColor} strokeWidth="1.5" />
                    <path d="M 115 185 Q 111 220 115 250" fill="none" stroke={secondaryColor} strokeWidth="1.5" />
                    <rect x="76" y="165" width="48" height="5" fill={secondaryColor} />
                </g>
            )}

            {/* 3. THE "NEVER SKIP" STREET JOGGERS */}
            {bottomId === 'bottom_street_joggers' && (
                <g id="street-joggers">
                    {/* Relaxed fit tapered down to ankle cuffs */}
                    <path
                        d="M 78 165 L 64 225 L 70 286 L 86 286 L 90 260 L 98 180 L 102 180 L 110 260 L 114 286 L 130 286 L 136 225 L 122 165 Z"
                        fill={primaryColor}
                        stroke="#0f172a"
                        strokeWidth="1.5"
                    />
                    {/* Ribbed ankle cuffs */}
                    <rect x="70" y="284" width="16" height="5" rx="1" fill="#18181b" stroke="#0f172a" strokeWidth="0.8" />
                    <rect x="114" y="284" width="16" height="5" rx="1" fill="#18181b" stroke="#0f172a" strokeWidth="0.8" />
                    {/* Bold leg text stripe on left thigh */}
                    <rect x="67" y="195" width="4" height="40" fill={secondaryColor} />
                    <line x1="69" y1="195" x2="69" y2="235" stroke="#ffffff" strokeWidth="1.2" strokeDasharray="2,3" />
                </g>
            )}

            {/* 4. SPARTAN BATTLE KILT & TASSETS */}
            {bottomId === 'bottom_gladiator_kilt' && (
                <g id="gladiator-kilt">
                    {/* Belt band */}
                    <rect x="74" y="165" width="52" height="7" fill="#78350f" stroke="#451a03" strokeWidth="1" />
                    {/* Hanging leather pteruges (tassets) with bronze tips */}
                    {[-18, -9, 0, 9, 18].map((offset, i) => (
                        <g key={`tasset-${i}`}>
                            <rect
                                x={97 + offset}
                                y="172"
                                width="7"
                                height="48"
                                rx="1"
                                fill="#451a03"
                                stroke="#1c0b02"
                                strokeWidth="0.8"
                            />
                            <rect
                                x={97 + offset}
                                y="214"
                                width="7"
                                height="6"
                                fill="url(#greaveGold)"
                            />
                        </g>
                    ))}
                </g>
            )}

            {/* 5. TITAN HEAVY PLATE GREAVES */}
            {bottomId === 'bottom_titan_plate_greaves' && (
                <g id="titan-greaves">
                    {/* Left Leg Armor Plate */}
                    <path
                        d="M 76 170 L 64 210 L 68 288 L 88 288 L 90 240 L 86 170 Z"
                        fill="url(#greaveSteel)"
                        stroke="#0f172a"
                        strokeWidth="1.5"
                    />
                    {/* Left Knee Cop */}
                    <polygon points="62,228 72,216 82,228 72,240" fill="url(#greaveGold)" stroke="#78350f" strokeWidth="1" />

                    {/* Right Leg Armor Plate */}
                    <path
                        d="M 124 170 L 136 210 L 132 288 L 112 288 L 110 240 L 114 170 Z"
                        fill="url(#greaveSteel)"
                        stroke="#0f172a"
                        strokeWidth="1.5"
                    />
                    {/* Right Knee Cop */}
                    <polygon points="118,228 128,216 138,228 128,240" fill="url(#greaveGold)" stroke="#78350f" strokeWidth="1" />

                    {/* Golden shin ridges */}
                    <line x1="77" y1="242" x2="78" y2="286" stroke="url(#greaveGold)" strokeWidth="2.5" />
                    <line x1="123" y1="242" x2="122" y2="286" stroke="url(#greaveGold)" strokeWidth="2.5" />
                </g>
            )}

            {/* 6. HERMES WINGED GREAVES */}
            {bottomId === 'bottom_hermes_winged_greaves' && (
                <g id="hermes-greaves" className="filter drop-shadow-[0_0_6px_rgba(251,191,36,0.6)]">
                    {/* Glowing gold shin plates */}
                    <path d="M 68 230 L 70 290 L 86 290 L 88 230 Z" fill="url(#greaveGold)" stroke="#78350f" strokeWidth="1" />
                    <path d="M 132 230 L 130 290 L 114 290 L 112 230 Z" fill="url(#greaveGold)" stroke="#78350f" strokeWidth="1" />
                    {/* Outer Feathery Wings */}
                    <path d="M 64 250 Q 48 240 52 230 Q 62 235 66 244" fill="#ffffff" stroke="url(#greaveGold)" strokeWidth="1" />
                    <path d="M 64 260 Q 44 255 50 244 Q 60 250 66 256" fill="#ffffff" stroke="url(#greaveGold)" strokeWidth="1" />
                    <path d="M 136 250 Q 152 240 148 230 Q 138 235 134 244" fill="#ffffff" stroke="url(#greaveGold)" strokeWidth="1" />
                    <path d="M 136 260 Q 156 255 150 244 Q 140 250 134 256" fill="#ffffff" stroke="url(#greaveGold)" strokeWidth="1" />
                </g>
            )}
        </g>
    );
}
