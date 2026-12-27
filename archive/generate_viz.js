
import fs from 'fs';
import { generateHybridProgram } from './src/utils/engine.js';
import { calculateExperienceScore } from './src/utils/helpers.js';
import { OUTLIERS } from './src/utils/outliers.js';
import { simulateProgression } from './src/utils/simulation.js';

// Colors for the chart
const COLORS = [
    'rgb(255, 99, 132)',   // Red
    'rgb(54, 162, 235)',   // Blue
    'rgb(255, 205, 86)',   // Yellow
    'rgb(75, 192, 192)',   // Green
    'rgb(153, 102, 255)',  // Purple
    'rgb(255, 159, 64)'    // Orange
];

const datasets = OUTLIERS.map((profile, index) => {
    // 1. Generate Program
    const scores = calculateExperienceScore(profile.lifts, profile.run, profile.bw);
    const result = generateHybridProgram(
        10, profile.run.weeklyVol, profile.run.cs, 'int', profile.prio, null, false, profile.lifts, profile.run, profile.bw
    );

    // 2. Simulate
    const simData = simulateProgression(profile, result.program, 12);

    // 3. Extract Performance
    return {
        label: profile.name,
        data: simData.map(d => d.performance),
        borderColor: COLORS[index % COLORS.length],
        fill: false,
        tension: 0.1
    };
});

const htmlContent = `
<!DOCTYPE html>
<html>
<head>
    <title>12-Week Progression Simulation</title>
    <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
    <style>
        body { font-family: sans-serif; background: #111; color: #eee; padding: 20px; }
        .container { max-width: 1000px; margin: 0 auto; }
        .chart-container { position: relative; height: 60vh; width: 80vw; }
        h1 { text-align: center; }
        .analysis { margin-top: 20px; padding: 20px; background: #222; border-radius: 8px; }
    </style>
</head>
<body>
    <div class="container">
        <h1>Adaptive Capacity System: 12-Week Performance Projection</h1>
        <div class="chart-container">
            <canvas id="myChart"></canvas>
        </div>
        <div class="analysis">
            <h3>Model Interpretation</h3>
            <p><strong>Y-Axis (Performance):</strong> Arbitrary units derived from Banister Impulse-Response (Fitness - 2*Fatigue).</p>
            <p><strong>Trends:</strong></p>
            <ul>
                <li><strong>Rising Line:</strong> Effective Adaptation (Fitness > Fatigue).</li>
                <li><strong>Dip:</strong> Fatigue Accumulation (Normal in early blocks).</li>
                <li><strong>Crash/Negative:</strong> Overtraining (Fatigue > Fitness).</li>
            </ul>
        </div>
    </div>

    <script>
        const ctx = document.getElementById('myChart').getContext('2d');
        const data = {
            labels: Array.from({length: 12}, (_, i) => 'Week ' + (i + 1)),
            datasets: ${JSON.stringify(datasets)}
        };

        const config = {
            type: 'line',
            data: data,
            options: {
                responsive: true,
                plugins: {
                    title: {
                        display: true,
                        text: 'Simulated Performance vs Time',
                        color: '#fff'
                    },
                    legend: {
                        labels: { color: '#ddd' }
                    }
                },
                scales: {
                    y: {
                        grid: { color: '#333' },
                        ticks: { color: '#bbb' },
                        title: { display: true, text: 'Performance (Fit - Fat)', color: '#bbb' }
                    },
                    x: {
                        grid: { color: '#333' },
                        ticks: { color: '#bbb' }
                    }
                }
            }
        };

        new Chart(ctx, config);
    </script>
</body>
</html>
`;

fs.writeFileSync('simulation_plot.html', htmlContent);
console.log("Visualization generated: simulation_plot.html");
