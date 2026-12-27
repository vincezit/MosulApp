import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * RivalImpulseBeam
 * Renders a high-energy plasma impulse surge that shoots from the user's score (source)
 * to the "Gap to Pass / Lead Over #2" counter (target), triggering lead reduction.
 */
export function RivalImpulseBeam({
    sourceEl,
    targetEl,
    sourceCoords = null,
    targetCoords = null,
    onImpact,
    speedMultiplier = 1,
    colorTheme = 'amber' // 'amber' | 'cyan' | 'emerald'
}) {
    const [active, setActive] = useState(true);
    const [headPos, setHeadPos] = useState(null);
    const [trail, setTrail] = useState([]);
    const animFrameRef = useRef(null);
    const onImpactRef = useRef(onImpact);
    useEffect(() => {
        onImpactRef.current = onImpact;
    });

    useEffect(() => {
        // Measure start and end coordinates
        let sX = 0, sY = 0, eX = 0, eY = 0;

        if (sourceCoords) {
            sX = sourceCoords.x;
            sY = sourceCoords.y;
        } else if (sourceEl && typeof sourceEl.getBoundingClientRect === 'function') {
            const r = sourceEl.getBoundingClientRect();
            sX = r.left + r.width / 2;
            sY = r.top + r.height / 2;
        }

        if (targetCoords) {
            eX = targetCoords.x;
            eY = targetCoords.y;
        } else if (targetEl && typeof targetEl.getBoundingClientRect === 'function') {
            const r = targetEl.getBoundingClientRect();
            eX = r.left + r.width / 2;
            eY = r.top + r.height / 2;
        }

        if (!sX || !eX) {
            onImpactRef.current?.();
            setActive(false);
            return;
        }

        // Slight energetic upward flick arc
        const midX = (sX + eX) / 2;
        const midY = (sY + eY) / 2 - 18;

        const duration = 320 / speedMultiplier;
        const startTime = performance.now();
        const trailHistory = [];

        const step = (now) => {
            const elapsed = now - startTime;
            const t = Math.min(1, elapsed / duration);

            // easeInQuad for lightning-like acceleration
            const easeT = t * t;

            // Quadratic Bezier interpolation
            const currX = Math.pow(1 - easeT, 2) * sX + 2 * (1 - easeT) * easeT * midX + Math.pow(easeT, 2) * eX;
            const currY = Math.pow(1 - easeT, 2) * sY + 2 * (1 - easeT) * easeT * midY + Math.pow(easeT, 2) * eY;

            setHeadPos({ x: currX, y: currY });

            // Record trail
            trailHistory.push({ x: currX, y: currY, id: now + Math.random() });
            if (trailHistory.length > 8) trailHistory.shift();
            setTrail([...trailHistory]);

            if (t < 1) {
                animFrameRef.current = requestAnimationFrame(step);
            } else {
                // Land with impact
                onImpactRef.current?.();
                setActive(false);
            }
        };

        animFrameRef.current = requestAnimationFrame(step);

        return () => {
            if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
        };
    }, [sourceEl, targetEl, sourceCoords, targetCoords, speedMultiplier]);

    if (!active || !headPos || typeof document === 'undefined') return null;

    const coreColor = colorTheme === 'cyan' ? '#38bdf8' : colorTheme === 'emerald' ? '#10b981' : '#f59e0b';
    const glowColor = colorTheme === 'cyan' ? 'rgba(56,189,248,0.8)' : colorTheme === 'emerald' ? 'rgba(16,185,129,0.8)' : 'rgba(245,158,11,0.85)';

    return createPortal(
        <div className="fixed inset-0 pointer-events-none z-[99999] overflow-hidden">
            <svg className="w-full h-full pointer-events-none">
                {/* Motion trail circles */}
                {trail.map((p, idx) => {
                    const opacity = ((idx + 1) / trail.length) * 0.7;
                    const r = 3 + (idx / trail.length) * 5;
                    return (
                        <circle
                            key={p.id || idx}
                            cx={p.x}
                            cy={p.y}
                            r={r}
                            fill={coreColor}
                            opacity={opacity}
                            style={{ filter: `drop-shadow(0 0 8px ${glowColor})` }}
                        />
                    );
                })}
            </svg>

            {/* Glowing Plasma Head */}
            <div
                style={{
                    position: 'fixed',
                    left: `${headPos.x}px`,
                    top: `${headPos.y}px`,
                    transform: 'translate(-50%, -50%)',
                    boxShadow: `0 0 20px 6px ${glowColor}, 0 0 35px 12px ${coreColor}`
                }}
                className="w-5 h-5 rounded-full bg-white border-2 border-amber-300 pointer-events-none animate-pulse"
            >
                <div className="w-full h-full rounded-full bg-amber-400/80 animate-ping" />
            </div>
        </div>,
        document.body
    );
}
