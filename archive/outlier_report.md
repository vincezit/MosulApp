# Outlier Stress Test Report

Generated on: 3.1.2026, 13:30:49

Objective: Stress-test logic with extreme edge cases.

## The Genetic Freak (Novice Age, Elite Strength)
*Untrained running, but somehow benches 140kg day 1. Should NOT get Advance Volume immediately due to lack of work capacity.*

**Expected Behavior**: High Intensity sessions, but capped frequency/volume. Should likely be 3-4 days, not 6.

### Engines Output
- **Strength Score**: 3.00 (0-4)
- **Run Score**: 0 (0-4)
- **Calculated Capacity**: 5 sessions
- **Generated Schedule**: 7 Days (5 Str / 0 Run)

### Schedule Snapshot
| Day | Session | Stress |
| :--- | :--- | :--- |
| 1 | Day 1: Heavy Hinge (Deadlift Focus) | 3 Exercises |
| 2 | Day 2: Heavy Lower (Squat Focus) | 3 Exercises |
| 3 | Day 3: Heavy Lower (Squat Focus) | 3 Exercises |
| 4 | Day 4: Rest | 0 Exercises |
| 5 | Day 5: Heavy Upper (Bench Focus) | 3 Exercises |
| 6 | Day 6: Heavy Upper (Bench Focus) | 3 Exercises |
| 7 | Day 7: Rest | 0 Exercises |

---

## The Glass Cannon (Elite Strength, Zero Recovery)
*High lifts, but specific constraint: User requests Low Volume / rehab context (simulated).*

**Expected Behavior**: Should not default to 7 days just because Strength is Elite.

### Engines Output
- **Strength Score**: 3.00 (0-4)
- **Run Score**: 0 (0-4)
- **Calculated Capacity**: 5 sessions
- **Generated Schedule**: 7 Days (3 Str / 2 Run)

### Schedule Snapshot
| Day | Session | Stress |
| :--- | :--- | :--- |
| 1 | Day 1: Heavy Hinge (Deadlift Focus) | 3 Exercises |
| 2 | Day 2: Threshold Intervals | 1 Exercises |
| 3 | Day 3: Heavy Lower (Squat Focus) | 3 Exercises |
| 4 | Day 4: Rest | 0 Exercises |
| 5 | Day 5: Heavy Upper (Bench Focus) | 3 Exercises |
| 6 | Day 6: Rest | 0 Exercises |
| 7 | Day 7: Long Run | 1 Exercises |

---

## The Mismatched Hybrid (Elite Run, Novice Lift)
*Sub-16 5k runner who has never touched a barbell.*

**Expected Behavior**: High Run Volume (5-6 days) but very simple, low-stress Lifting (2 days max).

### Engines Output
- **Strength Score**: 0.00 (0-4)
- **Run Score**: 4 (0-4)
- **Calculated Capacity**: 5 sessions
- **Generated Schedule**: 7 Days (2 Str / 3 Run)

### Schedule Snapshot
| Day | Session | Stress |
| :--- | :--- | :--- |
| 1 | Day 1: Heavy Lower (Squat Focus) | 3 Exercises |
| 2 | Day 2: Threshold Intervals | 1 Exercises |
| 3 | Day 3: Heavy Upper (Bench Focus) | 3 Exercises |
| 4 | Day 4: Base Run A | 1 Exercises |
| 5 | Day 5: Rest | 0 Exercises |
| 6 | Day 6: Rest | 0 Exercises |
| 7 | Day 7: Long Run | 1 Exercises |

---

## The Volume Monster (CrossFit Games Athlete)
*Elite at everything. Testing upper bounds.*

**Expected Behavior**: Should MAX out the system (7 days). If it goes to 8 or crashes, we fail.

### Engines Output
- **Strength Score**: 3.00 (0-4)
- **Run Score**: 3 (0-4)
- **Calculated Capacity**: 6 sessions
- **Generated Schedule**: 7 Days (4 Str / 2 Run)

### Schedule Snapshot
| Day | Session | Stress |
| :--- | :--- | :--- |
| 1 | Day 1: Heavy Hinge (Deadlift Focus) | 3 Exercises |
| 2 | Day 2: Threshold Intervals | 1 Exercises |
| 3 | Day 3: Heavy Lower (Squat Focus) | 3 Exercises |
| 4 | Day 4: Rest | 0 Exercises |
| 5 | Day 5: Heavy Upper (Bench Focus) | 3 Exercises |
| 6 | Day 6: Heavy Lower (Squat Focus) | 3 Exercises |
| 7 | Day 7: Long Run | 1 Exercises |

---

