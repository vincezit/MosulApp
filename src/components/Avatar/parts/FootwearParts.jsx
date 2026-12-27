/**
 * FootwearParts.jsx
 * Deadlift slippers, high-tops, Olympic squat lifters, and steel sabatons.
 */

import React from 'react';

export function FootwearParts({ shoesId = 'shoes_deadlift_slippers', primaryColor = '#18181b' }) {
    if (shoesId === 'shoes_barefoot') {
        return null; // Barefoot lifter
    }

    return (
        <g id="footwear-parts">
            {/* 1. FLAT GRIP DEADLIFT SLIPPERS */}
            {shoesId === 'shoes_deadlift_slippers' && (
                <g id="deadlift-slippers">
                    {/* Left slipper */}
                    <path d="M 72 290 L 66 308 L 88 308 L 88 290 Z" fill="#0f172a" stroke="#334155" strokeWidth="1" />
                    <line x1="65" y1="308" x2="89" y2="308" stroke="#f97316" strokeWidth="2" /> {/* Thin high-grip orange gum sole */}

                    {/* Right slipper */}
                    <path d="M 128 290 L 134 308 L 112 308 L 112 290 Z" fill="#0f172a" stroke="#334155" strokeWidth="1" />
                    <line x1="111" y1="308" x2="135" y2="308" stroke="#f97316" strokeWidth="2" />
                </g>
            )}

            {/* 2. VINTAGE HIGH-TOP CANVAS */}
            {shoesId === 'shoes_high_top_sneakers' && (
                <g id="high-top-sneakers">
                    {/* Left sneaker */}
                    <path d="M 72 284 L 64 310 L 90 310 L 88 284 Z" fill={primaryColor} stroke="#0f172a" strokeWidth="1.2" />
                    {/* White toe cap & foxing tape sole */}
                    <ellipse cx="68" cy="308" rx="5" ry="3" fill="#ffffff" />
                    <rect x="63" y="306" width="28" height="4" fill="#ffffff" stroke="#0f172a" strokeWidth="0.8" />
                    {/* White round ankle patch */}
                    <circle cx="82" cy="292" r="3.5" fill="#ffffff" stroke="#0f172a" strokeWidth="0.5" />
                    <polygon points="82,290 83,293 85,293 83.5,294.5 84,297 82,295.5 80,297 80.5,294.5 79,293 81,293" fill="#b91c1c" />

                    {/* Right sneaker */}
                    <path d="M 128 284 L 136 310 L 110 310 L 112 284 Z" fill={primaryColor} stroke="#0f172a" strokeWidth="1.2" />
                    <ellipse cx="132" cy="308" rx="5" ry="3" fill="#ffffff" />
                    <rect x="109" y="306" width="28" height="4" fill="#ffffff" stroke="#0f172a" strokeWidth="0.8" />
                    <circle cx="118" cy="292" r="3.5" fill="#ffffff" stroke="#0f172a" strokeWidth="0.5" />
                    <polygon points="118,290 119,293 121,293 119.5,294.5 120,297 118,295.5 116,297 116.5,294.5 115,293 117,293" fill="#b91c1c" />
                </g>
            )}

            {/* 3. OLYMPIC WEIGHTLIFTING SQUAT BOOTS */}
            {shoesId === 'shoes_olympic_lifters' && (
                <g id="olympic-lifters">
                    {/* Left boot with stacked wood heel */}
                    <path d="M 72 280 L 64 308 L 90 308 L 88 280 Z" fill="#ffffff" stroke="#0f172a" strokeWidth="1.2" />
                    {/* Elevated wood wedge heel */}
                    <polygon points="78,304 88,304 89,310 76,310" fill="#92400e" stroke="#451a03" strokeWidth="0.8" />
                    <line x1="64" y1="309" x2="89" y2="309" stroke="#000000" strokeWidth="2" />
                    {/* Dual midfoot lockdown straps */}
                    <rect x="68" y="288" width="18" height="3" fill="#dc2626" stroke="#0f172a" strokeWidth="0.6" />
                    <rect x="66" y="295" width="20" height="3" fill="#dc2626" stroke="#0f172a" strokeWidth="0.6" />

                    {/* Right boot */}
                    <path d="M 128 280 L 136 308 L 110 308 L 112 280 Z" fill="#ffffff" stroke="#0f172a" strokeWidth="1.2" />
                    <polygon points="122,304 112,304 111,310 124,310" fill="#92400e" stroke="#451a03" strokeWidth="0.8" />
                    <line x1="136" y1="309" x2="111" y2="309" stroke="#000000" strokeWidth="2" />
                    <rect x="114" y="288" width="18" height="3" fill="#dc2626" stroke="#0f172a" strokeWidth="0.6" />
                    <rect x="114" y="295" width="20" height="3" fill="#dc2626" stroke="#0f172a" strokeWidth="0.6" />
                </g>
            )}

            {/* 4. STEEL FORGED SABATONS */}
            {shoesId === 'shoes_titan_sabatons' && (
                <g id="titan-sabatons">
                    {/* Left steel boot */}
                    <path d="M 70 286 L 62 310 L 90 310 L 88 286 Z" fill="#475569" stroke="#0f172a" strokeWidth="1.5" />
                    {/* Articulated foot lames */}
                    <line x1="66" y1="295" x2="88" y2="295" stroke="#fbbf24" strokeWidth="1.5" />
                    <line x1="64" y1="302" x2="89" y2="302" stroke="#fbbf24" strokeWidth="1.5" />

                    {/* Right steel boot */}
                    <path d="M 130 286 L 138 310 L 110 310 L 112 286 Z" fill="#475569" stroke="#0f172a" strokeWidth="1.5" />
                    <line x1="134" y1="295" x2="112" y2="295" stroke="#fbbf24" strokeWidth="1.5" />
                    <line x1="136" y1="302" x2="111" y2="302" stroke="#fbbf24" strokeWidth="1.5" />
                </g>
            )}
        </g>
    );
}
