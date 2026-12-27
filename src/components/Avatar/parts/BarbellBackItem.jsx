/**
 * BarbellBackItem.jsx
 * Dynamic Olympic barbell resting behind the lifter's traps.
 * Physically stacks plates on each side based on e1RM:
 * - 0 plates: Empty 20kg bar
 * - 1 plate: 60kg / 135lb
 * - 2 plates: 100kg / 225lb
 * - 3 plates: 140kg / 315lb
 * - 4 plates: 180kg / 405lb
 * - 5 plates: 220kg / 495lb
 * - 6 plates: 260kg+ / 585lb (bar flex + power glow)
 */

import React from 'react';
import { getPlateCountForWeight } from '../../../utils/avatar/avatarConstants.js';

export function BarbellBackItem({ e1rm = 100, plateColor = '#1e293b' }) {
    const tier = getPlateCountForWeight(e1rm);
    const count = tier.platesPerSide;
    const isHeavyBend = count >= 5;

    // Bar Y coordinate across the shoulders/traps
    const barY = 66;

    // Palette for plates: default dark iron or competition Olympic style
    const plateWidth = 6;
    const plateHeight = 36;

    return (
        <g id="back-barbell" className="transition-all duration-500">
            <defs>
                <linearGradient id="barSteel" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#94a3b8" />
                    <stop offset="50%" stopColor="#e2e8f0" />
                    <stop offset="100%" stopColor="#64748b" />
                </linearGradient>
                <linearGradient id="ironPlate" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#334155" />
                    <stop offset="50%" stopColor="#1e293b" />
                    <stop offset="100%" stopColor="#0f172a" />
                </linearGradient>
                <linearGradient id="olympicRed" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#dc2626" />
                    <stop offset="50%" stopColor="#b91c1c" />
                    <stop offset="100%" stopColor="#7f1d1d" />
                </linearGradient>
            </defs>

            {/* BAR SHAFT (Olympic Bar with subtle flex if 5+ plates) */}
            {isHeavyBend ? (
                // Curved path representing bar bend under massive load!
                <path
                    d={`M 15 ${barY + 6} Q 100 ${barY - 3} 185 ${barY + 6}`}
                    stroke="url(#barSteel)"
                    strokeWidth="5"
                    strokeLinecap="round"
                    fill="none"
                />
            ) : (
                // Straight Olympic Bar
                <line
                    x1="18"
                    y1={barY}
                    x2="182"
                    y2={barY}
                    stroke="url(#barSteel)"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                />
            )}

            {/* Knurling center marks */}
            <line x1="85" y1={barY} x2="115" y2={barY} stroke="#475569" strokeWidth="4.5" strokeDasharray="2,2" opacity="0.6" />

            {/* BARBELL SLEEVE COLLARS (Left & Right inner stops) */}
            <rect x="42" y={barY - 7} width="3" height="14" rx="1" fill="#cbd5e1" stroke="#475569" strokeWidth="0.5" />
            <rect x="155" y={barY - 7} width="3" height="14" rx="1" fill="#cbd5e1" stroke="#475569" strokeWidth="0.5" />

            {/* STACKED PLATES (Rendered outward from inner sleeve collar) */}
            {/* LEFT SIDE PLATES */}
            {Array.from({ length: count }).map((_, i) => {
                const posX = 42 - (i + 1) * (plateWidth + 1.5);
                const posY = isHeavyBend ? barY + 3 - (plateHeight / 2) : barY - (plateHeight / 2);
                const isTopPlate = i === 0;

                return (
                    <g key={`plate-left-${i}`} className="animate-fade-in">
                        <rect
                            x={posX}
                            y={posY}
                            width={plateWidth}
                            height={plateHeight}
                            rx="1.5"
                            fill={count >= 4 && isTopPlate ? "url(#olympicRed)" : "url(#ironPlate)"}
                            stroke="#0f172a"
                            strokeWidth="0.8"
                        />
                        {/* Plate inner rim detail */}
                        <line x1={posX + 1.5} y1={posY + 4} x2={posX + 1.5} y2={posY + plateHeight - 4} stroke="#475569" strokeWidth="0.7" opacity="0.6" />
                    </g>
                );
            })}

            {/* RIGHT SIDE PLATES */}
            {Array.from({ length: count }).map((_, i) => {
                const posX = 158 + i * (plateWidth + 1.5);
                const posY = isHeavyBend ? barY + 3 - (plateHeight / 2) : barY - (plateHeight / 2);
                const isTopPlate = i === 0;

                return (
                    <g key={`plate-right-${i}`} className="animate-fade-in">
                        <rect
                            x={posX}
                            y={posY}
                            width={plateWidth}
                            height={plateHeight}
                            rx="1.5"
                            fill={count >= 4 && isTopPlate ? "url(#olympicRed)" : "url(#ironPlate)"}
                            stroke="#0f172a"
                            strokeWidth="0.8"
                        />
                        {/* Plate inner rim detail */}
                        <line x1={posX + plateWidth - 1.5} y1={posY + 4} x2={posX + plateWidth - 1.5} y2={posY + plateHeight - 4} stroke="#475569" strokeWidth="0.7" opacity="0.6" />
                    </g>
                );
            })}

            {/* LOCKJAW COLLARS (Hold plates on outer end) */}
            {count > 0 && (
                <>
                    <rect
                        x={42 - count * (plateWidth + 1.5) - 3}
                        y={isHeavyBend ? barY + 3 - 6 : barY - 6}
                        width="3"
                        height="12"
                        rx="1"
                        fill="#ef4444"
                        stroke="#991b1b"
                        strokeWidth="0.5"
                    />
                    <rect
                        x={158 + count * (plateWidth + 1.5)}
                        y={isHeavyBend ? barY + 3 - 6 : barY - 6}
                        width="3"
                        height="12"
                        rx="1"
                        fill="#ef4444"
                        stroke="#991b1b"
                        strokeWidth="0.5"
                    />
                </>
            )}

            {/* 6+ PLATES MYTHIC GLOW EFFECT */}
            {count >= 6 && (
                <g id="mythic-bar-glow" className="animate-pulse">
                    <circle cx="28" cy={barY} r="18" fill="#fbbf24" opacity="0.25" filter="blur(4px)" />
                    <circle cx="172" cy={barY} r="18" fill="#fbbf24" opacity="0.25" filter="blur(4px)" />
                </g>
            )}
        </g>
    );
}
