/**
 * HeadwearParts.jsx
 * Beanies, snapbacks, headbands, Oni mask, Spartan Corinthian helmet, and crown.
 */

import React from 'react';

export function HeadwearParts({ headId = 'head_none', primaryColor = '#18181b' }) {
    if (headId === 'head_none') return null;

    return (
        <g id="headwear-parts">
            {/* 1. SLOUCHY FOLDED BEANIE */}
            {headId === 'head_gym_beanie' && (
                <g id="gym-beanie">
                    <path
                        d="M 84 28 C 84 12 90 8 100 8 C 110 8 116 12 116 28 Z"
                        fill={primaryColor}
                        stroke="#0f172a"
                        strokeWidth="1.2"
                    />
                    {/* Folded rim cuff */}
                    <rect x="83" y="24" width="34" height="7" rx="2" fill={primaryColor} stroke="#0f172a" strokeWidth="1" />
                    <line x1="84" y1="28" x2="116" y2="28" stroke="#3f3f46" strokeWidth="0.8" strokeDasharray="2,2" />
                </g>
            )}

            {/* 2. BACKWARD SNAPBACK CAP */}
            {headId === 'head_backward_snapback' && (
                <g id="backward-snapback">
                    {/* Cap dome */}
                    <path
                        d="M 85 30 C 85 15 92 14 100 14 C 108 14 115 15 115 30 Z"
                        fill={primaryColor}
                        stroke="#0f172a"
                        strokeWidth="1.2"
                    />
                    {/* Backward flat bill protruding back */}
                    <polygon points="90,14 110,14 114,8 86,8" fill="#3b82f6" stroke="#0f172a" strokeWidth="1" />
                    {/* Keyhole cutout & plastic snap track */}
                    <ellipse cx="100" cy="22" rx="4" ry="3" fill="#f0c299" />
                    <rect x="98" y="24" width="4" height="2" fill="#e2e8f0" />
                </g>
            )}

            {/* 3. RETRO SWEAT HEADBAND */}
            {headId === 'head_sweat_headband' && (
                <g id="sweat-headband">
                    <rect x="84" y="22" width="32" height="6" rx="2" fill="#ef4444" stroke="#991b1b" strokeWidth="1" />
                    <line x1="85" y1="25" x2="115" y2="25" stroke="#ffffff" strokeWidth="1.8" />
                </g>
            )}

            {/* 4. DEMON TRAINING ONI MASK */}
            {headId === 'head_oni_mask' && (
                <g id="oni-mask" className="filter drop-shadow-[0_0_4px_rgba(220,38,38,0.5)]">
                    {/* Lower half-face demonic mask */}
                    <path
                        d="M 88 36 C 88 52 92 56 100 56 C 108 56 112 52 112 36 L 108 38 L 100 42 L 92 38 Z"
                        fill="#991b1b"
                        stroke="#0f172a"
                        strokeWidth="1.2"
                    />
                    {/* White fangs protruding upward */}
                    <polygon points="92,42 94,36 96,42" fill="#ffffff" />
                    <polygon points="104,42 106,36 108,42" fill="#ffffff" />
                    {/* Black ventilation grille */}
                    <line x1="97" y1="46" x2="103" y2="46" stroke="#0f172a" strokeWidth="1.5" />
                    <line x1="96" y1="49" x2="104" y2="49" stroke="#0f172a" strokeWidth="1.5" />
                </g>
            )}

            {/* 5. SPARTAN CORINTHIAN HELMET */}
            {headId === 'head_spartan_corinthian' && (
                <g id="spartan-helmet">
                    {/* Red horsehair crest sweeping on top */}
                    <path
                        d="M 98 12 Q 100 -2 106 -2 Q 110 5 106 14 Z"
                        fill="#b91c1c"
                        stroke="#7f1d1d"
                        strokeWidth="1"
                    />
                    <path
                        d="M 96 14 Q 100 0 102 0 Q 106 6 102 16 Z"
                        fill="#dc2626"
                    />
                    {/* Corinthian Bronze Helmet Shell */}
                    <path
                        d="M 83 34 C 82 14 90 10 100 10 C 110 10 118 14 117 34 L 115 50 L 108 42 L 106 50 L 94 50 L 92 42 L 85 50 Z"
                        fill="#b45309"
                        stroke="#78350f"
                        strokeWidth="1.5"
                    />
                    {/* T-shaped eye slit cutout */}
                    <path
                        d="M 90 32 L 110 32 L 108 36 L 102 36 L 102 46 L 98 46 L 98 36 L 92 36 Z"
                        fill="#09090b"
                    />
                    {/* Nose bridge guard */}
                    <rect x="99" y="32" width="2" height="15" fill="#f59e0b" />
                </g>
            )}

            {/* 6. GOLDEN VICTOR CROWN */}
            {headId === 'head_champion_crown' && (
                <g id="champion-crown" className="filter drop-shadow-[0_0_8px_rgba(251,191,36,0.8)] animate-pulse">
                    <polygon
                        points="84,24 88,14 94,20 100,10 106,20 112,14 116,24"
                        fill="#fbbf24"
                        stroke="#b45309"
                        strokeWidth="1.2"
                    />
                    <rect x="84" y="23" width="32" height="4" rx="1" fill="#f59e0b" />
                    {/* Ruby gem in center */}
                    <circle cx="100" cy="18" r="2.5" fill="#dc2626" stroke="#991b1b" strokeWidth="0.5" />
                    <circle cx="91" cy="20" r="1.5" fill="#0284c7" />
                    <circle cx="109" cy="20" r="1.5" fill="#0284c7" />
                </g>
            )}
        </g>
    );
}
