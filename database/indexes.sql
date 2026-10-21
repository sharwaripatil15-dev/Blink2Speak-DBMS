-- ====================================================================
-- Blink2Speak DBMS: Performance Indexes
-- Database Engine: MySQL 8.0+
-- ====================================================================

USE blink2speak_db;

-- 1. Composite Index on Blink_Event(session_id, timestamp)
-- RATIONALE: During live blink tracking and post-session calibration review,
-- thousands of blink events are generated per session. Filtering by session_id
-- and sorting sequentially by timestamp is done on every frame/event stream.
-- This B-tree index eliminates file-sort operations and turns an O(N) full
-- table scan into an O(log N) index range scan.
CREATE INDEX idx_blink_event_session_time 
ON Blink_Event (session_id, timestamp);

-- 2. Composite Index on Message_History(patient_id, timestamp)
-- RATIONALE: The history page and doctor reports frequently query the most
-- recent messages for a specific patient (WHERE patient_id = ? ORDER BY timestamp DESC).
-- Without this composite index, the database would have to retrieve all patient
-- rows and perform an expensive in-memory/disk temporary sort.
CREATE INDEX idx_message_history_patient_time 
ON Message_History (patient_id, timestamp DESC);

-- 3. Composite Index on Alert(status, raised_at)
-- RATIONALE: The caregiver real-time monitor constantly polls for pending
-- alerts (WHERE status = 'pending' ORDER BY raised_at ASC). This index ensures
-- instant O(1) response times for critical safety alarms.
CREATE INDEX idx_alert_status_raised 
ON Alert (status, raised_at ASC);

-- 4. Composite Index on Patient_Caregiver_Assignment(caregiver_id, patient_id)
-- RATIONALE: Used to instantly filter assigned patients when a caregiver logs in.
CREATE INDEX idx_assignment_caregiver_patient 
ON Patient_Caregiver_Assignment (caregiver_id, patient_id);

-- 5. Index on Saved_Message(patient_id, category_id)
-- RATIONALE: Speeds up loading custom phrase categories per patient.
CREATE INDEX idx_saved_msg_patient_cat 
ON Saved_Message (patient_id, category_id);

-- 6. Index on Session(patient_id, start_time)
-- RATIONALE: Used for computing session accuracy trends and patient progress charts.
CREATE INDEX idx_session_patient_start 
ON Session (patient_id, start_time DESC);
