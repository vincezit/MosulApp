/**
 * AuraEffects.jsx
 * Visual background & foreground visual effects (chalk cloud, shockwave, electric aura).
 */

import React from 'react';

export function AuraEffects({ auraId = 'aura_none', layer = 'back' }) {
    if (auraId === 'aura_none') return null;

    if (layer === 'back') {
        return (
            <g id="aura-back">
                {/* 1. GOLDEN SHOCKWAVE PULSE */}
                {auraId === 'aura_golden_shockwave' && (
                    <g id="golden-shockwave-back">
                        {/* Floor oval shockwaves */}
                        <ellipse cx="100" cy="305" rx="55" ry="12" fill="none" stroke="#fbbf24" strokeWidth="2.5" opacity="0.6" className="animate-ping" style={{ animationDuration: '2.5s' }} />
                        <ellipse cx="100" cy="305" rx="42" ry="9" fill="#f59e0b" opacity="0.15" />
                        {/* Golden backdrop radiance */}
                        <circle cx="100" cy="140" r="85" fill="#fef08a" opacity="0.08" filter="blur(20px)" />
                    </g>
                )}

                {/* 2. ELECTRIC LIGHTNING SURGE */}
                {auraId === 'aura_electric_surge' && (
                    <g id="electric-surge-back">
                        {/* Electric blue ambient glow */}
                        <circle cx="100" cy="140" r="90" fill="#38bdf8" opacity="0.12" filter="blur(25px)" />
                        {/* Dynamic lightning arcs */}
                        <path d="M 40 80 L 48 95 L 42 110 L 52 130" stroke="#38bdf8" strokeWidth="1.8" fill="none" className="animate-pulse" />
                        <path d="M 160 80 L 152 95 L 158 110 L 148 130" stroke="#38bdf8" strokeWidth="1.8" fill="none" className="animate-pulse" />
                        <path d="M 60 220 L 52 240 L 58 255" stroke="#38bdf8" strokeWidth="1.8" fill="none" className="animate-pulse" />
                        <path d="M 140 220 L 148 240 L 142 255" stroke="#38bdf8" strokeWidth="1.8" fill="none" className="animate-pulse" />
                    </g>
                )}
            </g>
        );
    }

    if (layer === 'front') {
        return (
            <g id="aura-front">
                {/* FLOATING CHALK DUST PARTICLES */}
                {auraId === 'aura_chalk_dust' && (
                    <g id="chalk-particles" opacity="0.75">
                        <circle cx="58" cy="185" r="1.5" fill="#ffffff" filter="blur(0.4px)" />
                        <circle cx="48" cy="170" r="2.2" fill="#ffffff" filter="blur(0.5px)" />
                        <circle cx="62" cy="155" r="1.2" fill="#ffffff" />
                        <circle cx="142" cy="180" r="1.8" fill="#ffffff" filter="blur(0.4px)" />
                        <circle cx="154" cy="165" r="2.5" fill="#ffffff" filter="blur(0.6px)" />
                        <circle cx="138" cy="148" r="1.2" fill="#ffffff" />
                        {/* Ambient chalk puff near hands */}
                        <ellipse cx="52" cy="200" rx="9" ry="6" fill="#ffffff" opacity="0.25" filter="blur(3px)" />
                        <ellipse cx="148" cy="200" rx="9" ry="6" fill="#ffffff" opacity="0.25" filter="blur(3px)" />
                    </g>
                )}
            </g>
        );
    }

    return null;
}
