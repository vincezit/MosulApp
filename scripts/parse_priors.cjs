const fs = require('fs');
const path = require('path');

// Run this from the root of the project
const devDir = path.join(__dirname, '../../'); // Looking in DevFolder
const CONSOLIDATED_CSV = path.join(devDir, 'ipf_sbd_demographic_priors.csv');
const OUTPUT_FILE = path.join(__dirname, '../src/utils/populationPriors.js');

function parseCSVLine(line) {
    const parts = line.split(',');
    if (parts.length < 6) return null;
    
    // Format: Lift,Sex,AgeClass,WeightClassKg,target_k_days,target_S_max
    const [lift, sex, ageClass, weightClass, slope, smax] = parts;
    
    return {
        lift: lift.trim(),
        sex: sex.trim(),
        ageClass: ageClass.trim(),
        weightClass: weightClass.trim(),
        slope: parseFloat(slope),
        smax: parseFloat(smax)
    };
}

function generatePriors() {
    if (!fs.existsSync(CONSOLIDATED_CSV)) {
        console.error("Consolidated CSV not found at: " + CONSOLIDATED_CSV);
        return;
    }

    const priorsDb = {};
    const content = fs.readFileSync(CONSOLIDATED_CSV, 'utf8');
    const lines = content.split('\n').filter(l => l.trim().length > 0);
    
    // Skip header
    const dataLines = lines.slice(1);

    dataLines.forEach(line => {
        const data = parseCSVLine(line);
        if (!data || !data.lift || isNaN(data.slope) || isNaN(data.smax)) return;

        // Normalize lift name (e.g. Bench -> Bench)
        const lift = data.lift;

        if (!priorsDb[lift]) priorsDb[lift] = {};
        if (!priorsDb[lift][data.sex]) priorsDb[lift][data.sex] = {};
        if (!priorsDb[lift][data.sex][data.ageClass]) priorsDb[lift][data.sex][data.ageClass] = {};
        
        priorsDb[lift][data.sex][data.ageClass][data.weightClass] = {
            slope: data.slope,
            smax: data.smax
        };
    });

    const fileContent = `// Auto-generated from IPF Consolidated SBD Population Data
export const POPULATION_PRIORS = ${JSON.stringify(priorsDb, null, 4)};

/**
 * Get Smax and Slope for a given demographic.
 * Finds the exact or closest matching weight class for the given age bracket.
 */
export function getBaselinePriors(lift, sex, age, weight) {
    if (!POPULATION_PRIORS[lift] || !POPULATION_PRIORS[lift][sex]) return null;
    
    // 1. Map Age to AgeClass
    // IPF brackets commonly: 13-15, 16-17, 18-19, 20-23, 24-34, 35-39, 40-44, 45-49, 50-54, 55-59, 60-64, 65-69, 70-74, 75-79, 80-84, 85-89, 90-999
    let ageBracket = "24-34"; // Default
    if (age <= 12) ageBracket = "5-12";
    else if (age <= 15) ageBracket = "13-15";
    else if (age <= 17) ageBracket = "16-17";
    else if (age <= 19) ageBracket = "18-19";
    else if (age <= 23) ageBracket = "20-23";
    else if (age <= 34) ageBracket = "24-34";
    else if (age <= 39) ageBracket = "35-39";
    else if (age <= 44) ageBracket = "40-44";
    else if (age <= 49) ageBracket = "45-49";
    else if (age <= 54) ageBracket = "50-54";
    else if (age <= 59) ageBracket = "55-59";
    else if (age <= 64) ageBracket = "60-64";
    else if (age <= 69) ageBracket = "65-69";
    else if (age <= 74) ageBracket = "70-74";
    else if (age <= 79) ageBracket = "75-79";
    else if (age <= 84) ageBracket = "80-84";
    else if (age <= 89) ageBracket = "85-89";
    else ageBracket = "90-999";

    const ageData = POPULATION_PRIORS[lift][sex][ageBracket];
    if (!ageData) return null;

    // 2. Find closest weight class
    const availableClasses = Object.keys(ageData);
    if (availableClasses.length === 0) return null;

    let bestClass = availableClasses[0];
    let minDiff = Infinity;

    for (const wClass of availableClasses) {
        // Parse numerical value (e.g. "84+" -> 84, "67.5" -> 67.5)
        const numericVal = parseFloat(wClass.replace("+", ""));
        
        // If it's a plus class and user weight is strictly greater, it's a perfect match
        if (wClass.includes("+") && weight >= numericVal) {
            bestClass = wClass;
            break;
        }

        const diff = Math.abs(numericVal - weight);
        if (diff < minDiff) {
            minDiff = diff;
            bestClass = wClass;
        }
    }

    return ageData[bestClass];
}
`;

    fs.writeFileSync(OUTPUT_FILE, fileContent);
    console.log("Successfully generated src/utils/populationPriors.js");
}

generatePriors();
