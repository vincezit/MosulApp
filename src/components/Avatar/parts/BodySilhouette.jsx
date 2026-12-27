/**
 * BodySilhouette.jsx
 * Anatomically proportioned athletic base body (masculine & feminine)
 * with muscular definition tiers (Novice, Toned, Chiseled, Colossus).
 * ViewBox: 0 0 200 320 (Center X = 100)
 */

import React from 'react';
import { SKIN_TONES } from '../../../utils/avatar/avatarConstants.js';

export function BodySilhouette({ gender = 'masculine', skinTone = 'tanned', muscleTier = 'toned' }) {
    const tone = SKIN_TONES.find(s => s.id === skinTone) || SKIN_TONES[2];
    const fill = tone.hex;
    const shadow = tone.shadow;
    const isFem = gender === 'feminine';

    return (
        <g id="body-base">
            {/* Filter / Shadow definitions */}
            <defs>
                <linearGradient id={`skinGrad_${skinTone}`} x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor={fill} />
                    <stop offset="100%" stopColor={shadow} />
                </linearGradient>
            </defs>

            {/* LEGS & HIPS */}
            {/* Left Leg */}
            <path
                d={isFem 
                    ? "M 82 175 C 72 195 68 225 72 265 L 75 295 L 88 295 L 89 265 C 91 230 92 195 91 175 Z"
                    : "M 80 170 C 68 190 64 220 68 265 L 72 295 L 86 295 L 88 265 C 90 225 92 190 92 170 Z"
                }
                fill={`url(#skinGrad_${skinTone})`}
                stroke={shadow}
                strokeWidth="1.5"
            />
            {/* Right Leg */}
            <path
                d={isFem
                    ? "M 118 175 C 128 195 132 225 128 265 L 125 295 L 112 295 L 111 265 C 109 230 108 195 109 175 Z"
                    : "M 120 170 C 132 190 136 220 132 265 L 128 295 L 114 295 L 112 265 C 110 225 108 190 108 170 Z"
                }
                fill={`url(#skinGrad_${skinTone})`}
                stroke={shadow}
                strokeWidth="1.5"
            />

            {/* TORSO & PELVIS */}
            <path
                d={isFem
                    // Feminine Athletic V-taper / Hourglass
                    ? "M 82 110 C 78 85 86 65 100 65 C 114 65 122 85 118 110 C 124 135 114 175 100 175 C 86 175 76 135 82 110 Z"
                    // Masculine Athletic V-Taper
                    : "M 70 80 C 65 110 74 140 82 170 L 118 170 C 126 140 135 110 130 80 C 124 64 114 62 100 62 C 86 62 76 64 70 80 Z"
                }
                fill={`url(#skinGrad_${skinTone})`}
                stroke={shadow}
                strokeWidth="1.5"
            />

            {/* SHOULDERS & TRAPS */}
            <path
                d="M 82 62 C 88 56 94 54 100 54 C 106 54 112 56 118 62 C 128 66 142 74 145 84 C 146 94 138 106 134 110 L 128 85 C 122 75 114 70 100 70 C 86 70 78 75 72 85 L 66 110 C 62 106 54 94 55 84 C 58 74 72 66 82 62 Z"
                fill={`url(#skinGrad_${skinTone})`}
                stroke={shadow}
                strokeWidth="1.5"
            />

            {/* ARMS (BICEPS, TRICEPS, FOREARMS) */}
            {/* Left Arm */}
            <path
                d="M 64 88 C 52 98 48 115 50 140 C 51 155 46 175 48 195 L 56 195 C 60 175 62 155 62 140 C 64 125 68 105 70 94 Z"
                fill={`url(#skinGrad_${skinTone})`}
                stroke={shadow}
                strokeWidth="1.5"
            />
            {/* Left Hand / Knuckles */}
            <circle cx="52" cy="202" r="6" fill={fill} stroke={shadow} strokeWidth="1.5" />

            {/* Right Arm */}
            <path
                d="M 136 88 C 148 98 152 115 150 140 C 149 155 154 175 152 195 L 144 195 C 140 175 138 155 138 140 C 136 125 132 105 130 94 Z"
                fill={`url(#skinGrad_${skinTone})`}
                stroke={shadow}
                strokeWidth="1.5"
            />
            {/* Right Hand / Knuckles */}
            <circle cx="148" cy="202" r="6" fill={fill} stroke={shadow} strokeWidth="1.5" />

            {/* NECK & HEAD */}
            {/* Neck */}
            <path d="M 91 58 L 91 42 L 109 42 L 109 58 Z" fill={fill} stroke={shadow} strokeWidth="1.5" />
            {/* Head Base */}
            <ellipse cx="100" cy="34" rx="14" ry="17" fill={fill} stroke={shadow} strokeWidth="1.5" />
            {/* Ears */}
            <circle cx="85" cy="34" r="3" fill={fill} stroke={shadow} strokeWidth="1" />
            <circle cx="115" cy="34" r="3" fill={fill} stroke={shadow} strokeWidth="1" />

            {/* MUSCULAR CONTOUR DEFINITIONS */}
            {muscleTier !== 'novice' && (
                <g id="muscle-lines" stroke={shadow} strokeWidth="1.2" strokeLinecap="round" opacity="0.65" fill="none">
                    {/* Clavicles */}
                    <path d="M 84 64 Q 92 68 98 68" />
                    <path d="M 116 64 Q 108 68 102 68" />

                    {/* Chest / Pec outlines */}
                    <path d="M 80 82 Q 90 92 98 90" />
                    <path d="M 120 82 Q 110 92 102 90" />
                    <line x1="100" y1="72" x2="100" y2="128" opacity="0.5" />

                    {/* Abs / Six-Pack */}
                    <path d="M 92 100 Q 100 102 108 100" />
                    <path d="M 93 115 Q 100 117 107 115" />
                    <path d="M 94 130 Q 100 132 106 130" />

                    {/* Obliques / V-Cut */}
                    <path d="M 86 142 L 95 160" />
                    <path d="M 114 142 L 105 160" />

                    {/* Quad Separations (Teardrop vastus medialis) */}
                    <path d="M 76 200 Q 72 230 78 245" />
                    <path d="M 86 210 Q 88 235 84 250" />
                    <path d="M 124 200 Q 128 230 122 245" />
                    <path d="M 114 210 Q 112 235 116 250" />
                </g>
            )}

            {/* Colossus Vascularity / Striations */}
            {muscleTier === 'colossus' && (
                <g id="colossus-veins" stroke="#b91c1c" strokeWidth="0.8" opacity="0.4" fill="none">
                    {/* Bicep veins */}
                    <path d="M 54 110 Q 58 125 56 140" />
                    <path d="M 146 110 Q 142 125 144 140" />
                    {/* Deltoid striations */}
                    <path d="M 68 76 L 62 86" />
                    <path d="M 132 76 L 138 86" />
                </g>
            )}
        </g>
    );
}
