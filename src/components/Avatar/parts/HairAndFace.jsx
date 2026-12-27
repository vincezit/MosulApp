/**
 * HairAndFace.jsx
 * Facial features, eyes, eyebrows, beard styles, and hairstyles.
 */

import React from 'react';
import { HAIR_COLORS } from '../../../utils/avatar/avatarConstants.js';

export function HairAndFace({
    hairStyle = 'fade',
    hairColor = 'jet_black',
    facialHair = 'stubble',
    gender = 'masculine'
}) {
    const hair = HAIR_COLORS.find(h => h.id === hairColor) || HAIR_COLORS[0];
    const fill = hair.hex;
    const highlight = hair.highlight;

    return (
        <g id="hair-and-face">
            {/* EYES & BROWS */}
            <g id="eyes" stroke="#0f172a" strokeWidth="1.2">
                {/* Left Eye */}
                <ellipse cx="94" cy="34" rx="2.5" ry="1.8" fill="#ffffff" stroke="#1e293b" strokeWidth="0.8" />
                <circle cx="94.5" cy="34" r="1.2" fill="#0f172a" />
                {/* Left Eyebrow (Athletic angled brow) */}
                <path d="M 91 30 Q 95 28 98 31" fill="none" stroke={fill} strokeWidth="1.6" strokeLinecap="round" />

                {/* Right Eye */}
                <ellipse cx="106" cy="34" rx="2.5" ry="1.8" fill="#ffffff" stroke="#1e293b" strokeWidth="0.8" />
                <circle cx="105.5" cy="34" r="1.2" fill="#0f172a" />
                {/* Right Eyebrow */}
                <path d="M 109 30 Q 105 28 102 31" fill="none" stroke={fill} strokeWidth="1.6" strokeLinecap="round" />

                {/* Nose tip */}
                <path d="M 99 36 L 100 40 L 102 40" fill="none" stroke="#946b48" strokeWidth="1" strokeLinecap="round" />

                {/* Mouth (Determined lifter grit) */}
                <path d="M 96 44 Q 100 45 104 44" fill="none" stroke="#78350f" strokeWidth="1.2" strokeLinecap="round" />
            </g>

            {/* FACIAL HAIR */}
            {facialHair === 'stubble' && (
                <path
                    d="M 88 38 C 88 48 93 52 100 52 C 107 52 112 48 112 38 C 108 42 104 43 100 43 C 96 43 92 42 88 38 Z"
                    fill={fill}
                    opacity="0.25"
                />
            )}

            {facialHair === 'groomed_beard' && (
                <g id="groomed-beard">
                    <path
                        d="M 87 36 C 87 48 92 53 100 53 C 108 53 113 48 113 36 C 110 44 105 45 100 45 C 95 45 90 44 87 36 Z"
                        fill={fill}
                        stroke={highlight}
                        strokeWidth="0.8"
                    />
                    {/* Mustache */}
                    <path d="M 94 42 Q 100 41 106 42 Q 100 44 94 42 Z" fill={fill} />
                </g>
            )}

            {facialHair === 'spartan_beard' && (
                <g id="spartan-beard">
                    <path
                        d="M 86 34 C 85 50 91 60 100 62 C 109 60 115 50 114 34 C 111 44 106 46 100 46 C 94 46 89 44 86 34 Z"
                        fill={fill}
                        stroke={highlight}
                        strokeWidth="1"
                    />
                    {/* Chiseled beard tip */}
                    <polygon points="96,57 100,64 104,57" fill={fill} />
                    {/* Thick mustache */}
                    <path d="M 92 42 Q 100 39 108 42 Q 100 45 92 42 Z" fill={fill} />
                </g>
            )}

            {/* HAIRSTYLES */}
            {hairStyle === 'buzz' && (
                <path
                    d="M 86 32 C 86 20 92 18 100 18 C 108 18 114 20 114 32 C 111 26 107 24 100 24 C 93 24 89 26 86 32 Z"
                    fill={fill}
                    opacity="0.85"
                />
            )}

            {hairStyle === 'fade' && (
                <g id="hair-fade">
                    {/* High fade sides */}
                    <path d="M 85 34 C 85 24 88 20 90 20 L 91 32 Z" fill={fill} opacity="0.4" />
                    <path d="M 115 34 C 115 24 112 20 110 20 L 109 32 Z" fill={fill} opacity="0.4" />
                    {/* Textured Top */}
                    <path
                        d="M 87 22 C 87 15 93 14 100 14 C 107 14 113 15 113 22 C 109 19 104 18 100 18 C 96 18 91 19 87 22 Z"
                        fill={fill}
                    />
                    <path d="M 94 15 Q 100 13 106 15" stroke={highlight} strokeWidth="1.2" fill="none" />
                </g>
            )}

            {hairStyle === 'spiky' && (
                <g id="hair-spiky">
                    <path
                        d="M 85 26 L 88 17 L 93 21 L 97 13 L 100 19 L 104 13 L 107 21 L 112 17 L 115 26 C 111 20 106 20 100 20 C 94 20 89 20 85 26 Z"
                        fill={fill}
                        stroke={highlight}
                        strokeWidth="0.8"
                    />
                </g>
            )}

            {hairStyle === 'messy_top' && (
                <g id="hair-messy">
                    <path
                        d="M 85 26 C 83 17 89 12 100 12 C 111 12 117 17 115 26 C 110 18 104 18 100 20 C 96 18 90 18 85 26 Z"
                        fill={fill}
                    />
                    {/* Strands */}
                    <path d="M 92 18 Q 96 14 102 17" stroke={highlight} strokeWidth="1.5" strokeLinecap="round" fill="none" />
                    <path d="M 98 16 Q 103 13 108 18" stroke={highlight} strokeWidth="1.5" strokeLinecap="round" fill="none" />
                </g>
            )}

            {hairStyle === 'man_bun' && (
                <g id="hair-man-bun">
                    {/* Slicked base */}
                    <path
                        d="M 86 32 C 86 20 92 17 100 17 C 108 17 114 20 114 32 C 110 22 105 20 100 20 C 95 20 90 22 86 32 Z"
                        fill={fill}
                    />
                    {/* Topknot bun */}
                    <circle cx="100" cy="12" r="5.5" fill={fill} stroke={highlight} strokeWidth="1" />
                    {/* Bun tie */}
                    <ellipse cx="100" cy="16" rx="3.5" ry="1.5" fill="#e2e8f0" />
                </g>
            )}

            {hairStyle === 'long_flow' && (
                <g id="hair-long-flow">
                    <path
                        d="M 85 24 C 85 14 92 14 100 14 C 108 14 115 14 115 24 C 118 36 122 55 120 70 L 115 65 C 116 52 113 36 110 26 C 106 20 94 20 90 26 C 87 36 84 52 85 65 L 80 70 C 78 55 82 36 85 24 Z"
                        fill={fill}
                        stroke={highlight}
                        strokeWidth="0.8"
                    />
                </g>
            )}
        </g>
    );
}
