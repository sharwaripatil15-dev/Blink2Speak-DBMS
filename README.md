# Blink2Speak DBMS — Assistive Eye-Tracking Communication Platform

An assistive healthcare and communication database management system designed for patients with Amyotrophic Lateral Sclerosis (ALS), Motor Neuron Disease (MND), and severe speech or mobility impairments.

The platform tracks intentional eye blinks via computer vision, converts them into Morse code and natural language text, generates real-time speech via Web Speech API, and persists all clinical interactions into a normalized 3NF relational database with automated emergency triggers, stored procedures, and audit logging.

---

## 🏗️ Project Architecture

```
Blink2Speak-DBMS/
├── frontend/                 # Client UI (HTML5, Vanilla CSS, JS)
│   ├── index.html            # Patient & Clinician Navigation Dashboard
│   ├── login.html            # Role-Based Authentication (JWT)
│   ├── asepcaminput.html     # Real-Time Webcam Eye-Blink Communicator (MediaPipe)
│   ├── pressconvert.html     # Switch / Keyboard Morse Communicator
│   ├── caregiver.html        # Real-Time Caregiver Emergency Alert Monitor
│   ├── analytics.html        # Clinical Analytics & SQL Window Functions Dashboard
│   ├── admin.html            # System Administration & Audit Log Viewer
│   ├── asepsavedmsg.html     # Predefined Quick-Phrase Categories (CRUD)
│   ├── asephistory.html      # Searchable & Filterable Communication Log
│   ├── asepsettingin.html    # Patient Eye Calibration & Voice Config
│   ├── learnmorsecode.html   # Interactive Morse Code Learning Module
│   ├── asepinfo.html         # Clinical Guide & User Documentation
│   └── api.js                # Centralized Fetch API Client & Session Manager
├── backend/                  # Node.js + Express API Server
│   ├── server.js             # Express Application & Static File Server
│   ├── db.js                 # MySQL2 Connection Pool & Query Executor
│   ├── init_db.js            # Automated Database Initializer Script
│   ├── mock_store.js         # Offline Demo Fallback Store
│   ├── middleware/auth.js    # JWT Authentication & RBAC Middleware
│   ├── routes/               # Modular REST API Endpoints
│   │   ├── auth.js           # Login, seed credentials, user profile
│   │   ├── patients.js       # Patient CRUD & Caregiver assignments
│   │   ├── caregivers.js     # Caregiver workload & assigned patients
│   │   ├── doctors.js        # Stored procedure reports (GetPatientReport)
│   │   ├── sessions.js       # Communication sessions & blink events
│   │   ├── messages.js       # Spoken message logging & history filtering
│   │   ├── alerts.js         # Emergency alert management & acknowledgment
│   │   ├── analytics.js      # Advanced SQL analytical queries
│   │   ├── settings.js       # Calibration parameters
│   │   ├── admin.js          # Device status & audit log viewer
│   │   └── morse.js          # Morse dictionary mapping
│   ├── package.json          # Dependencies & npm scripts
│   ├── .env                  # Active environment variables
│   └── .env.example          # Template environment configuration
├── database/                 # Relational Database SQL Files (3NF)
│   ├── schema.sql            # 16 Normalized Tables with Foreign Keys & Constraints
│   ├── sample_data.sql       # Realistic Clinical Seed Data (10-20 Rows/Table)
│   ├── triggers.sql          # Auto-create Alert on Emergency & Audit_Log Triggers
│   ├── procedures.sql        # Stored Procedures with ACID Transactions (COMMIT/ROLLBACK)
│   ├── views.sql             # Relational Views (Patient summary, caregiver workload)
│   ├── indexes.sql           # Composite B-tree Indexes for High-Frequency Queries
│   └── queries.sql           # 16 Complex Analytical Queries (RANK, LAG, Subqueries)
├── docs/                     # Academic & Technical Documentation
│   ├── er_diagram.md         # Mermaid ER Diagram & Cardinality Rules
│   ├── relational_schema.md  # Formal Relational Schema Specification
│   └── normalization.md      # Step-by-Step Normalization (UNF to 3NF Proof)
└── README.md
```

---

## ⚡ Seed Login Credentials for Testing

All test accounts use the password: `password123`

| Role | Username | Password | Purpose & Assigned Dashboard |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin` | `password123` | System management, device tracking, and live `Audit_Log` (`admin.html`) |
| **Doctor** | `dr_arun` | `password123` | Clinical reports via stored procedure and patient analytics (`analytics.html`) |
| **Caregiver** | `care_priya` | `password123` | Real-time emergency alert monitor and patient care (`caregiver.html`) |
| **Caregiver** | `care_rahul` | `password123` | Night-shift caregiver alert monitor (`caregiver.html`) |
| **Patient** | `patient_ramesh` | `password123` | Eye-blink camera communication & message history (`asepcaminput.html`) |
| **Patient** | `patient_anita` | `password123` | Eye-blink communication & saved phrases (`asepcaminput.html`) |

> [!TIP]
> On the [login page](http://localhost:3000/login.html), 1-click **Instant Demo Login** buttons are available for examiners to jump directly into any role.

---

## 🚀 Setup & Execution Guide

### Prerequisites
- Node.js (v18+)
- MySQL Server (v8.0+) (via XAMPP, MySQL Workbench, or Windows Service)

### Step 1: Install Dependencies
```bash
cd backend
npm install
```

### Step 2: Configure Environment Variables
Verify or edit `backend/.env` with your local MySQL credentials:
```env
PORT=3000
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=blink2speak_db
JWT_SECRET=blink2speak_secret_jwt_key_2026_exam
```

### Step 3: Initialize Database (Execute SQL Schema & Seed Data)
Run the automated initialization script:
```bash
npm run init-db
```
This executes `schema.sql`, `triggers.sql`, `views.sql`, `procedures.sql`, `indexes.sql`, and `sample_data.sql` in sequence.

### Step 4: Start the Application
```bash
npm start
```
- Open [http://localhost:3000](http://localhost:3000) in your web browser.

---

## 💡 DBMS Concepts Implemented

1. **3NF Relational Modeling**: 16 interconnected tables with primary keys, foreign keys (`ON DELETE CASCADE` / `SET NULL`), `CHECK`, `UNIQUE`, and `ENUM` constraints.
2. **Automated Database Triggers**:
   - `trg_auto_create_emergency_alert`: Automatically scans incoming messages on `Message_History` for distress keywords (`help`, `pain`, `breathe`, `emergency`) and creates a pending `Alert`.
   - `trg_audit_patient_update` / `trg_audit_saved_message_update`: Writes before-and-after snapshots to `Audit_Log` in JSON format.
   - `trg_update_device_calibration`: Automatically updates `Device.last_calibrated` when patient calibration changes.
3. **Stored Procedures with ACID Transactions**:
   - `EndSession(p_session_id, p_accuracy)`: Atomically calculates duration, updates status, and logs audit events using `START TRANSACTION`, `COMMIT`, and `ROLLBACK` on SQLEXCEPTION.
   - `GetPatientReport(p_patient_id)`: Multi-result set stored procedure compiling demographics, assignments, hardware status, and recent messages.
   - `AcknowledgeAlert(p_alert_id, p_caregiver_id)`: Atomically updates alert response timestamp.
4. **Relational Views**:
   - `v_patient_alert_summary`: Aggregates patient severity, pending alerts, and average response times.
   - `v_caregiver_workload`: Shows active patient assignments and resolved alert counts per caregiver shift.
   - `v_session_accuracy`: Breakdown of blink accuracy, short dots vs long dashes, and duration.
5. **Composite Performance Indexes**:
   - `idx_blink_event_session_time` on `Blink_Event(session_id, timestamp)`
   - `idx_message_history_patient_time` on `Message_History(patient_id, timestamp DESC)`
   - `idx_alert_status_raised` on `Alert(status, raised_at ASC)`
6. **Analytical SQL Queries**:
   - Window Function `DENSE_RANK() OVER (PARTITION BY patient_id ORDER BY COUNT(*) DESC)` for most-used phrases.
   - Window Function `LAG() OVER (PARTITION BY patient_id ORDER BY start_time)` for tracking accuracy progression/decline across sessions.
   - Window Function `ROW_NUMBER()` for filtering the latest 2 sessions.
   - Correlated subqueries and multi-table joins with `GROUP BY` and `HAVING`.
