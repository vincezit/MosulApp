/**
 * BeltsAndGear.jsx
 * Powerlifting belts (lever, gold championship) and accessories (chalk, sleeves, wraps).
 */

import React from 'react';

export function BeltsAndGear({ beltId = 'belt_none', accessoryId = 'acc_chalked_hands' }) {
    return (
        <g id="belts-and-gear">
            {/* ----------------- ACCESSORIES: KNEE SLEEVES ----------------- */}
            {accessoryId === 'acc_knee_sleeves' && (
                <g id="knee-sleeves">
                    {/* Left knee sleeve */}
                    <rect x="67" y="214" width="18" height="26" rx="2" fill="#0f172a" stroke="#334155" strokeWidth="1" />
                    <line x1="68" y1="227" x2="84" y2="227" stroke="#dc2626" strokeWidth="1.5" />

                    {/* Right knee sleeve */}
                    <rect x="115" y="214" width="18" height="26" rx="2" fill="#0f172a" stroke="#334155" strokeWidth="1" />
                    <line x1="116" y1="227" x2="132" y2="227" stroke="#dc2626" strokeWidth="1.5" />
                </g>
            )}

            {/* ----------------- BELTS (Worn over the waist Y: 140-155) ----------------- */}
            {/* 1. NEOPRENE SUPPORT BELT */}
            {beltId === 'belt_neoprene_support' && (
                <g id="neoprene-belt">
                    <rect x="78" y="142" width="44" height="15" rx="3" fill="#1e293b" stroke="#0f172a" strokeWidth="1" />
                    <line x1="88" y1="149" x2="112" y2="149" stroke="#38bdf8" strokeWidth="2.5" />
                    <rect x="100" y="145" width="4" height="9" fill="#94a3b8" />
                </g>
            )}

            {/* 2. 13MM HEAVY STEEL LEVER POWERLIFTING BELT */}
            {beltId === 'belt_heavy_leather_lever' && (
                <g id="lever-belt">
                    {/* Thick leather band */}
                    <rect x="76" y="140" width="48" height="18" rx="2" fill="#78350f" stroke="#271103" strokeWidth="1.5" />
                    {/* Red suede inner lining peeking */}
                    <line x1="77" y1="141" x2="123" y2="141" stroke="#dc2626" strokeWidth="1" />
                    <line x1="77" y1="157" x2="123" y2="157" stroke="#dc2626" strokeWidth="1" />
                    {/* Chrome steel lever mechanism */}
                    <rect x="94" y="143" width="12" height="12" rx="1.5" fill="#e2e8f0" stroke="#475569" strokeWidth="1.2" />
                    <line x1="97" y1="149" x2="103" y2="149" stroke="#64748b" strokeWidth="2" />
                    {/* Prongs */}
                    <circle cx="91" cy="149" r="1.2" fill="#000000" />
                    <circle cx="88" cy="149" r="1.2" fill="#000000" />
                </g>
            )}

            {/* 3. GOLD EAGLE CHAMPIONSHIP BELT */}
            {beltId === 'belt_gold_buckle_championship' && (
                <g id="championship-belt" className="filter drop-shadow-[0_0_6px_rgba(251,191,36,0.7)]">
                    {/* Extra wide black leather strap */}
                    <rect x="74" y="136" width="52" height="24" rx="2" fill="#09090b" stroke="#27272a" strokeWidth="1.5" />
                    {/* Massive ornate gold centerplate */}
                    <polygon points="90,135 110,135 116,148 110,161 90,161 84,148" fill="#fbbf24" stroke="#d97706" strokeWidth="1.2" />
                    <circle cx="100" cy="148" r="5" fill="#f59e0b" stroke="#78350f" strokeWidth="1" />
                    <polygon points="100,144 102,147 105,148 102,149 100,152 98,149 95,148 98,147" fill="#ffffff" />
                    {/* Side gold plates */}
                    <rect x="77" y="141" width="5" height="14" fill="#fbbf24" stroke="#d97706" strokeWidth="0.8" />
                    <rect x="118" y="141" width="5" height="14" fill="#fbbf24" stroke="#d97706" strokeWidth="0.8" />
                </g>
            )}

            {/* ----------------- WRIST ACCESSORIES ----------------- */}
            {/* Chalked hands & wrist wraps */}
            {accessoryId === 'acc_chalked_hands' && (
                <g id="chalk-wrist-wraps">
                    {/* Left wrist wrap */}
                    <rect x="47" y="190" width="10" height="7" rx="1" fill="#dc2626" stroke="#0f172a" strokeWidth="0.8" />
                    <line x1="47" y1="193" x2="57" y2="193" stroke="#ffffff" strokeWidth="1.5" />
                    {/* Chalk coating on left hand */}
                    <circle cx="52" cy="202" r="5" fill="#ffffff" opacity="0.65" filter="blur(0.5px)" />

                    {/* Right wrist wrap */}
                    <rect x="143" y="190" width="10" height="7" rx="1" fill="#dc2626" stroke="#0f172a" strokeWidth="0.8" />
                    <line x1="143" y1="193" x2="153" y2="193" stroke="#ffffff" strokeWidth="1.5" />
                    {/* Chalk coating on right hand */}
                    <circle cx="148" cy="202" r="5" fill="#ffffff" opacity="0.65" filter="blur(0.5px)" />
                </g>
            )}

            {/* Smart fitness watch */}
            {accessoryId === 'acc_smart_watch' && (
                <g id="smart-watch">
                    <rect x="48" y="188" width="8" height="8" rx="2" fill="#0284c7" stroke="#0f172a" strokeWidth="0.8" />
                    <rect x="50" y="190" width="4" height="4" fill="#38bdf8" />
                </g>
            )}

            {/* Stainless steel protein shaker held in right hand */}
            {accessoryId === 'acc_shaker_cup' && (
                <g id="protein-shaker">
                    <rect x="146" y="196" width="9" height="18" rx="2" fill="#94a3b8" stroke="#475569" strokeWidth="0.8" />
                    <rect x="145" y="194" width="11" height="4" rx="1" fill="#0284c7" />
                    <circle cx="150" cy="193" r="1.5" fill="#f8fafc" />
                </g>
            )}
        </g>
    );
}
