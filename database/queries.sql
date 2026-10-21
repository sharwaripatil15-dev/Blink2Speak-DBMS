-- ====================================================================
-- Blink2Speak DBMS: 16 Meaningful Analytical & Clinical Queries
-- Demonstrating Joins, Nested Subqueries, Aggregates, and Window Functions
-- Database Engine: MySQL 8.0+
-- ====================================================================

USE blink2speak_db;

-- --------------------------------------------------------------------
-- QUERY 1: Most-used messages per patient using Window Function RANK()
-- QUESTION: What are the top 3 most frequently spoken messages for each patient?
-- CONCEPTS: CTE (Common Table Expression), Window Function DENSE_RANK() OVER (PARTITION BY ... ORDER BY ...), GROUP BY
-- --------------------------------------------------------------------
WITH RankedMessages AS (
    SELECT 
        p.patient_id,
        p.name AS patient_name,
        mh.message_text,
        COUNT(*) AS usage_count,
        DENSE_RANK() OVER (
            PARTITION BY p.patient_id 
            ORDER BY COUNT(*) DESC
        ) AS rank_in_patient
    FROM Message_History mh
    JOIN Patient p ON mh.patient_id = p.patient_id
    GROUP BY p.patient_id, p.name, mh.message_text
)
SELECT 
    patient_id,
    patient_name,
    message_text,
    usage_count,
    rank_in_patient
FROM RankedMessages
WHERE rank_in_patient <= 3
ORDER BY patient_id, rank_in_patient;


-- --------------------------------------------------------------------
-- QUERY 2: Average Caregiver Response Time to Alerts
-- QUESTION: How quickly does each caregiver respond to emergency alerts on average?
-- CONCEPTS: INNER JOIN, Aggregate AVG(), Date difference (TIMESTAMPDIFF), GROUP BY
-- --------------------------------------------------------------------
SELECT 
    c.caregiver_id,
    c.name AS caregiver_name,
    c.shift,
    COUNT(a.alert_id) AS total_acknowledged_alerts,
    ROUND(AVG(TIMESTAMPDIFF(SECOND, a.raised_at, a.acknowledged_at)), 1) AS avg_response_seconds,
    ROUND(AVG(TIMESTAMPDIFF(SECOND, a.raised_at, a.acknowledged_at)) / 60.0, 2) AS avg_response_minutes
FROM Caregiver c
JOIN Alert a ON c.caregiver_id = a.acknowledged_by
WHERE a.acknowledged_at IS NOT NULL
GROUP BY c.caregiver_id, c.name, c.shift
ORDER BY avg_response_seconds ASC;


-- --------------------------------------------------------------------
-- QUERY 3: Blink Accuracy Trend per Session per Patient
-- QUESTION: What is the chronological progression of eye-blink accuracy for each patient?
-- CONCEPTS: Multi-table JOIN, Date/Time formatting, ORDER BY
-- --------------------------------------------------------------------
SELECT 
    p.patient_id,
    p.name AS patient_name,
    s.session_id,
    DATE_FORMAT(s.start_time, '%Y-%m-%d %H:%i') AS session_started,
    TIMESTAMPDIFF(MINUTE, s.start_time, IFNULL(s.end_time, NOW())) AS duration_mins,
    s.accuracy,
    d.camera_type
FROM Session s
JOIN Patient p ON s.patient_id = p.patient_id
LEFT JOIN Device d ON s.device_id = d.device_id
ORDER BY p.patient_id, s.start_time ASC;


-- --------------------------------------------------------------------
-- QUERY 4: Daily and Weekly Communication Frequency
-- QUESTION: How many messages are sent each day, and what is the weekly volume across the hospital?
-- CONCEPTS: Date grouping functions (DATE, YEARWEEK), Aggregation, Subtotals
-- --------------------------------------------------------------------
SELECT 
    YEARWEEK(timestamp, 1) AS cal_year_week,
    DATE(timestamp) AS communication_date,
    COUNT(history_id) AS total_messages_sent,
    COUNT(DISTINCT patient_id) AS active_patients_count,
    COUNT(DISTINCT session_id) AS sessions_conducted
FROM Message_History
GROUP BY YEARWEEK(timestamp, 1), DATE(timestamp)
ORDER BY communication_date DESC;


-- --------------------------------------------------------------------
-- QUERY 5: Patients with the Most Emergency Alerts This Month
-- QUESTION: Which patients have raised the highest number of emergency alerts in the current month?
-- CONCEPTS: Filtering with YEAR() and MONTH(), Aggregation with SUM(CASE ...), HAVING
-- --------------------------------------------------------------------
SELECT 
    p.patient_id,
    p.name AS patient_name,
    p.condition_desc,
    p.severity_level,
    h.name AS hospital_name,
    COUNT(a.alert_id) AS total_monthly_alerts,
    SUM(CASE WHEN a.severity = 'Critical' THEN 1 ELSE 0 END) AS critical_alerts_count,
    SUM(CASE WHEN a.status = 'pending' THEN 1 ELSE 0 END) AS currently_pending_alerts
FROM Patient p
JOIN Hospital h ON p.hospital_id = h.hospital_id
JOIN Alert a ON p.patient_id = a.patient_id
WHERE YEAR(a.raised_at) = YEAR(CURDATE()) 
  AND MONTH(a.raised_at) = MONTH(CURDATE())
GROUP BY p.patient_id, p.name, p.condition_desc, p.severity_level, h.name
ORDER BY critical_alerts_count DESC, total_monthly_alerts DESC;


-- --------------------------------------------------------------------
-- QUERY 6: Calibration Tracking & Progress (Window Function LAG)
-- QUESTION: Is a patient's blink accuracy improving or declining compared to their previous session?
-- CONCEPTS: Window Function LAG() OVER (PARTITION BY ... ORDER BY ...), Computed Delta
-- --------------------------------------------------------------------
SELECT 
    p.patient_id,
    p.name AS patient_name,
    s.session_id,
    s.start_time,
    s.accuracy AS current_accuracy,
    LAG(s.accuracy, 1) OVER (
        PARTITION BY p.patient_id 
        ORDER BY s.start_time
    ) AS previous_session_accuracy,
    ROUND(s.accuracy - LAG(s.accuracy, 1) OVER (
        PARTITION BY p.patient_id 
        ORDER BY s.start_time
    ), 2) AS accuracy_change,
    CASE 
        WHEN s.accuracy > LAG(s.accuracy, 1) OVER (PARTITION BY p.patient_id ORDER BY s.start_time) THEN 'Improving 📈'
        WHEN s.accuracy < LAG(s.accuracy, 1) OVER (PARTITION BY p.patient_id ORDER BY s.start_time) THEN 'Declining 📉'
        ELSE 'Steady / First Session ➖'
    END AS clinical_trend
FROM Session s
JOIN Patient p ON s.patient_id = p.patient_id
ORDER BY p.patient_id, s.start_time;


-- --------------------------------------------------------------------
-- QUERY 7: Unassigned or Underserviced Patients (Outer Join & NULL check)
-- QUESTION: Are there any registered patients currently lacking an active caregiver assignment?
-- CONCEPTS: LEFT OUTER JOIN, Filtering IS NULL, Data Integrity check
-- --------------------------------------------------------------------
SELECT 
    p.patient_id,
    p.name AS patient_name,
    p.severity_level,
    p.admission_date,
    h.name AS hospital_name
FROM Patient p
JOIN Hospital h ON p.hospital_id = h.hospital_id
LEFT JOIN Patient_Caregiver_Assignment pca 
    ON p.patient_id = pca.patient_id 
    AND (pca.end_date IS NULL OR pca.end_date >= CURDATE())
WHERE pca.caregiver_id IS NULL;


-- --------------------------------------------------------------------
-- QUERY 8: Breakdown of Blink Types (Dots vs Dashes vs Double) per Patient
-- QUESTION: What is the distribution of short blinks (dots), long blinks (dashes), and double blinks?
-- CONCEPTS: Aggregation, Conditional Counting with SUM(CASE ...), Percentage Calculation
-- --------------------------------------------------------------------
SELECT 
    p.patient_id,
    p.name AS patient_name,
    COUNT(b.event_id) AS total_blinks,
    SUM(CASE WHEN b.type = 'short' THEN 1 ELSE 0 END) AS dot_count,
    SUM(CASE WHEN b.type = 'long' THEN 1 ELSE 0 END) AS dash_count,
    SUM(CASE WHEN b.type = 'double' THEN 1 ELSE 0 END) AS double_blink_count,
    ROUND(AVG(b.duration_ms), 1) AS avg_blink_duration_ms
FROM Patient p
JOIN Session s ON p.patient_id = s.patient_id
JOIN Blink_Event b ON s.session_id = b.session_id
GROUP BY p.patient_id, p.name
ORDER BY total_blinks DESC;


-- --------------------------------------------------------------------
-- QUERY 9: Communication Method Usage Distribution
-- QUESTION: What percentage of messages are entered via Morse vs Predefined Cards vs Letter-Scanning?
-- CONCEPTS: Aggregation, Overall Percentage Computation via Subquery
-- --------------------------------------------------------------------
SELECT 
    method,
    COUNT(*) AS messages_count,
    ROUND(COUNT(*) * 100.0 / (SELECT COUNT(*) FROM Message_History), 2) AS usage_percentage
FROM Message_History
GROUP BY method
ORDER BY messages_count DESC;


-- --------------------------------------------------------------------
-- QUERY 10: Deep Correlated Subquery
-- QUESTION: Which patients achieve an average accuracy higher than the overall hospital-wide average?
-- CONCEPTS: Correlated Subquery in HAVING clause, Nested Aggregations
-- --------------------------------------------------------------------
SELECT 
    p.patient_id,
    p.name AS patient_name,
    p.condition_desc,
    ROUND(AVG(s.accuracy), 2) AS patient_avg_accuracy,
    (SELECT ROUND(AVG(accuracy), 2) FROM Session) AS hospital_wide_avg_accuracy
FROM Patient p
JOIN Session s ON p.patient_id = s.patient_id
GROUP BY p.patient_id, p.name, p.condition_desc
HAVING AVG(s.accuracy) > (SELECT AVG(accuracy) FROM Session)
ORDER BY patient_avg_accuracy DESC;


-- --------------------------------------------------------------------
-- QUERY 11: Multi-Table Join with GROUP BY & HAVING
-- QUESTION: Which hospitals have more than 2 patients classified under 'Severe' or 'Critical' conditions?
-- CONCEPTS: Multi-table JOIN, Filtering in WHERE, Aggregation with HAVING condition
-- --------------------------------------------------------------------
SELECT 
    h.hospital_id,
    h.name AS hospital_name,
    h.contact,
    COUNT(p.patient_id) AS severe_patient_count
FROM Hospital h
JOIN Patient p ON h.hospital_id = p.hospital_id
WHERE p.severity_level IN ('Severe', 'Critical')
GROUP BY h.hospital_id, h.name, h.contact
HAVING COUNT(p.patient_id) >= 2
ORDER BY severe_patient_count DESC;


-- --------------------------------------------------------------------
-- QUERY 12: Last 2 Communication Sessions per Patient using ROW_NUMBER()
-- QUESTION: What are the two most recent sessions for every patient?
-- CONCEPTS: Window Function ROW_NUMBER() OVER (PARTITION BY ... ORDER BY ...), CTE
-- --------------------------------------------------------------------
WITH NumberedSessions AS (
    SELECT 
        p.patient_id,
        p.name AS patient_name,
        s.session_id,
        s.start_time,
        s.end_time,
        s.accuracy,
        ROW_NUMBER() OVER (
            PARTITION BY p.patient_id 
            ORDER BY s.start_time DESC
        ) AS session_rank
    FROM Patient p
    JOIN Session s ON p.patient_id = s.patient_id
)
SELECT 
    patient_id,
    patient_name,
    session_id,
    start_time,
    accuracy
FROM NumberedSessions
WHERE session_rank <= 2
ORDER BY patient_id, session_rank;


-- --------------------------------------------------------------------
-- QUERY 13: Caregiver Pending Alert Workload
-- QUESTION: Which caregivers have the highest load of pending alerts for their assigned patients?
-- CONCEPTS: Multi-table join through Many-to-Many bridge, GROUP BY, Priority Ordering
-- --------------------------------------------------------------------
SELECT 
    c.caregiver_id,
    c.name AS caregiver_name,
    c.phone,
    c.shift,
    COUNT(a.alert_id) AS pending_alerts_count
FROM Caregiver c
JOIN Patient_Caregiver_Assignment pca ON c.caregiver_id = pca.caregiver_id
JOIN Alert a ON pca.patient_id = a.patient_id
WHERE a.status = 'pending'
  AND (pca.end_date IS NULL OR pca.end_date >= CURDATE())
GROUP BY c.caregiver_id, c.name, c.phone, c.shift
ORDER BY pending_alerts_count DESC;


-- --------------------------------------------------------------------
-- QUERY 14: Devices Due for Re-Calibration
-- QUESTION: Which devices have not been calibrated in over 3 days or have low associated session accuracy?
-- CONCEPTS: DATEDIFF / TIMESTAMPDIFF, LEFT JOIN, Aggregation, Threshold checks
-- --------------------------------------------------------------------
SELECT 
    d.device_id,
    d.camera_type,
    d.status,
    d.last_calibrated,
    TIMESTAMPDIFF(DAY, d.last_calibrated, NOW()) AS days_since_calibration,
    p.name AS assigned_patient,
    ROUND(AVG(s.accuracy), 2) AS recent_avg_accuracy
FROM Device d
LEFT JOIN Patient p ON d.patient_id = p.patient_id
LEFT JOIN Session s ON d.device_id = s.device_id
GROUP BY d.device_id, d.camera_type, d.status, d.last_calibrated, p.name
HAVING days_since_calibration >= 3 OR recent_avg_accuracy < 85.00
ORDER BY days_since_calibration DESC;


-- --------------------------------------------------------------------
-- QUERY 15: Audit Log Activity Breakdown
-- QUESTION: How many audit events have been logged per table and action type?
-- CONCEPTS: Aggregation with GROUP BY across multiple dimensions (table_name, action)
-- --------------------------------------------------------------------
SELECT 
    table_name,
    action,
    COUNT(*) AS total_operations,
    MIN(changed_at) AS first_logged_at,
    MAX(changed_at) AS most_recent_at
FROM Audit_Log
GROUP BY table_name, action
ORDER BY table_name, total_operations DESC;


-- --------------------------------------------------------------------
-- QUERY 16: Most Frequent Emergency Phrases Triggering Critical Alerts
-- QUESTION: What specific text messages are triggering the highest severity alerts?
-- CONCEPTS: INNER JOIN between Alert and Message_History, GROUP BY, Filter on severity
-- --------------------------------------------------------------------
SELECT 
    mh.message_text,
    a.severity,
    COUNT(*) AS frequency,
    COUNT(DISTINCT a.patient_id) AS affected_patients_count
FROM Alert a
JOIN Message_History mh ON a.history_id = mh.history_id
WHERE a.severity IN ('High', 'Critical')
GROUP BY mh.message_text, a.severity
ORDER BY frequency DESC;
