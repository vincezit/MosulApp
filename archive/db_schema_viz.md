# SQL Database Structure & Data Flow

This document visualizes the database schema and how data flows through the StrengthOptiApp.

## Database Schema (ERD)

The application uses Capacitor SQLite. The schema consists of five main tables handling logs, normalized sets, user statistics, settings, and exercise metadata.

```mermaid
erDiagram
    logs ||--o{ sets : "has"
    logs {
        INTEGER id PK
        TEXT exercise
        INTEGER programDay
        TEXT sessionId
        INTEGER timestamp
        TEXT sets "JSON array"
        REAL weight
        INTEGER reps
        TEXT notes
        TEXT type
        TEXT superSetId
    }
    sets {
        INTEGER id PK
        INTEGER log_id FK
        TEXT exercise
        REAL weight
        INTEGER reps
        REAL rpe
        INTEGER timestamp
    }
    user_stats {
        INTEGER id PK "Always 1 (Singleton)"
        TEXT data "JSON object (XP, levels, etc.)"
        INTEGER last_updated
    }
    settings {
        TEXT key PK
        TEXT value "JSON value"
    }
    exercises {
        TEXT name PK
        TEXT category
        TEXT bodyPart
        TEXT data "JSON object"
    }
```

## Data Flow Diagram

The following diagram illustrates how a workout session is captured and persisted.

```mermaid
graph TD
    User((User)) -->|Inputs Reps/Weight/RPE| UI[ExerciseCard / SupersetCard]
    UI -->|onSave| Logic[Workout Logic / Engine]
    Logic -->|saveLog| DBService[DatabaseService]
    
    subgraph Database Operation
        DBService -->|INSERT| L[logs Table]
        L -->|Returns logId| DBService
        DBService -->|INSERT for each set| S[sets Table]
        DBService -->|INSERT OR REPLACE| US[user_stats Table]
    end

    DBService -->|sync| Storage[(SQLite File / WebStore)]
    
    subgraph Recovery & Analytics
        Storage -->|queryLogs| Analytics[Analytics / Dashboard]
        Storage -->|getStats| Gamification[XP & Progression]
    end
```

## Table Descriptions

| Table | Purpose | Key Relationships |
|-------|---------|-------------------|
| `logs` | Stores the high-level record for a specific exercise session (e.g., "3 sets of Squats"). | Parent to `sets`. |
| `sets` | Normalized storage for every individual set. Used for calculating 1RM history and volume stats. | Foreign Key `log_id` references `logs`. |
| `user_stats` | A singleton table storing the user's gamification state (XP, Rank, Rank Progress). | Independent. |
| `settings` | Key-value store for user preferences and application state. | Independent. |
| `exercises` | Cache of exercise metadata (fatigue groups, factors, instructions). | Independent. |
