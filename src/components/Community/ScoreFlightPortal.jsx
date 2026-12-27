import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

/**
 * ScoreFlightPortal
 * Renders a hardware-accelerated flying score badge via createPortal at document.body.
 * 1. Pinned at startRect (matching the exact button geometry & text) during card collapse.
 * 2. Glides strictly along the exact Quadratic Bezier curve matching the trajectory guide.
 * 3. Gradually and continuously morphs its shape from the wide button (e.g. 360px x 48px)
 *    into the compact projectile pill (108px x 36px) along the flight path.
 * 4. Lands with its center EXACTLY on the center of the target destination.
 * 5. Merges into the score target with impact shockwave and count-up.
 */
export function ScoreFlightPortal({
    flightData,
    animationData = flightData,
    onFlightComplete,
    onImpact = onFlightComplete,
    customDuration = null,
    customPinnedDelay = null,
    customArcOffset = null,
    speedMultiplier = 1
}) {
    const flightElRef = useRef(null);
    const earnedTextRef = useRef(null);
    const animFrameRef = useRef(null);

    // Keep callback refs fresh without cancelling the in-flight effect
    const onFlightCompleteRef = useRef(onFlightComplete);
    const onImpactRef = useRef(onImpact);
    useEffect(() => {
        onFlightCompleteRef.current = onFlightComplete;
        onImpactRef.current = onImpact;
    });

    const activeData = animationData || flightData;

    // Helper: Safely measure destination element
    const getTargetInfo = () => {
        // Priority 1: Explicit target element in activeData
        if (activeData?.targetEl && typeof activeData.targetEl.getBoundingClientRect === 'function') {
            const r = activeData.targetEl.getBoundingClientRect();
            return {
                targetEl: activeData.targetEl,
                x: r.left + r.width / 2,
                y: r.top + r.height / 2,
                top: r.top
            };
        }
        // Priority 2: Explicit target coordinates in activeData
        if (activeData?.targetCoords && typeof activeData.targetCoords.x === 'number') {
            return {
                targetEl: activeData.targetEl || null,
                x: Number(activeData.targetCoords.x),
                y: Number(activeData.targetCoords.y),
                top: Number(activeData.targetCoords.y)
            };
        }

        // Priority 3: DOM ID lookup (supporting skeleton or production rival card)
        const targetEl = document.getElementById('skeleton-rival-my-score')
            || document.getElementById('rival-my-score')
            || document.getElementById('skeleton-rival-score-target')
            || document.getElementById('rival-score-target')
            || document.getElementById('nav-tab-social')
            || document.querySelector('nav button:last-child');

        if (targetEl && typeof targetEl.getBoundingClientRect === 'function') {
            const r = targetEl.getBoundingClientRect();
            return {
                targetEl,
                x: r.left + r.width / 2,
                y: r.top + r.height / 2,
                top: r.top
            };
        }
        return {
            targetEl: null,
            x: typeof window !== 'undefined' ? window.innerWidth / 2 : 180,
            y: 90,
            top: 90
        };
    };

    useEffect(() => {
        if (!activeData) return;

        const { startRect, score, onComplete } = activeData;
        if (!startRect) return;

        const initialTarget = getTargetInfo();

        // Auto-scroll target into view so the full RivalCard is cleanly centered in the mobile viewport
        let didTriggerSmoothScroll = false;
        const rivalCardEl = document.getElementById('rival-card-container');
        if (rivalCardEl) {
            const cardRect = rivalCardEl.getBoundingClientRect();
            // If the card is partly clipped above or below, center it smoothly
            if (cardRect.top < 60 || cardRect.bottom > (window.innerHeight || 800)) {
                didTriggerSmoothScroll = true;
                try {
                    rivalCardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                } catch (e) {}
            }
        } else if (initialTarget.targetEl && initialTarget.top < 60) {
            didTriggerSmoothScroll = true;
            try {
                initialTarget.targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
            } catch (e) {}
        }

        // Exact starting button geometry
        const sLeft = Number(startRect.left ?? startRect.x ?? 0);
        const sTop = Number(startRect.top ?? startRect.y ?? 0);
        const sWidth = Math.max(80, Number(startRect.width ?? 340));
        const sHeight = Math.max(32, Number(startRect.height ?? 48));

        // Exact start center coordinates
        const startCenterX = activeData.startCoords?.x 
            ?? (sLeft + sWidth / 2);
        const startCenterY = activeData.startCoords?.y 
            ?? (sTop + sHeight / 2);

        // Exact end center coordinates
        const endCenterX = activeData.targetCoords?.x 
            ?? initialTarget.x;
        const endCenterY = activeData.targetCoords?.y 
            ?? initialTarget.y;

        // Target compact pill geometry
        const targetWidth = 108;
        const targetHeight = 36;
        const startRadius = 14;
        const targetRadius = targetHeight / 2; // 18px (full pill)

        const speed = Math.max(0.1, Number(speedMultiplier) || 1);
        const basePinnedDelay = customPinnedDelay !== null ? Number(customPinnedDelay) : 130;
        const baseFlightDuration = customDuration !== null ? Number(customDuration) : 650;
        const baseArcOffset = customArcOffset !== null ? Number(customArcOffset) : -45;

        const pinnedDelay = basePinnedDelay / speed;
        const flightDuration = baseFlightDuration / speed;

        let startTime = null;
        let lastMeasuredX = endCenterX;
        let lastMeasuredY = endCenterY;
        let frameIdx = 0;

        const step = (timestamp) => {
            const now = typeof timestamp === 'number' ? timestamp : performance.now();
            if (startTime === null) {
                startTime = now;
            }

            const elapsed = Math.max(0, now - startTime);

            // Phase 1: Pinned in place at start coordinates matching button shape while card collapses
            if (elapsed < pinnedDelay) {
                if (flightElRef.current) {
                    flightElRef.current.style.transform = `translate3d(${startCenterX}px, ${startCenterY}px, 0) translate(-50%, -50%)`;
                    flightElRef.current.style.width = `${sWidth}px`;
                    flightElRef.current.style.height = `${sHeight}px`;
                    flightElRef.current.style.borderRadius = `${startRadius}px`;
                    flightElRef.current.style.opacity = '1';
                }
                if (earnedTextRef.current) {
                    earnedTextRef.current.style.opacity = '1';
                    earnedTextRef.current.style.maxWidth = '70px';
                    earnedTextRef.current.style.marginLeft = '4px';
                }
                animFrameRef.current = requestAnimationFrame(step);
                return;
            }

            // Phase 2: Trajectory flight with gradual shape morph
            const flightElapsed = elapsed - pinnedDelay;
            const rawProgress = Math.min(1, flightElapsed / flightDuration);

            // Smooth cubic ease-in-out curve matching the Animation Lab
            const p = rawProgress < 0.5
                ? 4 * rawProgress * rawProgress * rawProgress
                : 1 - Math.pow(-2 * rawProgress + 2, 3) / 2;

            // Only re-measure cached target element if smooth-scroll was triggered (and throttle to every 3rd frame)
            let targetX = lastMeasuredX;
            let targetY = lastMeasuredY;
            if (!activeData.targetCoords && didTriggerSmoothScroll && initialTarget.targetEl && (frameIdx++ % 3 === 0)) {
                const r = initialTarget.targetEl.getBoundingClientRect();
                lastMeasuredX = r.left + r.width / 2;
                lastMeasuredY = r.top + r.height / 2;
                targetX = lastMeasuredX;
                targetY = lastMeasuredY;
            }

            // --- EXACT QUADRATIC BEZIER CURVE (Matching SVG `M sX sY Q midX midY eX eY`) ---
            const midX = (startCenterX + targetX) / 2;
            const midY = (startCenterY + targetY) / 2 + baseArcOffset;

            const u = 1 - p;
            const curX = u * u * startCenterX + 2 * u * p * midX + p * p * targetX;
            const curY = u * u * startCenterY + 2 * u * p * midY + p * p * targetY;

            // Subtle tangent-aligned banking angle along flight trajectory (drops to 0 on landing)
            const dx = 2 * (1 - p) * (midX - startCenterX) + 2 * p * (targetX - midX);
            const bankAngle = Math.max(-10, Math.min(10, (dx / 45) * Math.sin(p * Math.PI)));

            // --- GRADUAL CONTINUOUS SHAPE MORPH ALONG TRAJECTORY ---
            // Width: smoothly shrinks from full button width to compact pill width
            const curW = sWidth + (targetWidth - sWidth) * p;
            // Height: smoothly morphs from button height to compact pill height
            const curH = sHeight + (targetHeight - sHeight) * p;
            // Border Radius: smoothly rounds out from button radius (14px) to full pill radius (18px)
            const curRad = startRadius + (targetRadius - startRadius) * p;

            // Fade and collapse "EARNED!" text between p=0.05 and p=0.40
            const earnedProgress = Math.max(0, Math.min(1, (0.40 - p) / 0.35));
            if (earnedTextRef.current) {
                earnedTextRef.current.style.opacity = `${earnedProgress}`;
                earnedTextRef.current.style.maxWidth = `${Math.round(earnedProgress * 70)}px`;
                earnedTextRef.current.style.marginLeft = earnedProgress > 0 ? '4px' : '0px';
            }

            // Glow intensity dynamic pulse
            const glowIntensity = 20 + 25 * Math.sin(p * Math.PI);

            if (flightElRef.current) {
                flightElRef.current.style.transform = `translate3d(${curX}px, ${curY}px, 0) translate(-50%, -50%) rotate(${bankAngle}deg)`;
                flightElRef.current.style.width = `${curW}px`;
                flightElRef.current.style.height = `${curH}px`;
                flightElRef.current.style.borderRadius = `${curRad}px`;
                flightElRef.current.style.boxShadow = `0 0 ${glowIntensity}px rgba(16,185,129,0.85), 0 0 ${glowIntensity / 2}px rgba(59,130,246,0.6)`;
                flightElRef.current.style.opacity = '1'; // Stays 100% visible until exact impact
            }

            if (rawProgress < 1) {
                animFrameRef.current = requestAnimationFrame(step);
            } else {
                // Ensure center is locked precisely onto the destination target on the impact frame
                if (flightElRef.current) {
                    flightElRef.current.style.transform = `translate3d(${targetX}px, ${targetY}px, 0) translate(-50%, -50%) scale(1.02)`;
                }

                // Phase 3: Target Impact!
                try {
                    if (navigator.vibrate) {
                        navigator.vibrate([15, 30, 20]);
                    }
                } catch (e) {}

                if (onFlightCompleteRef.current) {
                    onFlightCompleteRef.current(score);
                }
                if (onImpactRef.current && onImpactRef.current !== onFlightCompleteRef.current) {
                    onImpactRef.current({ score, targetEl: activeData.targetEl || null });
                }
                if (onComplete) {
                    onComplete(score);
                }
            }
        };

        animFrameRef.current = requestAnimationFrame(step);

        return () => {
            if (animFrameRef.current) {
                cancelAnimationFrame(animFrameRef.current);
            }
        };
    }, [activeData, customDuration, customPinnedDelay, customArcOffset, speedMultiplier]);

    if (!activeData || typeof document === 'undefined') return null;

    const { score, startRect } = activeData;
    const sLeft = Number(startRect?.left ?? startRect?.x ?? 0);
    const sTop = Number(startRect?.top ?? startRect?.y ?? 0);
    const sWidth = Math.max(80, Number(startRect?.width ?? 340));
    const sHeight = Math.max(32, Number(startRect?.height ?? 48));
    const initialCenterX = activeData.startCoords?.x ?? (sLeft + sWidth / 2);
    const initialCenterY = activeData.startCoords?.y ?? (sTop + sHeight / 2);

    return createPortal(
        <div
            className="fixed inset-0 pointer-events-none select-none overflow-visible"
            style={{ zIndex: 2147483647 }}
        >
            <div
                ref={flightElRef}
                style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    width: `${sWidth}px`,
                    height: `${sHeight}px`,
                    borderRadius: '14px',
                    transform: `translate3d(${initialCenterX}px, ${initialCenterY}px, 0) translate(-50%, -50%)`,
                    opacity: 1,
                    pointerEvents: 'none',
                    willChange: 'transform, width, height, border-radius, opacity, box-shadow',
                    zIndex: 2147483647,
                    boxShadow: '0 0 25px rgba(16,185,129,0.75), 0 0 10px rgba(59,130,246,0.5)'
                }}
                className="select-none transition-none overflow-hidden bg-gradient-to-r from-emerald-500 via-teal-500 to-blue-600 text-white font-black border border-emerald-300/80 flex items-center justify-center px-3"
            >
                <span className="text-amber-300 text-sm sm:text-base drop-shadow-md shrink-0 mr-1">⚡</span>
                <span className="tabular-nums drop-shadow-sm font-black text-sm tracking-tight shrink-0">+{score}</span>
                <span className="text-[10px] sm:text-[11px] uppercase font-extrabold tracking-wider text-emerald-100 drop-shadow-sm shrink-0 ml-1">PTS</span>
                <span
                    ref={earnedTextRef}
                    style={{
                        maxWidth: '70px',
                        opacity: 1,
                        marginLeft: '4px',
                        transition: 'none'
                    }}
                    className="text-[10px] sm:text-[11px] uppercase font-extrabold tracking-wider text-emerald-200 drop-shadow-sm shrink-0 overflow-hidden whitespace-nowrap"
                >
                    EARNED!
                </span>
            </div>
        </div>,
        document.body
    );
}

export default ScoreFlightPortal;
