# Blink2Speak-DBMS — DBMS Concepts, Existing Solutions & Project Differentiation

This document summarizes the database management concepts implemented in **Blink2Speak-DBMS**, reviews existing assistive communication and patient-alerting solutions, and explains how this project differs from them.

---

## Part 1: DBMS Concepts Used in Blink2Speak-DBMS

### 1. Relational Schema Design & Cardinality (`database/schema.sql`)
The database (`blink2speak_db`, InnoDB engine, `utf8mb4`) is modeled around **16 interconnected tables** covering authentication, medical profiles, hardware devices, blink sessions, messaging, alerts, and auditing:
- **1:1 Relationships**:
  - `User_Account` ↔ `Patient`, `Caregiver`, `Doctor` (`user_id INT UNIQUE NOT NULL`)
  - `Patient` ↔ `User_Settings` (`patient_id` serves as both Primary Key and Foreign Key)
- **1:N Relationships**:
  - `Hospital` → `Patient`, `Doctor`
  - `Patient` → `Session`, `Message_History`, `Alert`, `Device`, `Saved_Message`
  - `Session` → `Blink_Event`
  - `Message_Category` → `Saved_Message`
  - `Message_History` → `Alert`
- **M:N (Many-to-Many) Bridge Table**:
  - `Patient_Caregiver_Assignment` connects `Patient` and `Caregiver` with a composite primary key `(patient_id, caregiver_id, start_date)` and temporal `end_date` tracking across shifts.

### 2. Database Normalization (UNF → 1NF → 2NF → 3NF) (`docs/normalization.md`)
- **First Normal Form (1NF)**: Repeating groups (blink events, message history, caregiver assignments, saved phrase categories) are decomposed into separate relations with atomic columns and unique primary keys.
- **Second Normal Form (2NF)**: Partial functional dependencies on composite keys are removed—patient attributes reside only in `Patient` and caregiver attributes only in `Caregiver`, leaving `end_date` in `Patient_Caregiver_Assignment` fully dependent on `(patient_id, caregiver_id, start_date)`.
- **Third Normal Form (3NF)**: Transitive dependencies are eliminated by separating `Hospital` from `Patient`, `Message_Category` from `Saved_Message`, and centralized credentials in `User_Account` from person tables.

### 3. Integrity Constraints & Referential Actions (`database/schema.sql`)
- **Entity Integrity**: Surrogate `AUTO_INCREMENT` primary keys (`patient_id`, `session_id`, `history_id`, `alert_id`, etc.), composite PK on `Patient_Caregiver_Assignment`, and natural PK `symbol` on `Morse_Code`.
- **Domain & Semantic Constraints**:
  - `ENUM` constraints for controlled vocabularies (`role`, `gender`, `severity_level`, `shift`, `status`, `method`, `priority`, `action`).
  - `CHECK` constraints (`age > 0 AND age <= 120`, `duration_ms > 0`, `accuracy >= 0.00 AND accuracy <= 100.00`, `blink_threshold > 0.00 AND blink_threshold < 1.00`, `sensitivity BETWEEN 1 AND 10`, `speech_speed >= 0.20 AND speech_speed <= 2.50`).
  - `NOT NULL`, `UNIQUE` (`username`, `morse_pattern`, `Message_Category.name`), and `DEFAULT` timestamps/states.
- **Referential Integrity (`FOREIGN KEY`)**:
  - `ON DELETE CASCADE` (e.g., removing a `User_Account` or `Patient` cleans up dependent `Session`, `Blink_Event`, `Message_History`, `Alert`, and `User_Settings` rows).
  - `ON DELETE RESTRICT` (prevents deleting a `Hospital` or `Message_Category` while referenced by active records).
  - `ON DELETE SET NULL` (preserves `Session`, `Message_History`, and `Alert` records even if a linked `Device`, `Session`, or `Caregiver` reference is removed).

### 4. Automated Database Triggers (`database/triggers.sql`)
- **Automated Emergency Alert Trigger (`trg_auto_create_emergency_alert`)**: Fires `AFTER INSERT ON Message_History`, scans `NEW.message_text` for distress keywords (`help`, `pain`, `emergency`, `breath`, `suffocat`, `doctor`, `toilet`, `restroom`, `water`, `chok`, `fall`, `urgent`, `nurse`, `call someone`) or matches high-priority `Saved_Message` entries, and automatically inserts a `pending` row into `Alert` with severity `High` or `Critical`.
- **Medico-Legal Audit Triggers**: `trg_audit_patient_update`, `trg_audit_patient_delete`, `trg_audit_saved_message_update`, and `trg_audit_saved_message_delete` write before/after snapshots as `JSON_OBJECT(...)` into `Audit_Log`.
- **Hardware Calibration Trigger (`trg_update_device_calibration`)**: Fires `AFTER UPDATE ON User_Settings` to automatically refresh `Device.last_calibrated = NOW()`.

### 5. Stored Procedures & ACID Transactions (`database/procedures.sql`)
- **`GetPatientReport(IN p_patient_id INT)`**: Compiles demographics, active caregiver assignments, communication/device aggregates, and recent messages across 4 result sets (called from `backend/routes/doctors.js`).
- **`EndSession(IN p_session_id INT, IN p_accuracy DECIMAL(5,2))`**: Atomically updates `Session` end time and accuracy, resets `Device.status` to `'Active'`, and inserts an `Audit_Log` entry inside `START TRANSACTION ... COMMIT` with a `DECLARE EXIT HANDLER FOR SQLEXCEPTION` that executes `ROLLBACK` and `RESIGNAL`.
- **`AcknowledgeAlert` & `ResolveAlert`**: Atomically transition `Alert.status` and record caregiver audit entries.
- **`RegisterNewPatient(..., OUT p_new_patient_id INT)`**: Atomically creates `User_Account`, `Patient` (using `LAST_INSERT_ID()`), and default `User_Settings` in a single transaction.
- **Application-Level Transaction Helper**: `executeTransaction` in `backend/db.js` wraps multi-step queries with `beginTransaction()`, `commit()`, and `rollback()`.

### 6. Database Views (`database/views.sql`)
Reusable virtual tables simplify clinical and operational reporting:
- `v_patient_alert_summary`: Aggregates total/pending/critical alerts and average caregiver response time (minutes) per patient.
- `v_caregiver_workload`: Summarizes active assigned patients, handled alerts, and average acknowledgement latency per caregiver shift (queried in `backend/routes/caregivers.js`).
- `v_session_accuracy`: Joins `Session`, `Patient`, `Device`, and `Blink_Event` to compute session duration and dot/dash/double-blink counts.
- `v_recent_emergency_overview`: Joins alerts, patients, hospitals, messages, and caregivers for urgent triage.

### 7. Composite B-Tree Indexing (`database/indexes.sql`)
Six composite indexes optimize frequent filter + sort access paths without full table scans or filesorts:
- `idx_blink_event_session_time` on `Blink_Event (session_id, timestamp)`
- `idx_message_history_patient_time` on `Message_History (patient_id, timestamp DESC)`
- `idx_alert_status_raised` on `Alert (status, raised_at ASC)`
- `idx_assignment_caregiver_patient` on `Patient_Caregiver_Assignment (caregiver_id, patient_id)`
- `idx_saved_msg_patient_cat` on `Saved_Message (patient_id, category_id)`
- `idx_session_patient_start` on `Session (patient_id, start_time DESC)`

### 8. Analytical SQL, Security & RBAC (`database/queries.sql`, `backend/routes/analytics.js`, `backend/middleware/auth.js`)
- **Common Table Expressions (CTEs) & Window Functions**: `DENSE_RANK() OVER (PARTITION BY p.patient_id ORDER BY COUNT(*) DESC)` for top phrases per patient, and `LAG(s.accuracy, 1) OVER (PARTITION BY p.patient_id ORDER BY s.start_time)` for session-to-session clinical accuracy progression.
- **Aggregations & Joins**: Multi-table `JOIN`/`LEFT JOIN`, `GROUP BY`, `HAVING`, conditional `SUM(CASE WHEN ... END)`, `TIMESTAMPDIFF`, `YEARWEEK`, and correlated subqueries.
- **SQL Injection Prevention**: Parameterized queries (`?` placeholders via `mysql2/promise`) across all route handlers.
- **Role-Based Access Control (RBAC)**: JWT authentication + role authorization (`Patient`, `Caregiver`, `Doctor`, `Admin`) enforced in middleware and role-scoped SQL `WHERE` clauses.

---

## Part 2: Existing Solutions

Assistive Augmentative and Alternative Communication (AAC) and patient-alert tools generally fall into four categories:

### 1. Dedicated Eye-Gaze Hardware Systems
**Examples:** *Tobii Dynavox*, *Eyegaze Edge*, *Smartbox Grid Pad*
- **How they work:** Specialized infrared (IR) illuminators and tracking cameras mounted on a dedicated medical tablet track pupil reflection and gaze coordinates on an on-screen keyboard or symbol grid, speaking selections via TTS.
- **Limitations:**
  - High hardware cost (typically thousands of dollars) and proprietary device lock-in.
  - Designed mainly as **standalone bedside speech devices**, lacking a centralized multi-role hospital database, shift-scoped caregiver dispatch monitor, or clinician analytics portal.

### 2. Mobile Eye-Gaze & Switch-Scanning Apps
**Examples:** *Google Look to Speak*, *Switch Access (Android/iOS)*, *Proloquo2Go*
- **How they work:** Use a phone/tablet front camera (left/right/up gaze) or single-switch row/column scanning to pick from pre-configured phrases or icons.
- **Limitations:**
  - Often constrained to fixed phrase menus or slow scanning loops.
  - Audio output stays on the patient's local speaker—there is no live remote caregiver dashboard, no database-triggered emergency dispatch, and no capture of partial attempts if the patient stops mid-communication.

### 3. Webcam / Open-Source Blink-to-Morse & Facial-Gesture Scripts
**Examples:** *EyeComTec (ECTcamera + ECTkeyboard)*, *Camera Mouse*, standalone OpenCV/MediaPipe blink-to-text prototypes
- **How they work:** Use a regular PC webcam to measure Eye Aspect Ratio (EAR) or facial landmarks and translate blinks into Morse code or virtual keystrokes.
- **Limitations:**
  - Usually single-user desktop utilities with no relational DBMS, no RBAC authentication, no doctor/admin reporting, and no caregiver alert acknowledgment workflow.
  - Unfinished words or interrupted blink attempts stay local and are lost if the patient cannot complete the input.

### 4. Traditional Hospital Nurse-Call Systems
**Examples:** Bedside call bells, pull-cords, pneumatic/pillow switches
- **How they work:** Pressing a physical switch triggers a room light or buzzer at the nursing desk.
- **Limitations:**
  - **Binary signal only**—staff cannot tell whether the patient needs urgent breathing help or a glass of water.
  - Requires physical pressing strength that late-stage ALS or locked-in patients often lose.
  - Provides no structured communication history, phrase analytics, or longitudinal patient tracking.

### Quick Comparison of Existing Categories
| Capability | Dedicated Eye-Gaze | Mobile AAC Apps | Open-Source Blink Scripts | Nurse-Call Bells |
| :--- | :--- | :--- | :--- | :--- |
| **Hardware Cost** | High (IR hardware) | Low (Phone/Tablet) | Low (Webcam) | Built-in ward wiring |
| **Free-Form Spelling** | Yes (gaze keyboard) | Limited / slow | Yes (Morse/scanning) | No |
| **Remote Caregiver Log & Alerts** | Usually none | Local speaker only | Local screen only | Generic buzzer only |
| **Relational DBMS & Audit Trail** | Local device logs | None / basic | None | Basic call timestamp |

---

## Part 3: How Blink2Speak-DBMS Is Different

1. **Low-Cost Standard Webcam + Multi-Modal Accessibility**
   - Uses a standard browser webcam with MediaPipe Face Mesh (`frontend/asepcaminput.html`) for eye-blink Morse input (plus wink/eye-close gestures for backspace, clear, and pause/resume), alongside **Tap-to-Speak** (`frontend/pressconvert.html`), **Saved Phrases** (`frontend/asepsavedmsg.html`), **One-Tap Quick Emergency Buttons** & **Hands-Free Auto-Scan** (`frontend/patient.html`), and **Offline Queue Auto-Sync** (`frontend/api.js`).

2. **Unified 4-Role Clinical Workflow (`Patient`, `Caregiver`, `Doctor`, `Admin`)**
   - Connects patients, shift-assigned caregivers (`frontend/caregiver.html`), hospital doctors (`frontend/doctor.html`, `frontend/analytics.html`), and administrators (`frontend/admin.html`) on top of a single 3NF MySQL database with strict JWT + RBAC enforcement.

3. **Real-Time Two-Way Caregiver Dispatch & Notify-Gated Speech Attempt Log**
   - **Emergency Auto-Dispatch**: Database trigger `trg_auto_create_emergency_alert` automatically escalates critical/distress messages into `Alert` rows and streams them via Server-Sent Events (`backend/routes/events.js`) with audio/desktop alarms.
   - **Two-Way Caregiver Replies**: Caregivers can acknowledge/resolve alerts and send quick or custom replies (`POST /api/alerts/reply`) that chime and speak aloud on the patient's screen.
   - **Notify-Gated Live Speech & Attempt Capture**: When the caretaker's **Notify** button (`🔔 Notify: ON`) is enabled, **everything the patient says or tries to say**—including partial, in-progress blink/tap characters (`POST /api/messages/attempt`) as well as completed messages, SOS, and quick alerts—is captured live in the caretaker's log (`GET /api/caregivers/speech-log` on `caregiver.html` and `asephistory.html`).
   - **Inactivity Watchdog**: Built-in patient watchdog (`frontend/patient-assist.js`) prompts unresponsive patients during blink/tap sessions and automatically alerts the caregiver if they do not respond within the grace countdown.

4. **Database-Level Safety, Compliance & Longitudinal Clinical Analytics**
   - Critical alerting and medico-legal auditing (`Audit_Log` JSON diffs) live inside MySQL triggers and ACID stored procedures rather than fragile client-only code.
   - Doctors get multi-result-set clinical summaries (`GetPatientReport`) and SQL window-function analytics (`DENSE_RANK()`, `LAG()`) to monitor blink accuracy trends, caregiver response times, and patient communication patterns over time.
