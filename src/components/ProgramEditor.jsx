import React, { useState, useEffect, useMemo } from 'react';
import { Icons } from './Icons';
import { AddExerciseModal } from './AddExerciseModal';
import { AppModal } from './ui/AppModal';
import { ProgramBrowser } from './ProgramBrowser';

// Drag & Drop imports from @dnd-kit
import {
    DndContext,
    closestCenter,
    MouseSensor,
    TouchSensor,
    useSensor,
    useSensors
} from '@dnd-kit/core';
import {
    SortableContext,
    verticalListSortingStrategy,
    useSortable,
    arrayMove
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

// Smart Sensor for Days: Ignores touches inside the expanded day body, inputs, and buttons
class SmartDayTouchSensor extends TouchSensor {
    static activators = [
        {
            eventName: 'onTouchStart',
            handler: ({ nativeEvent: event }, { onActivation }) => {
                const target = event.target;
                if (target && target.closest && (
                    target.closest('[data-day-body]') || 
                    target.closest('input, textarea, button, select, [data-no-dnd]')
                )) {
                    return false;
                }
                return TouchSensor.activators[0].handler({ nativeEvent: event }, { onActivation });
            }
        }
    ];
}

class SmartDayMouseSensor extends MouseSensor {
    static activators = [
        {
            eventName: 'onMouseDown',
            handler: ({ nativeEvent: event }, { onActivation }) => {
                const target = event.target;
                if (target && target.closest && (
                    target.closest('[data-day-body]') || 
                    target.closest('input, textarea, button, select, [data-no-dnd]')
                )) {
                    return false;
                }
                return MouseSensor.activators[0].handler({ nativeEvent: event }, { onActivation });
            }
        }
    ];
}

// Smart Sensor for Exercises: Ignores inputs, buttons, and textareas
class SmartExerciseTouchSensor extends TouchSensor {
    static activators = [
        {
            eventName: 'onTouchStart',
            handler: ({ nativeEvent: event }, { onActivation }) => {
                const target = event.target;
                if (target && target.closest && target.closest('input, textarea, button, select, [data-no-dnd]')) {
                    return false;
                }
                return TouchSensor.activators[0].handler({ nativeEvent: event }, { onActivation });
            }
        }
    ];
}

class SmartExerciseMouseSensor extends MouseSensor {
    static activators = [
        {
            eventName: 'onMouseDown',
            handler: ({ nativeEvent: event }, { onActivation }) => {
                const target = event.target;
                if (target && target.closest && target.closest('input, textarea, button, select, [data-no-dnd]')) {
                    return false;
                }
                return MouseSensor.activators[0].handler({ nativeEvent: event }, { onActivation });
            }
        }
    ];
}

// Grip Handle SVG Icon
function GripVertical(props) {
    return (
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" {...props}>
            <circle cx="9" cy="5" r="1.5" fill="currentColor" />
            <circle cx="9" cy="12" r="1.5" fill="currentColor" />
            <circle cx="9" cy="19" r="1.5" fill="currentColor" />
            <circle cx="15" cy="5" r="1.5" fill="currentColor" />
            <circle cx="15" cy="12" r="1.5" fill="currentColor" />
            <circle cx="15" cy="19" r="1.5" fill="currentColor" />
        </svg>
    );
}

// Helper to parse program exercises or draft lifts into UI-editable format
function parseLiftsToUI(sourceLifts, dayNum) {
    return (sourceLifts || [])
        .filter(lift => lift && lift.type !== "rest" && (typeof lift === "string" ? !lift.toLowerCase().includes("rest") : !String(lift.name || "").toLowerCase().includes("rest")))
        .map((lift, idx) => {
            const stableId = (typeof lift === "object" && lift.id)
                ? lift.id
                : `lift-${dayNum}-${idx}-${(typeof lift === "string" ? lift : lift.name || "ex").replace(/\s+/g, "-").toLowerCase()}-${Math.random().toString(36).substr(2, 4)}`;

            if (typeof lift === "object" && "reps" in lift && typeof lift.reps === "string") {
                return { ...lift, id: stableId };
            }

            let repStr = "";
            let rpeStr = "";
            let weightStr = "";

            if (lift.setScheme && Array.isArray(lift.setScheme) && lift.setScheme.length > 0) {
                repStr = lift.setScheme.map(s => s.reps).join(",");
                rpeStr = lift.setScheme.map(s => s.rpe).join(",");
                weightStr = lift.setScheme.map(s => s.weight).filter(w => w !== undefined).join(",");
            } else {
                const setsCount = Number(lift.sets) || 3;
                repStr = Array(setsCount).fill(lift.defaultReps || 10).join(",");
                rpeStr = Array(setsCount).fill(lift.targetRpe || 8).join(",");
                if (lift.weight !== undefined) weightStr = String(lift.weight);
                if (lift.targetLoad !== undefined) weightStr = String(lift.targetLoad);
            }

            return {
                id: stableId,
                name: lift.name || lift,
                type: lift.type || "strength",
                group: lift.group || "systemic",
                reps: repStr,
                rpe: rpeStr,
                weight: weightStr,
                superSetId: lift.superSetId || null,
                cns: lift.cns,
                axial: lift.axial,
                muscles: lift.muscles,
                increment: lift.increment
            };
        });
}

// Helper to format UI-editable lifts back to persistent program storage format
function formatLiftsForSaving(lifts) {
    return (lifts || [])
        .filter(l => l && l.type !== "rest" && !String(l.name || "").toLowerCase().includes("rest"))
        .map(l => {
            const reps = (l.reps || "8").toString().split(",").map(s => parseInt(s.trim()) || 8);
            const rpes = (l.rpe || "8").toString().split(",").map(s => parseFloat(s.trim()) || 8);
            const weights = (l.weight || "").toString().split(",").filter(s => s.trim() !== "").map(s => parseFloat(s.trim()));

            const setScheme = reps.map((r, i) => ({
                reps: r,
                rpe: rpes[i] !== undefined ? rpes[i] : rpes[rpes.length - 1],
                weight: weights[i] !== undefined ? weights[i] : (weights.length > 0 ? weights[0] : undefined),
                type: i === 0 && r === 1 ? "primer" : "work"
            }));

            return {
                id: l.id,
                name: l.name,
                type: l.type || "strength",
                group: l.group || "systemic",
                setScheme: setScheme,
                sets: reps.length,
                defaultReps: reps[0],
                targetRpe: rpes[0],
                targetLoad: weights.length > 0 ? weights[0] : undefined,
                cns: l.cns,
                axial: l.axial,
                muscles: l.muscles,
                increment: l.increment,
                superSetId: l.superSetId
            };
        });
}

export function ProgramEditor({
    program = {},
    currentDay = 1,
    setProgram = () => { },
    draft = {},
    setDraft = () => { },
    onMoveDay = () => { },
    onRenameDay = () => { },
    onAddExerciseToLibrary = () => { },
    exerciseLibrary = [],
    onSaveAsTemplate = null,
    onSelectProgram = null,
    onResetProgram = null,
    user1RM = {},
    programPhase = "Build",
    programFocus = "Volume"
}) {
    const [modalConfig, setModalConfig] = useState(null);
    const [showBrowser, setShowBrowser] = useState(false);
    const [showAddModal, setShowAddModal] = useState(false);
    const [selectedIndices, setSelectedIndices] = useState([]);

    // Base cycle days (numeric keys only, strictly excluding 's*' session overrides)
    const days = useMemo(() => {
        return Object.keys(program || {})
            .filter(k => !String(k).startsWith('s') && !isNaN(Number(k)))
            .map(Number)
            .sort((a, b) => a - b);
    }, [program]);

    // Active selected day
    const [selectedDay, setSelectedDay] = useState(() => {
        const baseDays = Object.keys(program || {}).filter(k => !String(k).startsWith('s') && !isNaN(Number(k))).map(Number).sort((a, b) => a - b);
        if (baseDays.length === 0) return 1;

        let cyclePos = currentDay;
        if (currentDay > baseDays[baseDays.length - 1] && baseDays.length > 0) {
            cyclePos = ((currentDay - 1) % baseDays.length) + 1;
        }

        return baseDays.includes(cyclePos) ? cyclePos : baseDays[0];
    });

    // Single expanded day in dropdown menu (or null if all closed)
    const [expandedDayId, setExpandedDayId] = useState(selectedDay || 1);

    const [editedLifts, setEditedLifts] = useState([]);
    const [editingDayName, setEditingDayName] = useState(false);
    const [tempDayName, setTempDayName] = useState("");

    // Dedicated sensors for Days vs Exercises with 200ms press-and-hold for mobile!
    const daySensors = useSensors(
        useSensor(SmartDayMouseSensor, {
            activationConstraint: { distance: 6 },
        }),
        useSensor(SmartDayTouchSensor, {
            activationConstraint: { delay: 200, tolerance: 10 },
        })
    );

    const exerciseSensors = useSensors(
        useSensor(SmartExerciseMouseSensor, {
            activationConstraint: { distance: 6 },
        }),
        useSensor(SmartExerciseTouchSensor, {
            activationConstraint: { delay: 150, tolerance: 12 },
        })
    );

    // Haptic feedback on drag start if supported by mobile device
    const handleDragStart = () => {
        if (typeof window !== 'undefined' && window.navigator && window.navigator.vibrate) {
            try { window.navigator.vibrate(40); } catch (e) {}
        }
    };

    // Reorder days upon drag end
    const handleDragEndDays = (event) => {
        const { active, over } = event;
        if (!over || active.id === over.id) return;

        const fromDay = Number(String(active.id).replace('day-', ''));
        const toDay = Number(String(over.id).replace('day-', ''));

        if (!isNaN(fromDay) && !isNaN(toDay) && fromDay !== toDay) {
            onMoveDay(fromDay, toDay);
            if (expandedDayId === fromDay) {
                setExpandedDayId(toDay);
                setSelectedDay(toDay);
            } else if (expandedDayId === toDay) {
                setExpandedDayId(fromDay);
                setSelectedDay(fromDay);
            }
        }
    };

    // Keep selectedDay within bounds
    useEffect(() => {
        if (days.length > 0 && !days.includes(selectedDay)) {
            setSelectedDay(days[0]);
            setExpandedDayId(days[0]);
        }
    }, [days, selectedDay]);

    // Hydrate editedLifts whenever selectedDay or program changes
    useEffect(() => {
        if (!program || !program[selectedDay]) {
            setEditedLifts([]);
            setTempDayName(`Day ${selectedDay}`);
            return;
        }

        const hasExistingDraft = draft && Object.prototype.hasOwnProperty.call(draft, selectedDay);
        const sourceLifts = hasExistingDraft
            ? draft[selectedDay]
            : (program[selectedDay].exercises || program[selectedDay].lifts || []);

        const simpleLifts = parseLiftsToUI(sourceLifts, selectedDay);

        setEditedLifts(simpleLifts);
        setTempDayName(program[selectedDay].name || `Day ${selectedDay}`);
        setSelectedIndices([]);
    }, [selectedDay, program]);

    // Helper to commit edits to both local state and draft state
    const applyLiftsChange = (newLifts) => {
        setEditedLifts(newLifts);
        setDraft(prev => ({
            ...prev,
            [selectedDay]: newLifts
        }));
    };

    // Revert unsaved edits for a day back to the saved program
    const discardDay = (dayId = selectedDay) => {
        setDraft(prev => {
            const next = { ...prev };
            delete next[dayId];
            return next;
        });

        if (Number(dayId) === Number(selectedDay) && program && program[dayId]) {
            const baseLifts = program[dayId].exercises || program[dayId].lifts || [];
            const simpleLifts = parseLiftsToUI(baseLifts, dayId);
            setEditedLifts(simpleLifts);
            setTempDayName(program[dayId].name || `Day ${dayId}`);
            setSelectedIndices([]);
        }
    };

    // Check if current day has unsaved edits
    const hasUnsavedChanges = useMemo(() => {
        return Boolean(draft && Object.prototype.hasOwnProperty.call(draft, selectedDay));
    }, [draft, selectedDay]);

    const totalUnsavedDaysCount = useMemo(() => {
        return Object.keys(draft || {}).length;
    }, [draft]);

    const toggleDayExpanded = (dayId) => {
        if (expandedDayId === dayId) {
            setExpandedDayId(null);
        } else {
            setSelectedDay(dayId);
            setExpandedDayId(dayId);
            setEditingDayName(false);
        }
    };

    const updateField = (idx, field, val) => {
        const newLifts = [...editedLifts];
        newLifts[idx] = { ...newLifts[idx], [field]: val };
        applyLiftsChange(newLifts);
    };

    const deleteLift = (idx) => {
        const newLifts = [...editedLifts];
        newLifts.splice(idx, 1);
        applyLiftsChange(newLifts);
        setSelectedIndices(prev => prev.filter(i => i !== idx).map(i => (i > idx ? i - 1 : i)));
    };

    const confirmDeleteLift = (idx) => {
        const liftName = editedLifts[idx]?.name || 'this exercise';
        setModalConfig({
            title: "REMOVE EXERCISE",
            description: `Remove "${liftName}" from ${tempDayName}?`,
            type: "danger",
            confirmText: "REMOVE",
            cancelText: "CANCEL",
            onConfirm: () => {
                setModalConfig(null);
                deleteLift(idx);
            }
        });
    };

    const toggleSelection = (idx) => {
        setSelectedIndices(prev =>
            prev.includes(idx) ? prev.filter(i => i !== idx) : [...prev, idx]
        );
    };

    const createNestedSet = () => {
        if (selectedIndices.length < 2) return;

        const indices = [...selectedIndices].sort((a, b) => a - b);
        const newLifts = [...editedLifts];
        const newId = `ss-${Date.now()}`;

        let maxSets = 0;
        indices.forEach(idx => {
            const l = newLifts[idx];
            const setProto = l.reps ? l.reps.split(',') : [];
            if (setProto.length > maxSets) maxSets = setProto.length;
        });

        if (maxSets === 0) maxSets = 3;

        indices.forEach(idx => {
            const l = newLifts[idx];
            l.superSetId = newId;

            const repsArr = l.reps ? l.reps.toString().split(',') : [];
            const rpeArr = l.rpe ? l.rpe.toString().split(',') : [];

            while (repsArr.length < maxSets) {
                repsArr.push(repsArr.length > 0 ? repsArr[repsArr.length - 1] : '5');
            }
            while (rpeArr.length < maxSets) {
                rpeArr.push(rpeArr.length > 0 ? rpeArr[rpeArr.length - 1] : '8');
            }

            l.reps = repsArr.join(',');
            l.rpe = rpeArr.join(',');
        });

        applyLiftsChange(newLifts);
        setSelectedIndices([]);
    };

    const ungroupSelection = () => {
        const newLifts = [...editedLifts];
        selectedIndices.forEach(idx => {
            newLifts[idx].superSetId = null;
        });
        applyLiftsChange(newLifts);
        setSelectedIndices([]);
    };

    const ungroupSpecificSuperset = (superSetId) => {
        const newLifts = editedLifts.map(l => l.superSetId === superSetId ? { ...l, superSetId: null } : l);
        applyLiftsChange(newLifts);
    };

    const getSetsCount = (lift) => {
        if (!lift) return 1;
        if (lift.reps) {
            const parts = String(lift.reps).split(',').filter(s => s.trim().length > 0);
            return Math.max(1, parts.length);
        }
        return Number(lift.sets) || 3;
    };

    const handleSetSetsDirect = (idx, value) => {
        const lift = editedLifts[idx];
        if (!lift) return;
        const num = parseInt(value);
        if (isNaN(num) || num < 1 || num > 20) return;

        let repsArr = lift.reps ? String(lift.reps).split(',').map(s => s.trim()) : ['8'];
        let rpeArr = lift.rpe ? String(lift.rpe).split(',').map(s => s.trim()) : ['8'];

        const lastRep = repsArr[repsArr.length - 1] || '8';
        const lastRpe = rpeArr[rpeArr.length - 1] || '8';

        while (repsArr.length < num) repsArr.push(lastRep);
        while (repsArr.length > num) repsArr.pop();

        while (rpeArr.length < num) rpeArr.push(lastRpe);
        while (rpeArr.length > num) rpeArr.pop();

        const newLifts = [...editedLifts];
        newLifts[idx] = {
            ...lift,
            reps: repsArr.join(','),
            rpe: rpeArr.join(',')
        };
        applyLiftsChange(newLifts);
    };

    const addDay = () => {
        const nextDayNum = days.length > 0 ? days[days.length - 1] + 1 : 1;
        const newDayName = `Day ${nextDayNum}`;
        const newProgram = { ...program, [nextDayNum]: { name: newDayName, exercises: [] } };
        setProgram(newProgram);
        setEditedLifts([]);
        setSelectedDay(nextDayNum);
        setExpandedDayId(nextDayNum);
    };

    const duplicateDay = (dayNum) => {
        const sourceDay = program[dayNum] || {};
        const nextDayNum = days.length > 0 ? days[days.length - 1] + 1 : 1;
        const sourceLifts = (draft && draft[dayNum]) || sourceDay.exercises || sourceDay.lifts || [];

        const clonedLifts = JSON.parse(JSON.stringify(sourceLifts));
        const ssMap = {};
        clonedLifts.forEach(l => {
            if (l.superSetId) {
                if (!ssMap[l.superSetId]) {
                    ssMap[l.superSetId] = `ss-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;
                }
                l.superSetId = ssMap[l.superSetId];
            }
        });

        const newProgram = {
            ...program,
            [nextDayNum]: {
                name: `${sourceDay.name || `Day ${dayNum}`} (Copy)`,
                exercises: formatLiftsForSaving(clonedLifts)
            }
        };
        setProgram(newProgram);
        setSelectedDay(nextDayNum);
        setExpandedDayId(nextDayNum);
        setModalConfig({
            title: "DAY DUPLICATED",
            description: `Created Day ${nextDayNum} as a copy of Day ${dayNum}.`,
            type: "success",
            confirmText: "OK",
            onConfirm: () => setModalConfig(null)
        });
    };

    const deleteDay = (targetDay = selectedDay) => {
        if (days.length <= 1) return;
        const dayName = program[targetDay]?.name || `Day ${targetDay}`;
        setModalConfig({
            title: "DELETE TRAINING DAY",
            description: `Permanently delete ${dayName}? Remaining days will be re-indexed.`,
            type: "danger",
            confirmText: "DELETE",
            cancelText: "CANCEL",
            onConfirm: () => {
                setModalConfig(null);
                const sortedKeys = Object.keys(program)
                    .filter(k => !String(k).startsWith('s') && !isNaN(Number(k)))
                    .map(Number)
                    .sort((a, b) => a - b);
                const remainingKeys = sortedKeys.filter(k => k !== targetDay);

                const newProgram = {};
                const newDraft = {};

                remainingKeys.forEach((oldKey, index) => {
                    const newKey = index + 1;
                    newProgram[newKey] = program[oldKey];
                    if (draft[oldKey]) {
                        newDraft[newKey] = draft[oldKey];
                    }
                });

                setProgram(newProgram);
                setDraft(newDraft);

                const newSelection = targetDay > remainingKeys.length ? remainingKeys.length : targetDay;
                setEditedLifts([]);
                setSelectedDay(newSelection);
                setExpandedDayId(newSelection);
                setSelectedIndices([]);
            }
        });
    };

    const setAsRestDay = () => {
        const dayName = program[selectedDay]?.name || `Day ${selectedDay}`;
        setModalConfig({
            title: "SET AS REST DAY",
            description: `Convert ${dayName} into a scheduled Rest & Recovery day? All exercises will be cleared.`,
            type: "warning",
            confirmText: "CONVERT TO REST",
            cancelText: "CANCEL",
            onConfirm: () => {
                setModalConfig(null);
                applyLiftsChange([]);
                setTempDayName("Rest Day");
                setSelectedIndices([]);
            }
        });
    };

    const convertRestToWorkout = () => {
        setTempDayName(`Day ${selectedDay}: Workout`);
        setShowAddModal(true);
    };



    const saveDay = () => {
        try {
            const formattedLifts = formatLiftsForSaving(editedLifts);

            const newProgram = {
                ...program,
                [selectedDay]: {
                    name: tempDayName,
                    exercises: formattedLifts
                }
            };

            const cycleLength = Object.keys(program).filter(k => !k.startsWith('s')).length || 7;
            Object.keys(newProgram).forEach(k => {
                if (k.startsWith('s')) {
                    const sessionId = parseInt(k.substring(1));
                    const cyclePos = ((sessionId - 1) % cycleLength) + 1;
                    if (cyclePos === selectedDay) {
                        delete newProgram[k];
                    }
                }
            });

            setProgram(newProgram);

            setDraft(prev => {
                const n = { ...prev };
                delete n[selectedDay];
                return n;
            });

            setModalConfig({
                title: "DAY SAVED",
                description: `"${tempDayName}" successfully updated in your program.`,
                type: "success",
                confirmText: "OK",
                cancelText: null,
                onConfirm: () => setModalConfig(null)
            });
        } catch (e) {
            setModalConfig({
                title: "ERROR SAVING",
                description: "Error formatting exercises. Please check your inputs.",
                type: "danger",
                confirmText: "OK",
                cancelText: null,
                onConfirm: () => setModalConfig(null)
            });
        }
    };

    const handleSaveAllDays = () => {
        if (!draft || Object.keys(draft).length === 0) return;
        const newProgram = { ...program };
        const cycleLength = days.length || 7;

        Object.keys(draft).forEach(dayKey => {
            const dayNum = Number(dayKey);
            if (!isNaN(dayNum) && draft[dayKey]) {
                newProgram[dayNum] = {
                    ...newProgram[dayNum],
                    name: newProgram[dayNum]?.name || `Day ${dayNum}`,
                    exercises: formatLiftsForSaving(draft[dayKey])
                };

                Object.keys(newProgram).forEach(k => {
                    if (k.startsWith('s')) {
                        const sessionId = parseInt(k.substring(1));
                        const cyclePos = ((sessionId - 1) % cycleLength) + 1;
                        if (cyclePos === dayNum) {
                            delete newProgram[k];
                        }
                    }
                });
            }
        });

        setProgram(newProgram);
        setDraft({});
        setModalConfig({
            title: "ALL CHANGES SAVED",
            description: "Successfully updated all modified training days.",
            type: "success",
            confirmText: "GREAT",
            onConfirm: () => setModalConfig(null)
        });
    };

    const handleSaveAsTemplateFull = () => {
        const finalProgram = { ...program };

        if (draft) {
            Object.keys(draft).forEach(dayKey => {
                const dayNum = Number(dayKey);
                if (draft[dayKey] && Array.isArray(draft[dayKey])) {
                    finalProgram[dayNum] = {
                        ...finalProgram[dayNum],
                        exercises: formatLiftsForSaving(draft[dayKey]),
                        name: program[dayNum]?.name || `Day ${dayNum}`
                    };
                }
            });
        }

        if (editedLifts && hasUnsavedChanges) {
            finalProgram[selectedDay] = {
                ...finalProgram[selectedDay],
                exercises: formatLiftsForSaving(editedLifts),
                name: tempDayName || program[selectedDay]?.name || `Day ${selectedDay}`
            };
        }

        if (onSaveAsTemplate) {
            onSaveAsTemplate({ ...finalProgram, _fullProgram: true });
        }
    };

    const handleAddFromModal = (name, customConfig) => {
        let derivedGroup = 'accessory';
        if (customConfig && customConfig.muscles) {
            const m = customConfig.muscles;
            if (m.quads || m.hamstrings || m.calves || m.glutes) derivedGroup = 'lower';
            else if (m.chest || m.lats || m.shoulders || m.front_delt) derivedGroup = 'upper';
        }

        const n = (name || '').toLowerCase();
        let detectedType = 'strength';
        if (/\b(run|running|jog|sprint)\b/i.test(n)) detectedType = 'run';
        else if (/\b(cycle|cycling|bike|biking|ride|spinning)\b/i.test(n)) detectedType = 'cycle';
        else if (/\b(swim|swimming|pool|lap)\b/i.test(n)) detectedType = 'swim';
        else if (/\b(rowing|concept2|erg)\b/i.test(n)) detectedType = 'row';
        else if (/\b(hike|hiking|ruck|rucking|walk|walking)\b/i.test(n)) detectedType = 'hike';
        else if (/\b(elliptical|cross trainer|stair|stepper|climber|skipping|jump rope)\b/i.test(n)) detectedType = 'run';
        else if (/\b(plank|hold|iso|isometric|dead hang)\b/i.test(n)) detectedType = 'isometric';
        else if (customConfig?.type && customConfig.type !== 'strength') detectedType = customConfig.type;

        const isEndurance = ['run', 'cycle', 'swim', 'row', 'hike', 'endurance'].includes(detectedType);

        const newLift = {
            id: `lift-${selectedDay}-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
            name: name,
            type: detectedType,
            group: derivedGroup,
            reps: isEndurance ? '30' : '8,8,8',
            rpe: isEndurance ? '2' : '8,8,8',
            weight: '',
            cns: customConfig?.cns,
            axial: customConfig?.axial,
            muscles: customConfig?.muscles,
            increment: Number(customConfig?.increment) || 2.5,
            superSetId: null
        };
        applyLiftsChange([...editedLifts, newLift]);

        if (onAddExerciseToLibrary) {
            onAddExerciseToLibrary(name, customConfig);
        }
        setShowAddModal(false);
    };

    const handleSaveDayName = () => {
        onRenameDay(selectedDay, tempDayName);
        setEditingDayName(false);
    };

    const handleSelectProgramFromBrowser = (programData, metadata) => {
        setShowBrowser(false);
        setModalConfig({
            title: "LOAD PROGRAM TEMPLATE",
            description: `Replace active training schedule with "${metadata?.title || 'Selected Program'}"?`,
            type: "warning",
            confirmText: "LOAD PROGRAM",
            cancelText: "CANCEL",
            onConfirm: () => {
                setModalConfig(null);
                if (onSelectProgram) {
                    onSelectProgram(programData, metadata);
                } else {
                    setProgram(programData);
                }
                setDraft({});
                setSelectedDay(1);
                setExpandedDayId(1);
            }
        });
    };

    // Reorder exercises upon drag end
    const handleDragEndExercises = (event) => {
        const { active, over } = event;
        if (!over || active.id === over.id) return;

        const oldIndex = editedLifts.findIndex(l => l.id === active.id);
        const newIndex = editedLifts.findIndex(l => l.id === over.id);

        if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
            const newLifts = arrayMove(editedLifts, oldIndex, newIndex);
            applyLiftsChange(newLifts);
        }
    };

    // Helper for exercise category tags
    const getExerciseTypeInfo = (type, name) => {
        const n = (name || '').toLowerCase();
        let detected = type || 'strength';
        if (/\b(run|running|jog|sprint)\b/i.test(n)) detected = 'run';
        else if (/\b(cycle|cycling|bike|biking|ride|spinning)\b/i.test(n)) detected = 'cycle';
        else if (/\b(swim|swimming|pool|lap)\b/i.test(n)) detected = 'swim';
        else if (/\b(rowing|concept2|erg)\b/i.test(n)) detected = 'row';
        else if (/\b(hike|hiking|ruck|rucking|walk|walking)\b/i.test(n)) detected = 'hike';
        else if (/\b(plank|hold|iso|isometric|dead hang)\b/i.test(n)) detected = 'isometric';

        switch (detected) {
            case 'run': return { label: 'Run', icon: '🏃', color: 'border-emerald-500/40 text-emerald-400 bg-emerald-500/10' };
            case 'cycle': return { label: 'Cycle', icon: '🚴', color: 'border-cyan-500/40 text-cyan-400 bg-cyan-500/10' };
            case 'swim': return { label: 'Swim', icon: '🏊', color: 'border-sky-500/40 text-sky-400 bg-sky-500/10' };
            case 'row': return { label: 'Row', icon: '🚣', color: 'border-indigo-500/40 text-indigo-400 bg-indigo-500/10' };
            case 'hike': return { label: 'Hike', icon: '🥾', color: 'border-amber-500/40 text-amber-400 bg-amber-500/10' };
            case 'isometric': return { label: 'Iso', icon: '🧘', color: 'border-purple-500/40 text-purple-400 bg-purple-500/10' };
            default: return { label: 'Strength', icon: '🏋️', color: 'border-blue-500/40 text-blue-400 bg-blue-500/10' };
        }
    };

    return (
        <div className="space-y-4 animate-fade-in pb-24 text-slate-100 max-w-xl mx-auto">
            {/* Program Header */}
            <div className="rounded-3xl bg-slate-900 border border-slate-800 p-4 sm:p-5 shadow-xl">
                <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
                    <div>
                        <div className="flex items-center gap-1.5 flex-wrap mb-1">
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-blue-500/15 text-blue-400 border border-blue-500/30">
                                {programPhase}
                            </span>
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-slate-800 text-slate-400 border border-slate-700">
                                {programFocus}
                            </span>
                            {totalUnsavedDaysCount > 0 && (
                                <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                    {totalUnsavedDaysCount} Unsaved
                                </span>
                            )}
                        </div>
                        <h2 className="text-xl font-black text-white tracking-tight uppercase">
                            Program Schedule
                        </h2>
                    </div>

                    {/* Top Action Buttons */}
                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => setShowBrowser(true)}
                            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-colors flex items-center gap-1.5 text-xs font-bold shadow-sm"
                            title="Browse verified program presets"
                        >
                            <Icons.Library size={14} className="text-blue-400" />
                            <span>Presets</span>
                        </button>

                        {onSaveAsTemplate && (
                            <button
                                type="button"
                                onClick={handleSaveAsTemplateFull}
                                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-colors"
                                title="Save Entire Program as Template"
                            >
                                <Icons.Copy size={15} />
                            </button>
                        )}
                    </div>
                </div>

                {/* Sub-header info and global actions */}
                <div className="flex items-center justify-between pt-3 text-xs text-slate-400">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                        <span>{days.length} Days in Cycle • Tap day to expand</span>
                        <span className="text-blue-400 font-semibold">(to move days/exercises press and hold)</span>
                    </div>
                    <div className="flex items-center gap-3">
                        {totalUnsavedDaysCount > 0 && (
                            <button
                                type="button"
                                onClick={handleSaveAllDays}
                                className="text-emerald-400 font-bold hover:underline"
                            >
                                Save All ({totalUnsavedDaysCount})
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={addDay}
                            className="text-blue-400 font-bold hover:underline flex items-center gap-1"
                        >
                            <Icons.Plus size={12} />
                            <span>Add Day</span>
                        </button>
                    </div>
                </div>
            </div>

            {/* ============================================================== */}
            {/* STACKED DAYS IN A DROPDOWN MENU / ACCORDION (Draggable)        */}
            {/* ============================================================== */}
            <DndContext
                id="dnd-days"
                sensors={daySensors}
                collisionDetection={closestCenter}
                onDragStart={handleDragStart}
                onDragEnd={handleDragEndDays}
            >
                <SortableContext
                    items={days.map(d => `day-${d}`)}
                    strategy={verticalListSortingStrategy}
                >
                    <div className="space-y-2.5">
                        {days.map(d => {
                            const pDay = program[d] || {};
                            const isSelected = Number(selectedDay) === Number(d);
                            const lifts = isSelected
                                ? editedLifts
                                : ((draft && draft[d]) || pDay.exercises || pDay.lifts || []);
                            const isRest = !lifts.length || (pDay.name || '').toLowerCase().includes('rest');
                            const isCurrent = Number(d) === Number(currentDay);
                            const isExpanded = Number(expandedDayId) === Number(d);
                            const hasDraft = Boolean(draft && Object.prototype.hasOwnProperty.call(draft, d));

                            return (
                                <SortableDayAccordionItem
                                    key={`day-accordion-${d}`}
                                    id={`day-${d}`}
                                    dayNum={d}
                                    pDay={pDay}
                                    isCurrent={isCurrent}
                                    isExpanded={isExpanded}
                                    hasDraft={hasDraft}
                                    liftsCount={lifts.length}
                                    isRest={isRest}
                                    onToggleExpand={() => toggleDayExpanded(d)}
                                >
                                    {/* Clean Day Controls Bar (No squishing, no overlapping) */}
                                    <div className="flex items-center justify-between gap-2 border-b border-slate-800/60 pb-2.5">
                                        {/* Day Name Edit */}
                                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                            {editingDayName ? (
                                                <div className="flex items-center gap-1.5 w-full">
                                                    <input
                                                        autoFocus
                                                        value={tempDayName}
                                                        onChange={(e) => setTempDayName(e.target.value)}
                                                        className="bg-black border border-blue-500 rounded-lg px-2.5 py-1 text-xs font-bold text-white focus:outline-none w-full"
                                                        onKeyDown={(e) => e.key === 'Enter' && handleSaveDayName()}
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={handleSaveDayName}
                                                        className="p-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white shrink-0"
                                                    >
                                                        <Icons.Check size={13} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setEditingDayName(false)}
                                                        className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-400 shrink-0"
                                                    >
                                                        <Icons.X size={13} />
                                                    </button>
                                                </div>
                                            ) : (
                                                <div className="flex items-center gap-1.5 min-w-0">
                                                    <span className="text-xs font-black text-slate-200 truncate">
                                                        {tempDayName || pDay.name || `Day ${d}`}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setTempDayName(pDay.name || `Day ${d}`);
                                                            setEditingDayName(true);
                                                        }}
                                                        className="p-1 text-slate-500 hover:text-blue-400 transition-colors shrink-0"
                                                        title="Rename Day"
                                                    >
                                                        <Icons.Edit size={12} />
                                                    </button>
                                                </div>
                                            )}
                                        </div>

                                        {/* Day Actions */}
                                        <div className="flex items-center gap-1.5 shrink-0" data-no-dnd="true">
                                            <button
                                                type="button"
                                                onClick={() => duplicateDay(d)}
                                                className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-bold uppercase transition-colors flex items-center gap-1 active:scale-95"
                                                title="Duplicate Day"
                                            >
                                                <Icons.Copy size={11} />
                                                <span>Copy</span>
                                            </button>

                                            <button
                                                type="button"
                                                onClick={setAsRestDay}
                                                className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-400 text-[10px] font-bold uppercase transition-colors active:scale-95"
                                                title="Set as Rest Day"
                                            >
                                                Rest
                                            </button>

                                            {days.length > 1 && (
                                                <button
                                                    type="button"
                                                    onClick={() => deleteDay(d)}
                                                    className="p-1.5 rounded-lg hover:bg-rose-500/20 text-slate-500 hover:text-rose-400 transition-colors active:scale-95"
                                                    title="Delete Day"
                                                >
                                                    <Icons.Trash size={12} />
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {/* Rest Day Body */}
                                    {isRest ? (
                                        <div className="py-6 px-4 rounded-xl bg-gradient-to-br from-emerald-950/20 via-slate-900 to-slate-900 border border-emerald-500/20 text-center space-y-2">
                                            <div className="text-xl">🌿</div>
                                            <h4 className="text-sm font-bold text-white">Scheduled Rest & Recovery</h4>
                                            <p className="text-xs text-slate-400 max-w-xs mx-auto">
                                                No lifting scheduled. Central nervous system recovery and protein synthesis.
                                            </p>
                                            <div className="pt-2 flex items-center justify-center gap-2 flex-wrap">
                                                <button
                                                    type="button"
                                                    onClick={convertRestToWorkout}
                                                    className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-all shadow-md active:scale-95"
                                                >
                                                    + Add Exercise to Day
                                                </button>
                                                {hasDraft && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            onClick={() => discardDay(d)}
                                                            className="px-3 py-1.5 rounded-lg border border-slate-700 hover:border-slate-500 text-slate-400 hover:text-white text-xs font-bold transition-all active:scale-95 flex items-center gap-1"
                                                            title="Discard unsaved changes"
                                                        >
                                                            <Icons.Refresh size={12} />
                                                            <span>Discard</span>
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={saveDay}
                                                            className="px-4 py-1.5 rounded-lg bg-white hover:bg-slate-200 text-black text-xs font-black uppercase tracking-wider transition-all shadow-md active:scale-95 flex items-center gap-1.5"
                                                        >
                                                            <Icons.Check size={13} />
                                                            <span>Save Day</span>
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    ) : (
                                        /* Exercises List - Draggable via @dnd-kit (Press & Hold anywhere on card or use grip) */
                                        <DndContext
                                            id="dnd-exercises"
                                            sensors={exerciseSensors}
                                            collisionDetection={closestCenter}
                                            onDragStart={handleDragStart}
                                            onDragEnd={handleDragEndExercises}
                                        >
                                            <SortableContext
                                                items={editedLifts.map(l => l.id)}
                                                strategy={verticalListSortingStrategy}
                                            >
                                                <div className="space-y-2.5">
                                                    <div className="text-[10px] text-slate-500 flex items-center justify-between px-1">
                                                        <span>(to move exercises) press and hold • Tap inputs to edit</span>
                                                    </div>
                                                    {editedLifts.map((lift, idx) => (
                                                        <SortableExerciseCard
                                                            key={lift.id}
                                                            id={lift.id}
                                                            idx={idx}
                                                            lift={lift}
                                                            isSelected={selectedIndices.includes(idx)}
                                                            onToggleSelect={() => toggleSelection(idx)}
                                                            onDelete={() => confirmDeleteLift(idx)}
                                                            updateField={updateField}
                                                            getSetsCount={getSetsCount}
                                                            handleSetSetsDirect={handleSetSetsDirect}
                                                            getExerciseTypeInfo={getExerciseTypeInfo}
                                                            onUngroupSuperset={() => ungroupSpecificSuperset(lift.superSetId)}
                                                        />
                                                    ))}
                                                </div>
                                            </SortableContext>
                                        </DndContext>
                                    )}

                                    {/* Day Footer Actions: Add Exercise & Save */}
                                    {!isRest && (
                                        <div className="pt-2 flex items-center justify-between gap-2">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSelectedDay(d);
                                                    setShowAddModal(true);
                                                }}
                                                className="px-3 py-2 rounded-xl border border-dashed border-slate-700 hover:border-blue-500 text-slate-400 hover:text-white text-xs font-bold transition-all flex items-center gap-1.5 active:scale-95"
                                            >
                                                <Icons.Plus size={13} className="text-blue-400" />
                                                <span>Add Exercise</span>
                                            </button>

                                            {hasDraft && (
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => discardDay(d)}
                                                        className="px-3 py-2 rounded-xl border border-slate-700 hover:border-slate-500 text-slate-400 hover:text-white text-xs font-bold transition-all active:scale-95 flex items-center gap-1.5"
                                                        title="Discard unsaved changes for this day"
                                                    >
                                                        <Icons.Refresh size={13} />
                                                        <span>Discard</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={saveDay}
                                                        className="px-4 py-2 rounded-xl bg-white hover:bg-slate-200 text-black text-xs font-black uppercase tracking-wider transition-all shadow-md active:scale-95 flex items-center gap-1.5"
                                                    >
                                                        <Icons.Check size={14} />
                                                        <span>Save Day</span>
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </SortableDayAccordionItem>
                            );
                        })}
                    </div>
                </SortableContext>
            </DndContext>

            {/* Superset Floating Action Bar when 2+ exercises selected */}
            {selectedIndices.length > 0 && (
                <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-40 bg-blue-900/95 backdrop-blur-md border border-blue-400/50 rounded-2xl p-2.5 flex items-center gap-2 shadow-2xl animate-fade-in w-[90%] max-w-sm">
                    <span className="text-xs font-bold text-white px-2">
                        {selectedIndices.length} Selected
                    </span>
                    <div className="flex-1 flex justify-end gap-1.5">
                        <button
                            type="button"
                            onClick={ungroupSelection}
                            className="px-2.5 py-1 bg-slate-800 text-slate-300 text-[10px] font-bold uppercase rounded-lg"
                        >
                            Ungroup
                        </button>
                        <button
                            type="button"
                            onClick={createNestedSet}
                            disabled={selectedIndices.length < 2}
                            className="px-3 py-1 bg-white text-blue-950 text-[10px] font-black uppercase rounded-lg shadow-md disabled:opacity-40"
                        >
                            ⚡ Link Superset
                        </button>
                        <button
                            type="button"
                            onClick={() => setSelectedIndices([])}
                            className="p-1 text-blue-200 hover:text-white"
                        >
                            <Icons.X size={14} />
                        </button>
                    </div>
                </div>
            )}

            {/* Add Exercise Modal */}
            {showAddModal && (
                <AddExerciseModal
                    onClose={() => setShowAddModal(false)}
                    onSave={handleAddFromModal}
                    existingExercises={[...new Set([...exerciseLibrary.map(e => e.name)])]}
                />
            )}

            {/* Program Library Browser Modal */}
            {showBrowser && (
                <ProgramBrowser
                    onSelect={handleSelectProgramFromBrowser}
                    onCancel={() => setShowBrowser(false)}
                    user1RM={user1RM}
                />
            )}

            {/* Confirmation Modal */}
            {modalConfig && (
                <AppModal
                    isOpen={!!modalConfig}
                    title={modalConfig.title}
                    description={modalConfig.description}
                    type={modalConfig.type || 'info'}
                    details={modalConfig.details}
                    confirmText={modalConfig.confirmText}
                    cancelText={modalConfig.cancelText}
                    onConfirm={modalConfig.onConfirm}
                    onCancel={() => {
                        if (modalConfig.onCancel) modalConfig.onCancel();
                        setModalConfig(null);
                    }}
                />
            )}
        </div>
    );
}

// =============================================================================
// SUB-COMPONENT: SortableExerciseCard (Strict 3-Tier Vertically Stacked Layout)
// Mobile-Optimized: Press and hold anywhere on the card to lift and move!
// Tapping any input (Sets, Reps, RPE, Weight, Name) allows instant editing!
// =============================================================================
function SortableExerciseCard({
    id,
    idx,
    lift,
    isSelected,
    onToggleSelect,
    onDelete,
    updateField,
    getSetsCount,
    handleSetSetsDirect,
    getExerciseTypeInfo,
    onUngroupSuperset
}) {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging
    } = useSortable({ id });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.4 : 1,
        zIndex: isDragging ? 50 : 1,
        touchAction: isDragging ? 'none' : 'pan-y'
    };

    const typeInfo = getExerciseTypeInfo(lift.type, lift.name);
    const isEndurance = ['run', 'cycle', 'swim', 'row', 'hike'].includes(lift.type);
    const setsCount = getSetsCount(lift);
    const isSuperset = !!lift.superSetId;

    return (
        <div
            ref={setNodeRef}
            style={style}
            {...attributes}
            {...listeners}
            className={`rounded-2xl border p-3.5 transition-all duration-150 space-y-2.5 select-none ${isSelected ? 'bg-blue-950/40 border-blue-500 ring-1 ring-blue-500/30' : (isSuperset ? 'bg-slate-900 border-l-4 border-l-blue-500 border-slate-800' : 'bg-slate-900 border-slate-800/90')} ${isDragging ? 'shadow-2xl ring-2 ring-blue-500 scale-[1.03] bg-slate-850 cursor-grabbing' : 'hover:border-slate-700 cursor-grab active:cursor-grabbing'}`}
        >
            {/* TIER 1: Exercise Name (Full Width, directly editable) */}
            <div className="flex items-center justify-between gap-2">
                <div className="flex-1 min-w-0" data-no-dnd="true">
                    <input
                        type="text"
                        value={lift.name || ''}
                        onChange={(e) => updateField(idx, 'name', e.target.value)}
                        placeholder="Exercise Name"
                        className="w-full bg-transparent border-b border-transparent hover:border-slate-700 focus:border-blue-500 text-sm sm:text-base font-black text-white focus:outline-none transition-colors truncate"
                    />
                </div>

                {/* Right side controls: Superset Toggle, Delete, Grip Handle */}
                <div className="flex items-center gap-1.5 shrink-0" data-no-dnd="true">
                    {/* Superset select toggle */}
                    <button
                        type="button"
                        onClick={onToggleSelect}
                        className={`w-6 h-6 rounded border flex items-center justify-center transition-all ${isSelected ? 'bg-blue-600 border-blue-500 text-white' : 'border-slate-700 bg-slate-950 text-slate-500 hover:border-slate-500'}`}
                        title="Select for superset linking"
                    >
                        <span className="text-[10px] font-black">⚡</span>
                    </button>

                    {/* Delete exercise */}
                    <button
                        type="button"
                        onClick={onDelete}
                        className="p-1 text-slate-600 hover:text-rose-400 transition-colors"
                        title="Remove Exercise"
                    >
                        <Icons.Trash size={13} />
                    </button>

                    {/* Visual drag handle icon */}
                    <div
                        className="p-1 text-slate-500 hover:text-white transition-colors cursor-grab active:cursor-grabbing"
                        title="Press & hold card or use handle to move"
                        style={{ touchAction: 'none' }}
                    >
                        <GripVertical size={15} />
                    </div>
                </div>
            </div>

            {/* TIER 2: Type / Superset / Muscle Badges */}
            <div className="flex items-center gap-1.5 flex-wrap text-[10px]">
                <span className={`px-2 py-0.5 rounded-full font-bold uppercase tracking-wider border ${typeInfo.color}`}>
                    {typeInfo.icon} {typeInfo.label}
                </span>

                {lift.group && lift.group !== 'systemic' && (
                    <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 font-bold uppercase border border-slate-700">
                        {lift.group}
                    </span>
                )}

                {isSuperset && (
                    <span className="px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 font-black uppercase tracking-wider border border-blue-500/40 flex items-center gap-1">
                        <span>⚡ Superset</span>
                        <button
                            type="button"
                            onClick={onUngroupSuperset}
                            className="text-blue-200 hover:text-rose-400 ml-1 font-bold"
                            title="Ungroup"
                            data-no-dnd="true"
                        >
                            ×
                        </button>
                    </span>
                )}
            </div>

            {/* TIER 3: Weight / Reps / RPE (Inputs protected from dragging, all empty space between pills is draggable!) */}
            <div>
                {isEndurance ? (
                    <div className="flex items-center gap-2 flex-wrap pt-0.5 text-xs">
                        <div data-no-dnd="true" className="flex items-center gap-1.5 bg-slate-950/90 border border-slate-800 rounded-lg px-2 py-1 focus-within:border-cyan-500 transition-colors">
                            <span className="text-[10px] uppercase font-bold text-slate-500">Duration</span>
                            <input
                                type="text"
                                value={lift.reps || ''}
                                onChange={(e) => updateField(idx, 'reps', e.target.value)}
                                placeholder="30"
                                className="w-12 text-center bg-transparent font-mono font-bold text-xs text-cyan-400 focus:outline-none"
                            />
                            <span className="text-[10px] text-slate-500">min</span>
                        </div>

                        <div data-no-dnd="true" className="flex items-center gap-1.5 bg-slate-950/90 border border-slate-800 rounded-lg px-2 py-1 focus-within:border-emerald-500 transition-colors">
                            <span className="text-[10px] uppercase font-bold text-slate-500">Zone</span>
                            <input
                                type="text"
                                value={lift.rpe || ''}
                                onChange={(e) => updateField(idx, 'rpe', e.target.value)}
                                placeholder="2"
                                className="w-10 text-center bg-transparent font-mono font-bold text-xs text-emerald-400 focus:outline-none"
                            />
                        </div>

                        <div data-no-dnd="true" className="flex items-center gap-1.5 bg-slate-950/90 border border-slate-800 rounded-lg px-2 py-1 focus-within:border-amber-500 transition-colors">
                            <span className="text-[10px] uppercase font-bold text-slate-500">Dist</span>
                            <input
                                type="text"
                                value={lift.weight || ''}
                                onChange={(e) => updateField(idx, 'weight', e.target.value)}
                                placeholder="5km"
                                className="w-14 text-center bg-transparent font-mono font-bold text-xs text-slate-300 focus:outline-none"
                            />
                        </div>
                    </div>
                ) : (
                    <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap pt-0.5 text-xs">
                        {/* Sets Input */}
                        <div data-no-dnd="true" className="flex items-center gap-1 bg-slate-950/90 border border-slate-800/90 rounded-lg px-2 py-1 focus-within:border-blue-500 transition-colors">
                            <span className="text-[10px] uppercase font-bold text-slate-500">Sets</span>
                            <input
                                type="text"
                                value={setsCount}
                                onChange={(e) => handleSetSetsDirect(idx, e.target.value)}
                                placeholder="3"
                                className="w-8 text-center bg-transparent font-mono font-bold text-xs text-white focus:outline-none"
                            />
                        </div>

                        {/* Reps Input */}
                        <div data-no-dnd="true" className="flex items-center gap-1 bg-slate-950/90 border border-slate-800/90 rounded-lg px-2 py-1 focus-within:border-blue-500 transition-colors">
                            <span className="text-[10px] uppercase font-bold text-slate-500">Reps</span>
                            <input
                                type="text"
                                value={lift.reps || ''}
                                onChange={(e) => updateField(idx, 'reps', e.target.value)}
                                placeholder="8"
                                className="w-16 text-center bg-transparent font-mono font-bold text-xs text-blue-400 focus:outline-none"
                            />
                        </div>

                        {/* RPE Input */}
                        <div data-no-dnd="true" className="flex items-center gap-1 bg-slate-950/90 border border-slate-800/90 rounded-lg px-2 py-1 focus-within:border-blue-500 transition-colors">
                            <span className="text-[10px] uppercase font-bold text-slate-500">RPE</span>
                            <input
                                type="text"
                                value={lift.rpe || ''}
                                onChange={(e) => updateField(idx, 'rpe', e.target.value)}
                                placeholder="8.0"
                                className="w-10 text-center bg-transparent font-mono font-bold text-xs text-emerald-400 focus:outline-none"
                            />
                        </div>

                        {/* Weight / Load Input */}
                        <div data-no-dnd="true" className="flex items-center gap-1 bg-slate-950/90 border border-slate-800/90 rounded-lg px-2 py-1 focus-within:border-blue-500 transition-colors">
                            <span className="text-[10px] uppercase font-bold text-slate-500">Weight</span>
                            <input
                                type="text"
                                value={lift.weight || ''}
                                onChange={(e) => updateField(idx, 'weight', e.target.value)}
                                placeholder="Auto"
                                className="w-14 text-center bg-transparent font-mono font-bold text-xs text-amber-400 focus:outline-none"
                            />
                            <span className="text-[10px] text-slate-600 font-bold">kg</span>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

// =============================================================================
// SUB-COMPONENT: SortableDayAccordionItem
// Press and hold anywhere on the Day Header to drag & reorder days!
// Tapping the Day Header toggles expand/collapse!
// =============================================================================
function SortableDayAccordionItem({
    id,
    dayNum,
    pDay,
    isCurrent,
    isExpanded,
    hasDraft,
    liftsCount,
    isRest,
    onToggleExpand,
    children
}) {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging
    } = useSortable({ id });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.4 : 1,
        zIndex: isDragging ? 50 : 1,
        touchAction: isDragging ? 'none' : 'pan-y'
    };

    return (
        <div
            ref={setNodeRef}
            style={style}
            className={`rounded-2xl border transition-all duration-200 overflow-hidden shadow-md ${
                isCurrent ? 'border-blue-500/50 bg-slate-900/95' : 'border-slate-800/90 bg-slate-900'
            } ${isDragging ? 'ring-2 ring-blue-500 shadow-2xl scale-[1.02]' : ''}`}
        >
            {/* Stacked Accordion Header (Tap to toggle, press & hold to move) */}
            <div
                {...attributes}
                {...listeners}
                onClick={onToggleExpand}
                className="p-3.5 sm:p-4 flex items-center justify-between gap-3 cursor-pointer select-none hover:bg-slate-800/50 transition-colors"
                style={{ touchAction: isDragging ? 'none' : 'pan-y' }}
            >
                {/* Left: Grip Handle + Day Pill + Day Name */}
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div
                        data-drag-handle="true"
                        className="w-7 h-7 -ml-1 flex items-center justify-center text-slate-400 hover:text-white shrink-0 cursor-grab active:cursor-grabbing rounded-lg hover:bg-slate-800"
                        title="Press & hold to move day"
                        style={{ touchAction: 'none' }}
                    >
                        <GripVertical size={15} />
                    </div>

                    <span className={`px-2 py-0.5 rounded-lg font-mono text-xs font-black shrink-0 ${
                        isCurrent ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300 border border-slate-700'
                    }`}>
                        Day {dayNum}
                    </span>

                    <span className="font-black text-sm text-white truncate">
                        {pDay.name || `Day ${dayNum}`}
                    </span>

                    {isCurrent && (
                        <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0 animate-ping" title="Today's Session" />
                    )}

                    {hasDraft && (
                        <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" title="Has unsaved edits" />
                    )}
                </div>

                {/* Right: Badge + Chevron */}
                <div className="flex items-center gap-2 shrink-0" data-no-dnd="true">
                    <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                        isRest ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-400' : 'bg-blue-950/40 border-blue-500/30 text-blue-400'
                    }`}>
                        {isRest ? '🌿 Rest' : `${liftsCount} Lifts`}
                    </span>

                    <div className={`text-slate-500 transition-transform duration-200 ${isExpanded ? 'rotate-180 text-white' : ''}`}>
                        <Icons.ChevronDown size={16} />
                    </div>
                </div>
            </div>

            {/* Expanded Dropdown Content */}
            {isExpanded && (
                <div data-day-body="true" className="border-t border-slate-800/80 p-3.5 sm:p-4 bg-slate-950/40 space-y-4 animate-fade-in">
                    {children}
                </div>
            )}
        </div>
    );
}
