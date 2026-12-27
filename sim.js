const STARTING_1RM = 150;
const SLOPE_PER_DAY = 0.001; 

function simulate(daysPerSession, sessions, maxEffectiveDays = 4, detrainPenalty = 0.0005) {
    let e1rm = STARTING_1RM;
    let results = [];
    for (let i = 1; i <= sessions; i++) {
        let effectiveDays = Math.min(maxEffectiveDays, daysPerSession);
        let trueVelocity = SLOPE_PER_DAY * effectiveDays;
        
        if (daysPerSession > 7) {
             trueVelocity -= (daysPerSession - 7) * detrainPenalty; 
        }
        e1rm = e1rm * (1 + trueVelocity);
        results.push(e1rm.toFixed(1));
    }
    return results;
}

console.log("=== CURRENT LOGIC (Multiplying slope cleanly by days passed - up to 14) ===");
// In current logic, maxEffectiveDays = 14, detrain = 0
function simCurrent(daysPerSession, sessions) {
    let e1rm = STARTING_1RM;
    let res = [];
    for (let i = 1; i <= sessions; i++) {
        e1rm = e1rm * (1 + (SLOPE_PER_DAY * Math.min(14, daysPerSession)));
        res.push(e1rm.toFixed(1));
    }
    return res;
}

console.log("Deadlift 2x/week (Days passed: 3.5):");
console.log(simCurrent(3.5, 10).join(" -> "));
console.log("Deadlift 1x/week (Days passed: 7.0):");
console.log(simCurrent(7.0, 10).join(" -> "));
console.log("Deadlift once every 2 weeks (Days passed: 14):");
console.log(simCurrent(14, 5).join(" -> "));

console.log("\n=== PROPOSED LOGIC (Capping effective recovery to 4 days, -0.05% detrain per day > 7) ===");
console.log("Deadlift 2x/week (Days passed: 3.5):");
console.log(simulate(3.5, 10).join(" -> "));
console.log("Deadlift 1x/week (Days passed: 7.0):");
console.log(simulate(7.0, 10).join(" -> "));
console.log("Deadlift once every 2 weeks (Days passed: 14):");
console.log(simulate(14, 5).join(" -> "));
