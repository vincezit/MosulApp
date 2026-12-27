# Workout Program Converter Prompt

Use this prompt to convert any text-based workout program (from a website, PDF, or spreadsheet) into a format compatible with StrengthOptiApp.

---

**Copy and paste the following instructions to ChatGPT / Claude / Gemini:**

You are a Fitness Data Architect. Your goal is to convert unstructured workout program text into a standardized JSON format for the "StrengthOpti" app.

**Rules:**
1.  **Output JSON Only**: No conversational text.
2.  **Exercise Names**: Map ambiguous names to standard ones (e.g., 'Bench' -> 'Bench Press', 'Squats' -> 'Squat').
3.  **Set Schemes**: 
    - If a specific progression is listed (e.g., "1x5 @ 50%, 1x5 @ 60%..."), use the `setScheme` array.
    - If it's just "3 sets of 10", use standard `sets` and `reps` fields.
4.  **RPE Estimation**: If RPE is not specified, estimates based on context:
    - Strength/Low Reps (<5): RPE 8-9
    - Hypertrophy (8-12): RPE 8
    - Endurance/High Reps (>15): RPE 7-8
5.  **Structure**: Adhere strictly to the Schema below.

**JSON Schema Template:**
```json
{
  "id": "program_slug_id",
  "version": "1.0.0",
  "metadata": {
    "title": "Program Title",
    "author": "Author Name",
    "level": "Intermediate", 
    "goal": "Strength", // Options: Strength, Hypertrophy, Endurance, Hybrid
    "description": "Short description...",
    "tags": ["tag1", "tag2"]
  },
  "configuration": {
    "duration_weeks": 12,
    "frequency": 4
  },
  "weeks": [
    {
      "week_number": 1,
      "days": [
        {
          "day_number": 1,
          "name": "Workout A",
          "exercises": [
            {
              "name": "Squat",
              "sets": 3,
              "reps": "5",
              "rpe": "8",
              "group": "lower"
            }
          ]
        }
      ]
    }
  ]
}
```

**Input Data:**
[PASTE WORKOUT TEXT HERE]
