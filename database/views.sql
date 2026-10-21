-- ====================================================================
-- Blink2Speak DBMS: Database Views
-- Database Engine: MySQL 8.0+
-- ====================================================================

USE blink2speak_db;

-- 1. View: v_patient_alert_summary
-- PURPOSE: Aggregates patient medical profile with lifetime and pending alert counts,
-- along with average caregiver response time (in minutes).
CREATE OR REPLACE VIEW v_patient_alert_summary AS
SELECT 
    p.patient_id,
    p.name AS patient_name,
    p.severity_level,
    h.name AS hospital_name,
    COUNT(a.alert_id) AS total_alerts,
    SUM(CASE WHEN a.status = 'pending' THEN 1 ELSE 0 END) AS pending_alerts,
    SUM(CASE WHEN a.severity = 'Critical' THEN 1 ELSE 0 END) AS critical_alerts,
    ROUND(AVG(
        CASE 
            WHEN a.acknowledged_at IS NOT NULL 
            THEN TIMESTAMPDIFF(SECOND, a.raised_at, a.acknowledged_at) / 60.0 
            ELSE NULL 
        END
    ), 2) AS avg_response_time_minutes
FROM Patient p
JOIN Hospital h ON p.hospital_id = h.hospital_id
LEFT JOIN Alert a ON p.patient_id = a.patient_id
GROUP BY p.patient_id, p.name, p.severity_level, h.name;

-- 2. View: v_caregiver_workload
-- PURPOSE: Shows active patient assignments, shift timing, and resolved alert
-- statistics for each caregiver to assist head nurses in shift planning.
CREATE OR REPLACE VIEW v_caregiver_workload AS
SELECT 
    c.caregiver_id,
    c.name AS caregiver_name,
    c.phone,
    c.shift,
    COUNT(DISTINCT pca.patient_id) AS active_assigned_patients,
    COUNT(DISTINCT a.alert_id) AS total_alerts_handled,
    ROUND(AVG(
        CASE 
            WHEN a.acknowledged_at IS NOT NULL 
            THEN TIMESTAMPDIFF(SECOND, a.raised_at, a.acknowledged_at) 
            ELSE NULL 
        END
    ), 1) AS avg_ack_seconds
FROM Caregiver c
LEFT JOIN Patient_Caregiver_Assignment pca 
    ON c.caregiver_id = pca.caregiver_id 
    AND (pca.end_date IS NULL OR pca.end_date >= CURDATE())
LEFT JOIN Alert a 
    ON c.caregiver_id = a.acknowledged_by
GROUP BY c.caregiver_id, c.name, c.phone, c.shift;

-- 3. View: v_session_accuracy
-- PURPOSE: Detailed breakdown of communication sessions, calculating session
-- duration in minutes, total recorded eye-blinks, and patient condition for doctors.
CREATE OR REPLACE VIEW v_session_accuracy AS
SELECT 
    s.session_id,
    p.patient_id,
    p.name AS patient_name,
    p.condition_desc,
    d.camera_type,
    s.start_time,
    s.end_time,
    TIMESTAMPDIFF(MINUTE, s.start_time, IFNULL(s.end_time, NOW())) AS duration_minutes,
    s.accuracy AS recorded_accuracy,
    COUNT(b.event_id) AS total_blinks_detected,
    SUM(CASE WHEN b.type = 'short' THEN 1 ELSE 0 END) AS short_dots,
    SUM(CASE WHEN b.type = 'long' THEN 1 ELSE 0 END) AS long_dashes,
    SUM(CASE WHEN b.type = 'double' THEN 1 ELSE 0 END) AS double_blinks
FROM Session s
JOIN Patient p ON s.patient_id = p.patient_id
LEFT JOIN Device d ON s.device_id = d.device_id
LEFT JOIN Blink_Event b ON s.session_id = b.session_id
GROUP BY s.session_id, p.patient_id, p.name, p.condition_desc, d.camera_type, s.start_time, s.end_time, s.accuracy;

-- 4. View: v_recent_emergency_overview
-- PURPOSE: Shows critical safety alerts and corresponding patient location for urgent action.
CREATE OR REPLACE VIEW v_recent_emergency_overview AS
SELECT 
    a.alert_id,
    a.severity,
    a.status,
    a.raised_at,
    p.patient_id,
    p.name AS patient_name,
    h.name AS hospital_name,
    mh.message_text,
    c.name AS acknowledged_by_caregiver,
    a.acknowledged_at
FROM Alert a
JOIN Patient p ON a.patient_id = p.patient_id
JOIN Hospital h ON p.hospital_id = h.hospital_id
LEFT JOIN Message_History mh ON a.history_id = mh.history_id
LEFT JOIN Caregiver c ON a.acknowledged_by = c.caregiver_id
ORDER BY a.raised_at DESC;
