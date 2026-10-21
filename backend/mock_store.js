/**
 * In-memory fallback dataset for seamless offline demos
 * Mirrored directly from database/sample_data.sql
 */

const mockData = {
  users: [
    { user_id: 1, username: 'admin', role: 'Admin', display_name: 'System Administrator', is_active: true, created_at: '2026-01-01' },
    { user_id: 2, username: 'dr_arun', role: 'Doctor', display_name: 'Dr. Arun Mukherjee', doctor_id: 1, hospital_id: 1, is_active: true, created_at: '2026-01-05' },
    { user_id: 4, username: 'care_priya', role: 'Caregiver', display_name: 'Priya Nair', caregiver_id: 1, shift: 'Day', is_active: true, created_at: '2026-01-10' },
    { user_id: 5, username: 'care_rahul', role: 'Caregiver', display_name: 'Rahul Verma', caregiver_id: 2, shift: 'Night', is_active: true, created_at: '2026-01-10' },
    { user_id: 7, username: 'patient_ramesh', role: 'Patient', display_name: 'Ramesh Sharma', patient_id: 1, hospital_id: 1, is_active: true, created_at: '2026-01-15' },
    { user_id: 8, username: 'patient_anita', role: 'Patient', display_name: 'Anita Desai', patient_id: 2, hospital_id: 1, is_active: true, created_at: '2026-01-18' },
    { user_id: 9, username: 'patient_vijay', role: 'Patient', display_name: 'Vijay Kumar', patient_id: 3, hospital_id: 2, is_active: true, created_at: '2026-02-01' }
  ],
  patients: [
    { 
      patient_id: 1, 
      user_id: 7, 
      name: 'Ramesh Sharma', 
      age: 58, 
      gender: 'Male', 
      condition_desc: 'Amyotrophic Lateral Sclerosis (ALS) Stage 3', 
      severity_level: 'Severe', 
      clinical_notes: 'Bulbar onset ALS. Voluntary blink latency averaging 420ms. High risk for nocturnal respiratory desaturation.',
      hospital_id: 1,
      hospital_name: 'Apollo Neuro Rehabilitation Center', 
      active_camera: 'Logitech Brio 4K', 
      assigned_caregivers_count: 2,
      admission_date: '2026-01-15'
    },
    { 
      patient_id: 2, 
      user_id: 8, 
      name: 'Anita Desai', 
      age: 62, 
      gender: 'Female', 
      condition_desc: 'Motor Neuron Disease with Bulbar Onset', 
      severity_level: 'Critical', 
      clinical_notes: 'Bulbar palsy with anarthria. Highly fatigue-sensitive; optimal calibration threshold 0.18. Keep emergency response prioritized.',
      hospital_id: 1,
      hospital_name: 'Apollo Neuro Rehabilitation Center', 
      active_camera: 'Integrated HD Webcam (1080p)', 
      assigned_caregivers_count: 2,
      admission_date: '2026-01-18'
    },
    { 
      patient_id: 3, 
      user_id: 9, 
      name: 'Vijay Kumar', 
      age: 47, 
      gender: 'Male', 
      condition_desc: 'Locked-in Syndrome post Pontine Stroke', 
      severity_level: 'Critical', 
      clinical_notes: 'Bilateral pontine infarction. Vertical eye movement and voluntary blinking fully preserved. High cognitive acuity.',
      hospital_id: 2,
      hospital_name: 'Fortis Memorial Research Institute', 
      active_camera: 'Razer Kiyo Pro HDR', 
      assigned_caregivers_count: 2,
      admission_date: '2026-02-01'
    },
    { 
      patient_id: 4, 
      user_id: 10, 
      name: 'Sunita Patel', 
      age: 53, 
      gender: 'Female', 
      condition_desc: 'Advanced Primary Lateral Sclerosis', 
      severity_level: 'Moderate', 
      clinical_notes: 'Upper motor neuron dominant involvement. Slow spastic blink response. Recommend lower sensitivity setting.',
      hospital_id: 3,
      hospital_name: 'Manipal Hospital', 
      active_camera: 'Tobii Eye Tracker 5 Hybrid', 
      assigned_caregivers_count: 1,
      admission_date: '2026-02-10'
    }
  ],
  caregivers: [
    { caregiver_id: 1, user_id: 4, name: 'Priya Nair', phone: '+91-98765-43210', relation: 'Primary Nurse', shift: 'Day', active_assigned_patients: 2, total_alerts_handled: 8, avg_ack_seconds: 145 },
    { caregiver_id: 2, user_id: 5, name: 'Rahul Verma', phone: '+91-98765-43211', relation: 'Specialist Nurse', shift: 'Night', active_assigned_patients: 2, total_alerts_handled: 6, avg_ack_seconds: 180 },
    { caregiver_id: 3, user_id: 6, name: 'Sneha Patil', phone: '+91-98765-43212', relation: 'Daughter / Family', shift: 'Rotating', active_assigned_patients: 1, total_alerts_handled: 4, avg_ack_seconds: 210 }
  ],
  assignments: [
    { patient_id: 1, patient_name: 'Ramesh Sharma', severity_level: 'Severe', caregiver_id: 1, caregiver_name: 'Priya Nair', shift: 'Day', start_date: '2026-01-10', end_date: null, status: 'Active' },
    { patient_id: 2, patient_name: 'Anita Desai', severity_level: 'Critical', caregiver_id: 1, caregiver_name: 'Priya Nair', shift: 'Day', start_date: '2026-01-15', end_date: null, status: 'Active' },
    { patient_id: 1, patient_name: 'Ramesh Sharma', severity_level: 'Severe', caregiver_id: 2, caregiver_name: 'Rahul Verma', shift: 'Night', start_date: '2026-01-10', end_date: null, status: 'Active' },
    { patient_id: 3, patient_name: 'Vijay Kumar', severity_level: 'Critical', caregiver_id: 2, caregiver_name: 'Rahul Verma', shift: 'Night', start_date: '2026-02-01', end_date: null, status: 'Active' }
  ],
  alerts: [
    { alert_id: 1, patient_id: 2, patient_name: 'Anita Desai', severity: 'Critical', status: 'pending', raised_at: new Date(Date.now() - 3 * 60000).toISOString(), message_text: 'Call someone immediately', elapsed_seconds: 180 },
    { alert_id: 2, patient_id: 1, patient_name: 'Ramesh Sharma', severity: 'Critical', status: 'acknowledged', raised_at: new Date(Date.now() - 15 * 60000).toISOString(), message_text: 'I cannot breathe comfortably', acknowledged_by_name: 'Priya Nair', response_seconds: 100 },
    { alert_id: 3, patient_id: 3, patient_name: 'Vijay Kumar', severity: 'High', status: 'pending', raised_at: new Date(Date.now() - 8 * 60000).toISOString(), message_text: 'Severe acute pain in chest', elapsed_seconds: 480 },
    { alert_id: 4, patient_id: 1, patient_name: 'Ramesh Sharma', severity: 'High', status: 'resolved', raised_at: new Date(Date.now() - 120 * 60000).toISOString(), message_text: 'I am in pain', acknowledged_by_name: 'Priya Nair', response_seconds: 140 }
  ],
  messages: [
    { history_id: 1, patient_id: 1, patient_name: 'Ramesh Sharma', message_text: 'WATER PLEASE', method: 'morse', timestamp: new Date(Date.now() - 10 * 60000).toISOString(), delivered_to: 'Caregiver Desk' },
    { history_id: 2, patient_id: 1, patient_name: 'Ramesh Sharma', message_text: 'THANK YOU', method: 'morse', timestamp: new Date(Date.now() - 25 * 60000).toISOString(), delivered_to: 'Caregiver Desk' },
    { history_id: 3, patient_id: 2, patient_name: 'Anita Desai', message_text: 'Call someone immediately', method: 'predefined', timestamp: new Date(Date.now() - 3 * 60000).toISOString(), delivered_to: 'Caregiver Alert Monitor', alert_severity: 'Critical', alert_status: 'pending' },
    { history_id: 4, patient_id: 3, patient_name: 'Vijay Kumar', message_text: 'Severe acute pain in chest', method: 'predefined', timestamp: new Date(Date.now() - 8 * 60000).toISOString(), delivered_to: 'Emergency Station', alert_severity: 'High', alert_status: 'pending' }
  ],
  savedMessages: [
    { msg_id: 1, category_id: 1, category_name: 'Emergency', text: 'I need immediate medical help', priority: 'Critical' },
    { msg_id: 2, category_id: 1, category_name: 'Emergency', text: 'I cannot breathe comfortably', priority: 'Critical' },
    { msg_id: 3, category_id: 1, category_name: 'Emergency', text: 'Call someone immediately', priority: 'Critical' },
    { msg_id: 4, category_id: 2, category_name: 'Basic Needs', text: 'I need water please', priority: 'High' },
    { msg_id: 5, category_id: 2, category_name: 'Basic Needs', text: 'I am hungry, please feed me', priority: 'Medium' },
    { msg_id: 6, category_id: 2, category_name: 'Basic Needs', text: 'I need assistance to use restroom', priority: 'High' },
    { msg_id: 7, category_id: 3, category_name: 'Comfort & Pain', text: 'Please adjust my bed position', priority: 'Medium' },
    { msg_id: 8, category_id: 3, category_name: 'Comfort & Pain', text: 'I feel very cold, need a blanket', priority: 'Low' },
    { msg_id: 9, category_id: 5, category_name: 'Social & Greetings', text: 'Yes', priority: 'Low' },
    { msg_id: 10, category_id: 5, category_name: 'Social & Greetings', text: 'No', priority: 'Low' },
    { msg_id: 11, category_id: 5, category_name: 'Social & Greetings', text: 'Thank you so much', priority: 'Low' }
  ],
  categories: [
    { category_id: 1, name: 'Emergency' },
    { category_id: 2, name: 'Basic Needs' },
    { category_id: 3, name: 'Comfort & Pain' },
    { category_id: 4, name: 'Medical Request' },
    { category_id: 5, name: 'Social & Greetings' }
  ],
  settings: {
    1: { patient_id: 1, blink_threshold: 0.22, sensitivity: 6, voice_type: 'calm', language: 'en-IN', speech_speed: 0.85 },
    2: { patient_id: 2, blink_threshold: 0.18, sensitivity: 4, voice_type: 'bright', language: 'en-IN', speech_speed: 0.90 },
    3: { patient_id: 3, blink_threshold: 0.25, sensitivity: 7, voice_type: 'robotic', language: 'en-US', speech_speed: 0.80 }
  },
  auditLogs: [
    { log_id: 1, username: 'admin', role: 'Admin', table_name: 'Patient', action: 'INSERT', new_value: '{"name": "Ramesh Sharma"}', changed_at: new Date(Date.now() - 40 * 60000).toISOString() },
    { log_id: 2, username: 'care_priya', role: 'Caregiver', table_name: 'Alert', action: 'UPDATE', new_value: '{"alert_id": 2, "status": "acknowledged"}', changed_at: new Date(Date.now() - 14 * 60000).toISOString() },
    { log_id: 3, username: 'dr_arun', role: 'Doctor', table_name: 'User_Settings', action: 'UPDATE', new_value: '{"patient_id": 1, "sensitivity": 6}', changed_at: new Date(Date.now() - 60 * 60000).toISOString() }
  ],
  devices: [
    { device_id: 1, camera_type: 'Logitech Brio 4K Ultra HD', patient_id: 1, patient_name: 'Ramesh Sharma', status: 'Active', last_calibrated: '2026-03-24 10:00:00' },
    { device_id: 2, camera_type: 'Integrated HD Webcam (1080p)', patient_id: 2, patient_name: 'Anita Desai', status: 'Active', last_calibrated: '2026-03-24 09:30:00' },
    { device_id: 3, camera_type: 'Razer Kiyo Pro HDR', patient_id: 3, patient_name: 'Vijay Kumar', status: 'Active', last_calibrated: '2026-03-23 14:15:00' }
  ]
};

module.exports = mockData;
