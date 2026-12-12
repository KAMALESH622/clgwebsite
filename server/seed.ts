import fs from 'fs';
import path from 'path';
import { hashPassword } from './auth.ts';
import { db, UPLOAD_DIR } from './db.ts';

function ensureSampleDocFile(filename: string, title: string, subtitle: string): number {
  const target = path.resolve(UPLOAD_DIR, filename);
  if (!target.startsWith(UPLOAD_DIR + path.sep)) {
    throw new Error('Invalid upload path');
  }
  if (!fs.existsSync(target)) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="540" viewBox="0 0 800 540">
      <rect width="800" height="540" fill="#f8fafc"/>
      <rect x="32" y="32" width="736" height="476" rx="8" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
      <rect x="32" y="32" width="736" height="84" rx="8" fill="#0F2557"/>
      <text x="64" y="82" fill="#ffffff" font-family="Arial, sans-serif" font-size="24" font-weight="bold">SMART CAMPUS — VERIFIED DOCUMENT</text>
      <text x="64" y="168" fill="#0f172a" font-family="Arial, sans-serif" font-size="22" font-weight="bold">${title}</text>
      <text x="64" y="204" fill="#475569" font-family="Arial, sans-serif" font-size="16">${subtitle}</text>
      <line x1="64" y1="236" x2="736" y2="236" stroke="#e2e8f0" stroke-width="2"/>
      <text x="64" y="280" fill="#334155" font-family="Arial, sans-serif" font-size="15">Academic Verification Record · Institutional Admissions Registry</text>
      <text x="64" y="314" fill="#334155" font-family="Arial, sans-serif" font-size="15">Document Integrity: Validated Academic Submission (Demo Preview)</text>
      <rect x="64" y="356" width="260" height="96" rx="6" fill="#eff6ff" stroke="#bfdbfe"/>
      <text x="84" y="395" fill="#1e40af" font-family="Arial, sans-serif" font-size="14" font-weight="bold">ADMISSIONS OFFICE SEAL</text>
      <text x="84" y="425" fill="#1d4ed8" font-family="Arial, sans-serif" font-size="13">Session 2026-2027</text>
    </svg>`;
    fs.writeFileSync(target, svg, 'utf8');
  }
  return fs.statSync(target).size;
}

export function seedDatabaseIfEmpty(): void {
  const existing = db.prepare(`SELECT COUNT(*) AS count FROM users`).get() as { count: number };
  if (existing.count > 0) {
    return;
  }

  const runSeed = db.transaction(() => {
    // 1. Departments (4)
    const departments = [
      { code: 'CSE', name: 'Computer Science & Engineering', head: 'Dr. Arvind Narayanan', building: 'Turing Academic Block', year: 2005 },
      { code: 'ECE', name: 'Electronics & Communication Engineering', head: 'Dr. Meenakshi Sundaram', building: 'Maxwell Science Wing', year: 2006 },
      { code: 'MECH', name: 'Mechanical Engineering', head: 'Dr. Raghavan Krishnan', building: 'Watt Engineering Hall', year: 2004 },
      { code: 'AIDS', name: 'Artificial Intelligence & Data Science', head: 'Dr. Kavitha Balasubramanian', building: 'Ada Computational Center', year: 2020 },
    ];

    const insertDept = db.prepare(
      `INSERT INTO departments (code, name, head_name, building, established_year) VALUES (?, ?, ?, ?, ?)`
    );
    const deptIds: number[] = [];
    for (const d of departments) {
      const res = insertDept.run(d.code, d.name, d.head, d.building, d.year);
      deptIds.push(Number(res.lastInsertRowid));
    }

    const insertUser = db.prepare(
      `INSERT INTO users (full_name, username, email, phone, password_hash, role, department_id, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    // 2. Admin (1)
    const adminHash = hashPassword('Admin@2026');
    const adminRes = insertUser.run(
      'Dr. Vikramaditya Rao',
      'admin',
      'admin@smartcampus.edu',
      '+91 98400 10001',
      adminHash,
      'admin',
      deptIds[0],
      'active',
      '2026-06-01 09:00:00'
    );
    const adminUserId = Number(adminRes.lastInsertRowid);

    // 3. Faculty (5 approved + 1 pending demo registration)
    const facultySeed = [
      { name: 'Dr. Arvind Narayanan', email: 'faculty1@smartcampus.edu', empId: 'FAC-2026-101', deptIdx: 0, desig: 'Professor & HOD', status: 'active', approval: 'approved', room: 'T-301' },
      { name: 'Prof. Ananya Deshmukh', email: 'faculty2@smartcampus.edu', empId: 'FAC-2026-102', deptIdx: 0, desig: 'Associate Professor', status: 'active', approval: 'approved', room: 'T-214' },
      { name: 'Dr. Meenakshi Sundaram', email: 'faculty3@smartcampus.edu', empId: 'FAC-2026-103', deptIdx: 1, desig: 'Professor & HOD', status: 'active', approval: 'approved', room: 'M-108' },
      { name: 'Prof. Siddharth Kulkarni', email: 'faculty4@smartcampus.edu', empId: 'FAC-2026-104', deptIdx: 2, desig: 'Assistant Professor', status: 'active', approval: 'approved', room: 'W-112' },
      { name: 'Dr. Kavitha Balasubramanian', email: 'faculty5@smartcampus.edu', empId: 'FAC-2026-105', deptIdx: 3, desig: 'Professor & HOD', status: 'active', approval: 'approved', room: 'A-402' },
      { name: 'Prof. Priya Nair', email: 'faculty.pending@smartcampus.edu', empId: 'FAC-2026-106', deptIdx: 1, desig: 'Assistant Professor', status: 'pending', approval: 'pending', room: 'M-205' },
    ];

    const facultyHash = hashPassword('Faculty@2026');
    const insertFaculty = db.prepare(
      `INSERT INTO faculty (user_id, employee_id, department_id, designation, qualification, office_room, joining_date, approval_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const facultyIds: number[] = [];
    const facultyUserIds: number[] = [];
    facultySeed.forEach((f, idx) => {
      const uRes = insertUser.run(
        f.name,
        `faculty${idx + 1}`,
        f.email,
        `+91 98401 2000${idx + 1}`,
        facultyHash,
        'faculty',
        deptIds[f.deptIdx],
        f.status,
        `2026-06-${String(idx + 3).padStart(2, '0')} 10:00:00`
      );
      const uId = Number(uRes.lastInsertRowid);
      facultyUserIds.push(uId);
      const fRes = insertFaculty.run(
        uId,
        f.empId,
        deptIds[f.deptIdx],
        f.desig,
        'Ph.D. in Engineering',
        f.room,
        '2022-07-15',
        f.approval
      );
      facultyIds.push(Number(fRes.lastInsertRowid));
    });

    // 4. Courses (12 core courses across 4 departments)
    const courseSeed = [
      { deptIdx: 0, code: 'CS301', name: 'Data Structures & Algorithms', sem: 3, credits: 4, facIdx: 0 },
      { deptIdx: 0, code: 'CS302', name: 'Database Management Systems', sem: 3, credits: 4, facIdx: 1 },
      { deptIdx: 0, code: 'CS303', name: 'Operating Systems', sem: 3, credits: 3, facIdx: 0 },
      { deptIdx: 0, code: 'CS304', name: 'Computer Networks', sem: 5, credits: 4, facIdx: 1 },
      { deptIdx: 1, code: 'EC301', name: 'Digital Signal Processing', sem: 3, credits: 4, facIdx: 2 },
      { deptIdx: 1, code: 'EC302', name: 'VLSI System Design', sem: 5, credits: 4, facIdx: 2 },
      { deptIdx: 1, code: 'EC303', name: 'Embedded Microcontrollers', sem: 3, credits: 3, facIdx: 2 },
      { deptIdx: 2, code: 'ME301', name: 'Thermodynamics & Heat Transfer', sem: 3, credits: 4, facIdx: 3 },
      { deptIdx: 2, code: 'ME302', name: 'Fluid Mechanics & Machinery', sem: 5, credits: 4, facIdx: 3 },
      { deptIdx: 2, code: 'ME303', name: 'CAD/CAM Manufacturing', sem: 3, credits: 3, facIdx: 3 },
      { deptIdx: 3, code: 'AI301', name: 'Machine Learning Foundations', sem: 3, credits: 4, facIdx: 4 },
      { deptIdx: 3, code: 'AI302', name: 'Deep Learning & Neural Nets', sem: 5, credits: 4, facIdx: 4 },
      { deptIdx: 3, code: 'AI303', name: 'Statistical Data Engineering', sem: 3, credits: 3, facIdx: 4 },
    ];

    const insertCourse = db.prepare(
      `INSERT INTO courses (department_id, code, name, degree, semester, credits, faculty_id)
       VALUES (?, ?, ?, 'B.Tech', ?, ?, ?)`
    );
    const courseIds: number[] = [];
    for (const c of courseSeed) {
      const res = insertCourse.run(
        deptIds[c.deptIdx],
        c.code,
        c.name,
        c.sem,
        c.credits,
        facultyIds[c.facIdx]
      );
      courseIds.push(Number(res.lastInsertRowid));
    }

    // 5. Students (30 students across 4 departments)
    const studentNames = [
      'Aarav Sharma', 'Diya Menon', 'Rohan Verma', 'Sneha Iyer', 'Karthik Subramanian',
      'Anjali Nair', 'Vikram Patel', 'Pooja Krishnan', 'Aditya Joshi', 'Neha Gupta',
      'Siddharth Rao', 'Meera Srinivasan', 'Pranav Kulkarni', 'Riya Chatterjee', 'Harish Babu',
      'Ishita Sengupta', 'Nikhil Deshpande', 'Divya Rajendran', 'Arjun Malhotra', 'Tanvi Bhatia',
      'Varun Venkataraman', 'Shruti Agarwal', 'Kiran Hegde', 'Lakshmi Narayanan', 'Rahul Bose',
      'Swathi Sundar', 'Manish Tiwari', 'Kavya Reddy', 'Gautam Pillai', 'Nandini Moorthy',
    ];

    const studentHash = hashPassword('Student@2026');
    const insertStudent = db.prepare(
      `INSERT INTO students (user_id, registration_number, department_id, year_of_study, semester, section, admission_date, date_of_birth, gender, address, guardian_name, guardian_phone, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`
    );
    const insertEnrollment = db.prepare(
      `INSERT INTO student_enrollments (student_id, course_id, academic_year, semester) VALUES (?, ?, '2026-2027', ?)`
    );
    const insertAttendance = db.prepare(
      `INSERT INTO attendance (student_id, course_id, faculty_id, attendance_date, status, remarks) VALUES (?, ?, ?, ?, ?, ?)`
    );
    const insertMark = db.prepare(
      `INSERT INTO internal_marks (student_id, course_id, faculty_id, assessment_name, max_marks, marks_obtained) VALUES (?, ?, ?, ?, ?, ?)`
    );

    const attendanceDates = [
      '2026-11-18', '2026-11-20', '2026-11-24', '2026-11-26', '2026-11-30',
      '2026-12-02', '2026-12-04', '2026-12-07', '2026-12-09', '2026-12-10',
    ];

    const studentIds: number[] = [];
    const studentUserIds: number[] = [];

    studentNames.forEach((fullName, idx) => {
      const deptIdx = idx < 10 ? 0 : idx < 17 ? 1 : idx < 23 ? 2 : 3;
      const deptCode = departments[deptIdx].code;
      const year = (idx % 3) + 2; // Years 2, 3, 4
      const semester = year === 2 ? 3 : 5;
      const section = idx % 2 === 0 ? 'A' : 'B';
      const regNo = `SC2026${deptCode}${String(idx + 1).padStart(3, '0')}`;
      const month = String((idx % 6) + 6).padStart(2, '0');
      const day = String((idx % 25) + 1).padStart(2, '0');

      const uRes = insertUser.run(
        fullName,
        `student${idx + 1}`,
        `student${idx + 1}@smartcampus.edu`,
        `+91 98402 ${String(30001 + idx)}`,
        studentHash,
        'student',
        deptIds[deptIdx],
        'active',
        `2026-${month}-${day} 11:15:00`
      );
      const uId = Number(uRes.lastInsertRowid);
      studentUserIds.push(uId);

      const sRes = insertStudent.run(
        uId,
        regNo,
        deptIds[deptIdx],
        year,
        semester,
        section,
        `2025-08-${String((idx % 20) + 1).padStart(2, '0')}`,
        `200${5 + (idx % 3)}-${String((idx % 9) + 1).padStart(2, '0')}-${String((idx % 27) + 1).padStart(2, '0')}`,
        idx % 2 === 0 ? 'Male' : 'Female',
        `${12 + idx} Residency Road, Academic Enclave`,
        `Parent of ${fullName.split(' ')[0]}`,
        `+91 98409 ${String(40001 + idx)}`
      );
      const sId = Number(sRes.lastInsertRowid);
      studentIds.push(sId);

      // Enroll student in department courses
      const deptCourseIndices = courseSeed
        .map((c, cIdx) => (c.deptIdx === deptIdx ? cIdx : -1))
        .filter((cIdx) => cIdx !== -1);

      deptCourseIndices.forEach((cIdx, localIdx) => {
        const cId = courseIds[cIdx];
        const facId = facultyIds[courseSeed[cIdx].facIdx];
        insertEnrollment.run(sId, cId, semester);

        // Seed 10 attendance records per course; make student1 have 1 course <75% to showcase alert
        attendanceDates.forEach((dateStr, dIdx) => {
          let attStatus: 'Present' | 'Absent' | 'Late' = 'Present';
          if (idx === 0 && localIdx === 1) {
            attStatus = dIdx < 4 ? 'Absent' : 'Present'; // 60% -> highlights below 75%
          } else if (idx % 5 === 2 && localIdx === 0) {
            attStatus = dIdx < 3 ? 'Absent' : 'Present'; // 70%
          } else if ((idx + dIdx + localIdx) % 9 === 0) {
            attStatus = 'Absent';
          } else if ((idx + dIdx) % 13 === 0) {
            attStatus = 'Late';
          }
          insertAttendance.run(sId, cId, facId, dateStr, attStatus, attStatus === 'Absent' ? 'Unexcused' : '');
        });

        // Seed 3 assessments per course
        const cia1 = Math.min(50, 32 + ((idx * 3 + localIdx * 5) % 17));
        const cia2 = Math.min(50, 34 + ((idx * 5 + localIdx * 3) % 15));
        const assign = Math.min(25, 18 + ((idx + localIdx * 2) % 7));
        insertMark.run(sId, cId, facId, 'CIA-1', 50, cia1);
        insertMark.run(sId, cId, facId, 'CIA-2', 50, cia2);
        insertMark.run(sId, cId, facId, 'Assignment', 25, assign);
      });
    });

    // 6. Timetable slots
    const insertTT = db.prepare(
      `INSERT INTO timetable (department_id, course_id, faculty_id, day_of_week, start_time, end_time, room_number, semester, section)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] as const;
    const slots = [
      ['09:00', '10:00'],
      ['10:15', '11:15'],
      ['11:30', '12:30'],
      ['14:00', '15:00'],
    ];
    courseSeed.forEach((c, idx) => {
      const cId = courseIds[idx];
      const facId = facultyIds[c.facIdx];
      const d1 = days[idx % 5];
      const d2 = days[(idx + 2) % 5];
      const slot1 = slots[idx % 4];
      const slot2 = slots[(idx + 1) % 4];
      insertTT.run(deptIds[c.deptIdx], cId, facId, d1, slot1[0], slot1[1], `LH-${101 + idx}`, c.sem, 'A');
      insertTT.run(deptIds[c.deptIdx], cId, facId, d2, slot2[0], slot2[1], `LH-${201 + idx}`, c.sem, 'A');
      insertTT.run(deptIds[c.deptIdx], cId, facId, days[(idx + 1) % 5], slot1[0], slot1[1], `LH-${301 + idx}`, c.sem, 'B');
    });

    // 7. 20 Admission Applications across statuses and months
    const appNames = [
      'Aadhav Rajasekar', 'Bhavna Deshpande', 'Chirag Mehta', 'Devika Nair', 'Eshaan Kapoor',
      'Farah Siddiqui', 'Gaurav Saxena', 'Harini Venkatesh', 'Ishan Chatterjee', 'Jhanvi Patel',
      'Keshav Iyengar', 'Lavanya Murali', 'Mayank Joshi', 'Niharika Sen', 'Omkar Kulkarni',
      'Pallavi Verma', 'Qasim Sheikh', 'Rhea Dsouza', 'Sanjay Madhavan', 'Trisha Banerjee',
    ];
    const appStatuses = [
      'Approved', 'Submitted', 'Under Review', 'Approved', 'Waitlisted',
      'Submitted', 'Rejected', 'Approved', 'Under Review', 'Submitted',
      'Approved', 'Under Review', 'Submitted', 'Waitlisted', 'Approved',
      'Rejected', 'Submitted', 'Under Review', 'Approved', 'Submitted',
    ] as const;

    const insertApp = db.prepare(
      `INSERT INTO admission_applications (
        application_number, full_name, date_of_birth, gender, email, mobile_number, address,
        parent_name, parent_phone, sslc_percentage, hsc_percentage, school_name, board_of_education,
        passing_year, preferred_department_id, preferred_course, status, admin_remarks, rejection_reason,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insertDoc = db.prepare(
      `INSERT INTO admission_documents (application_id, doc_type, original_filename, stored_filename, mime_type, file_size)
       VALUES (?, ?, ?, ?, ?, ?)`
    );

    const months = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];
    appNames.forEach((name, idx) => {
      const appNo = `ADM-2026-${String(1001 + idx)}`;
      const deptIdx = idx % 4;
      const status = appStatuses[idx];
      const monthPrefix = months[idx % months.length];
      const day = String((idx % 24) + 2).padStart(2, '0');
      const createdAt = `${monthPrefix}-${day} 10:30:00`;
      const sslc = Number((82.4 + (idx % 15)).toFixed(1));
      const hsc = Number((78.5 + ((idx * 2) % 19)).toFixed(1));

      const res = insertApp.run(
        appNo,
        name,
        `2008-${String((idx % 9) + 1).padStart(2, '0')}-${String((idx % 26) + 1).padStart(2, '0')}`,
        idx % 2 === 0 ? 'Male' : 'Female',
        `applicant${idx + 1}@example.edu`,
        `+91 98765 ${String(10001 + idx)}`,
        `${40 + idx} Collegiate Avenue, Metro District`,
        `Mr. ${name.split(' ')[1]} Senior`,
        `+91 98760 ${String(20001 + idx)}`,
        sslc,
        hsc,
        'National Public Senior Secondary School',
        idx % 2 === 0 ? 'CBSE' : 'State Board',
        2026,
        deptIds[deptIdx],
        `B.Tech ${departments[deptIdx].name}`,
        status,
        status === 'Approved' ? 'Merit verified and approved for 2026 intake.' : status === 'Under Review' ? 'Academic transcripts under verification.' : '',
        status === 'Rejected' ? 'Minimum cutoff criteria not met for preferred branch.' : '',
        createdAt,
        createdAt
      );
      const appId = Number(res.lastInsertRowid);

      // Attach sample verifiable documents for each application
      const docSpecs: Array<{ type: 'photo' | 'sslc_marksheet' | 'hsc_marksheet' | 'transfer_certificate'; label: string }> = [
        { type: 'photo', label: 'Applicant Photograph' },
        { type: 'sslc_marksheet', label: 'SSLC Grade 10 Marksheet' },
        { type: 'hsc_marksheet', label: 'HSC Grade 12 Marksheet' },
        { type: 'transfer_certificate', label: 'Transfer Certificate' },
      ];
      for (const spec of docSpecs) {
        const storedName = `sample_${appNo}_${spec.type}.svg`;
        const size = ensureSampleDocFile(storedName, `${spec.label} — ${name}`, `Application: ${appNo} · HSC: ${hsc}% · SSLC: ${sslc}%`);
        insertDoc.run(appId, spec.type, `${appNo}_${spec.type}.svg`, storedName, 'image/svg+xml', size);
      }
    });

    // 8. Announcements
    const insertAnn = db.prepare(
      `INSERT INTO announcements (title, content, category, target_role, author_id, is_important, published_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    const announcements = [
      {
        title: 'End-Semester Examination Schedule Published',
        content: 'The Controller of Examinations has released the finalized timetable for Odd Semester theory and practical assessments commencing January 12, 2027. Students must maintain at least 75% attendance to receive hall tickets.',
        category: 'Examinations',
        target: 'all',
        imp: 1,
        date: '2026-12-10 09:30:00',
      },
      {
        title: 'Online Admission Portal — Round 2 Merit Verification',
        content: 'Department Heads are requested to review newly submitted Round 2 online admission applications and verify uploaded HSC marksheets by December 18, 2026.',
        category: 'Admissions',
        target: 'faculty',
        imp: 1,
        date: '2026-12-09 14:15:00',
      },
      {
        title: 'CIA-2 Internal Assessment Marks Submission Deadline',
        content: 'All faculty members must enter and lock CIA-2 and Assignment scores in the Internal Marks module before Friday 5:00 PM.',
        category: 'Academics',
        target: 'faculty',
        imp: 0,
        date: '2026-12-08 11:00:00',
      },
      {
        title: 'Annual Tech Symposium & Research Colloquium 2027',
        content: 'Registrations are now open for student paper presentations and prototype showcases across CSE, ECE, MECH, and AI&DS departments.',
        category: 'Events',
        target: 'student',
        imp: 0,
        date: '2026-12-06 16:45:00',
      },
      {
        title: 'Library Extended Hours During Preparatory Leave',
        content: 'The Central Reference Library will remain open from 7:30 AM to 10:30 PM on all working days starting December 15.',
        category: 'Campus',
        target: 'all',
        imp: 0,
        date: '2026-12-04 10:00:00',
      },
    ];
    for (const a of announcements) {
      insertAnn.run(a.title, a.content, a.category, a.target, adminUserId, a.imp, a.date);
    }

    // 9. Notifications for Admin, Faculty 1, Student 1
    const insertNotif = db.prepare(
      `INSERT INTO notifications (user_id, title, message, type, is_read) VALUES (?, ?, ?, ?, 0)`
    );
    insertNotif.run(adminUserId, 'Pending Faculty Approval', 'Prof. Priya Nair (FAC-2026-106) has registered and awaits Admin verification.', 'approval');
    insertNotif.run(adminUserId, 'New Admission Applications', '6 admission applications are currently in Submitted status awaiting review.', 'admission');
    insertNotif.run(facultyUserIds[0], 'CIA-2 Marks Reminder', 'Please verify internal marks for CS301 and CS303 before the academic lock.', 'academic');
    insertNotif.run(studentUserIds[0], 'Attendance Alert: Below 75%', 'Your current attendance in CS302 Database Management Systems is 60%. Please attend upcoming sessions.', 'warning');
    insertNotif.run(studentUserIds[0], 'End-Semester Schedule Published', 'Odd semester exam schedule is now available in Announcements.', 'info');

    // 10. Audit Logs
    const insertAudit = db.prepare(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)`
    );
    insertAudit.run(adminUserId, 'SYSTEM_INITIALIZED', 'system', '1', 'Seeded SMART CAMPUS institutional registry with 4 departments, 5 faculty, 30 students, and 20 admission applications.');
    insertAudit.run(adminUserId, 'ADMISSION_APPROVED', 'admission', 'ADM-2026-1001', 'Approved applicant Aadhav Rajasekar for CSE.');
  });

  runSeed();
}
