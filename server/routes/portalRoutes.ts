import { Router } from 'express';
import { requireAuth, requireRole, type AuthenticatedRequest } from '../auth.ts';
import { createNotification, db, logAudit } from '../db.ts';

export const portalRouter = Router();
portalRouter.use(['/notifications', '/announcements', '/faculty', '/student'], requireAuth);

// Shared Notifications & Announcements
portalRouter.get('/notifications', (req: AuthenticatedRequest, res) => {
  const notifications = db
    .prepare(`SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 40`)
    .all(req.user!.id);
  const unreadCount = (
    db.prepare(`SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND is_read = 0`).get(req.user!.id) as {
      count: number;
    }
  ).count;
  res.json({ notifications, unreadCount });
});

portalRouter.patch('/notifications/:id/read', (req: AuthenticatedRequest, res) => {
  db.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`).run(
    Number(req.params.id),
    req.user!.id
  );
  res.json({ message: 'Notification marked as read.' });
});

portalRouter.post('/notifications/read-all', (req: AuthenticatedRequest, res) => {
  db.prepare(`UPDATE notifications SET is_read = 1 WHERE user_id = ?`).run(req.user!.id);
  res.json({ message: 'All notifications marked as read.' });
});

portalRouter.get('/announcements', (req: AuthenticatedRequest, res) => {
  const role = req.user!.role;
  const rows =
    role === 'admin'
      ? db
          .prepare(
            `SELECT a.*, u.full_name AS author_name FROM announcements a JOIN users u ON a.author_id = u.id ORDER BY a.is_important DESC, a.published_at DESC`
          )
          .all()
      : db
          .prepare(
            `SELECT a.*, u.full_name AS author_name FROM announcements a JOIN users u ON a.author_id = u.id WHERE a.target_role IN ('all', ?) ORDER BY a.is_important DESC, a.published_at DESC`
          )
          .all(role);
  res.json({ announcements: rows });
});

// ================= FACULTY ROUTES =================
function getFacultyProfile(userId: number) {
  return db
    .prepare(
      `SELECT f.*, u.full_name, u.email, u.phone, d.code AS department_code, d.name AS department_name
       FROM faculty f
       JOIN users u ON f.user_id = u.id
       JOIN departments d ON f.department_id = d.id
       WHERE f.user_id = ?`
    )
    .get(userId) as (Record<string, unknown> & { id: number; department_id: number }) | undefined;
}

portalRouter.get('/faculty/dashboard', requireRole('faculty'), (req: AuthenticatedRequest, res) => {
  const fac = getFacultyProfile(req.user!.id);
  if (!fac) {
    res.status(404).json({ error: 'Faculty profile not found.' });
    return;
  }

  const assignedSubjects = (
    db.prepare(`SELECT COUNT(*) AS count FROM courses WHERE faculty_id = ?`).get(fac.id) as { count: number }
  ).count;

  const totalStudents = (
    db
      .prepare(
        `SELECT COUNT(DISTINCT se.student_id) AS count
         FROM student_enrollments se
         JOIN courses c ON se.course_id = c.id
         WHERE c.faculty_id = ?`
      )
      .get(fac.id) as { count: number }
  ).count;

  const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const todayName = weekdays[new Date().getDay()];
  const todaysClasses = db
    .prepare(
      `SELECT t.*, c.code AS course_code, c.name AS course_name
       FROM timetable t
       JOIN courses c ON t.course_id = c.id
       WHERE t.faculty_id = ? AND t.day_of_week = ?
       ORDER BY t.start_time ASC`
    )
    .all(fac.id, todayName);

  const todayIso = new Date().toISOString().slice(0, 10);
  const pendingAttendance = (
    db
      .prepare(
        `SELECT COUNT(*) AS count FROM courses c
         WHERE c.faculty_id = ?
         AND NOT EXISTS (SELECT 1 FROM attendance a WHERE a.course_id = c.id AND a.attendance_date = ?)`
      )
      .get(fac.id, todayIso) as { count: number }
  ).count;

  res.json({
    profile: fac,
    metrics: {
      assignedSubjects,
      totalStudents,
      todaysClassesCount: todaysClasses.length,
      pendingAttendance,
    },
    todaysClasses,
  });
});

portalRouter.get('/faculty/profile', requireRole('faculty'), (req: AuthenticatedRequest, res) => {
  const fac = getFacultyProfile(req.user!.id);
  if (!fac) {
    res.status(404).json({ error: 'Faculty profile not found.' });
    return;
  }
  res.json({ profile: fac });
});

portalRouter.get('/faculty/subjects', requireRole('faculty'), (req: AuthenticatedRequest, res) => {
  const fac = getFacultyProfile(req.user!.id);
  if (!fac) {
    res.status(404).json({ error: 'Faculty profile not found.' });
    return;
  }
  const subjects = db
    .prepare(
      `SELECT c.*, d.code AS department_code, d.name AS department_name,
              (SELECT COUNT(*) FROM student_enrollments se WHERE se.course_id = c.id) AS enrolled_students
       FROM courses c
       JOIN departments d ON c.department_id = d.id
       WHERE c.faculty_id = ?
       ORDER BY c.code ASC`
    )
    .all(fac.id);
  res.json({ subjects });
});

portalRouter.get('/faculty/students', requireRole('faculty'), (req: AuthenticatedRequest, res) => {
  const fac = getFacultyProfile(req.user!.id);
  if (!fac) {
    res.status(404).json({ error: 'Faculty profile not found.' });
    return;
  }
  const courseId = req.query.courseId ? Number(req.query.courseId) : null;

  let sql = `
    SELECT DISTINCT s.id, s.registration_number, s.year_of_study, s.semester, s.section,
           u.full_name, u.email, u.phone, d.code AS department_code,
           c.id AS course_id, c.code AS course_code, c.name AS course_name,
           ROUND(
             100.0 * COALESCE((SELECT SUM(CASE WHEN a.status IN ('Present','Late') THEN 1 ELSE 0 END) FROM attendance a WHERE a.student_id = s.id AND a.course_id = c.id), 0)
             / NULLIF((SELECT COUNT(*) FROM attendance a WHERE a.student_id = s.id AND a.course_id = c.id), 0),
             1
           ) AS attendance_pct,
           ROUND(
             100.0 * COALESCE((SELECT SUM(m.marks_obtained) FROM internal_marks m WHERE m.student_id = s.id AND m.course_id = c.id), 0)
             / NULLIF((SELECT SUM(m.max_marks) FROM internal_marks m WHERE m.student_id = s.id AND m.course_id = c.id), 0),
             1
           ) AS marks_pct
    FROM student_enrollments se
    JOIN courses c ON se.course_id = c.id
    JOIN students s ON se.student_id = s.id
    JOIN users u ON s.user_id = u.id
    JOIN departments d ON s.department_id = d.id
    WHERE c.faculty_id = ?
  `;
  const params: unknown[] = [fac.id];
  if (courseId) {
    sql += ` AND c.id = ?`;
    params.push(courseId);
  }
  sql += ` ORDER BY c.code ASC, s.registration_number ASC`;

  res.json({ students: db.prepare(sql).all(...params) });
});

portalRouter.get('/faculty/attendance', requireRole('faculty'), (req: AuthenticatedRequest, res) => {
  const fac = getFacultyProfile(req.user!.id);
  if (!fac) {
    res.status(404).json({ error: 'Faculty profile not found.' });
    return;
  }
  const courseId = Number(req.query.courseId);
  const date = typeof req.query.date === 'string' ? req.query.date : new Date().toISOString().slice(0, 10);
  if (!courseId) {
    res.status(400).json({ error: 'courseId is required.' });
    return;
  }

  const course = db.prepare(`SELECT id FROM courses WHERE id = ? AND faculty_id = ?`).get(courseId, fac.id);
  if (!course) {
    res.status(403).json({ error: 'You are not authorized to access attendance for this course.' });
    return;
  }

  const roster = db
    .prepare(
      `SELECT s.id AS student_id, s.registration_number, u.full_name, s.section,
              COALESCE(a.status, 'Present') AS status, COALESCE(a.remarks, '') AS remarks,
              CASE WHEN a.id IS NOT NULL THEN 1 ELSE 0 END AS already_marked
       FROM student_enrollments se
       JOIN students s ON se.student_id = s.id
       JOIN users u ON s.user_id = u.id
       LEFT JOIN attendance a ON a.student_id = s.id AND a.course_id = ? AND a.attendance_date = ?
       WHERE se.course_id = ?
       ORDER BY s.registration_number ASC`
    )
    .all(courseId, date, courseId);

  res.json({ roster, date, courseId });
});

portalRouter.post('/faculty/attendance', requireRole('faculty'), (req: AuthenticatedRequest, res) => {
  const fac = getFacultyProfile(req.user!.id);
  if (!fac) {
    res.status(404).json({ error: 'Faculty profile not found.' });
    return;
  }
  const { courseId, attendanceDate, entries } = req.body ?? {};
  if (!courseId || !attendanceDate || !Array.isArray(entries)) {
    res.status(400).json({ error: 'Course, attendance date, and student entries are required.' });
    return;
  }

  const course = db.prepare(`SELECT id, code FROM courses WHERE id = ? AND faculty_id = ?`).get(Number(courseId), fac.id) as
    | { id: number; code: string }
    | undefined;
  if (!course) {
    res.status(403).json({ error: 'You cannot mark attendance for an unassigned course.' });
    return;
  }

  const upsert = db.prepare(
    `INSERT INTO attendance (student_id, course_id, faculty_id, attendance_date, status, remarks)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(student_id, course_id, attendance_date)
     DO UPDATE SET status = excluded.status, remarks = excluded.remarks, updated_at = datetime('now')`
  );

  const tx = db.transaction(() => {
    for (const item of entries) {
      if (!['Present', 'Absent', 'Late'].includes(item.status)) continue;
      upsert.run(Number(item.studentId), course.id, fac.id, String(attendanceDate), item.status, item.remarks || '');
      if (item.status === 'Absent') {
        const stu = db.prepare(`SELECT user_id FROM students WHERE id = ?`).get(Number(item.studentId)) as { user_id: number } | undefined;
        if (stu) {
          createNotification(
            stu.user_id,
            `Attendance Updated (${course.code})`,
            `Marked Absent on ${attendanceDate} in ${course.code}.`,
            'warning'
          );
        }
      }
    }
  });
  tx();

  logAudit(req.user!.id, 'FACULTY_ATTENDANCE_MARKED', 'attendance', course.id, `Marked ${entries.length} records on ${attendanceDate}`);
  res.json({ message: `Attendance saved for ${course.code} on ${attendanceDate}.` });
});

portalRouter.get('/faculty/marks', requireRole('faculty'), (req: AuthenticatedRequest, res) => {
  const fac = getFacultyProfile(req.user!.id);
  if (!fac) {
    res.status(404).json({ error: 'Faculty profile not found.' });
    return;
  }
  const courseId = Number(req.query.courseId);
  if (!courseId) {
    res.status(400).json({ error: 'courseId is required.' });
    return;
  }

  const course = db.prepare(`SELECT id FROM courses WHERE id = ? AND faculty_id = ?`).get(courseId, fac.id);
  if (!course) {
    res.status(403).json({ error: 'Unauthorized course access.' });
    return;
  }

  const marks = db
    .prepare(
      `SELECT m.*, s.registration_number, u.full_name AS student_name
       FROM internal_marks m
       JOIN students s ON m.student_id = s.id
       JOIN users u ON s.user_id = u.id
       WHERE m.course_id = ?
       ORDER BY s.registration_number ASC, m.assessment_name ASC`
    )
    .all(courseId);

  res.json({ marks });
});

portalRouter.post('/faculty/marks', requireRole('faculty'), (req: AuthenticatedRequest, res) => {
  const fac = getFacultyProfile(req.user!.id);
  if (!fac) {
    res.status(404).json({ error: 'Faculty profile not found.' });
    return;
  }
  const { studentId, courseId, assessmentName, maxMarks, marksObtained } = req.body ?? {};
  if (!studentId || !courseId || !assessmentName || maxMarks === undefined || marksObtained === undefined) {
    res.status(400).json({ error: 'All internal marks fields are required.' });
    return;
  }

  const maxNum = Number(maxMarks);
  const obtainedNum = Number(marksObtained);
  if (Number.isNaN(maxNum) || maxNum <= 0 || Number.isNaN(obtainedNum) || obtainedNum < 0 || obtainedNum > maxNum) {
    res.status(400).json({ error: 'Marks obtained must be between 0 and maximum marks.' });
    return;
  }

  const course = db.prepare(`SELECT id, code FROM courses WHERE id = ? AND faculty_id = ?`).get(Number(courseId), fac.id) as
    | { id: number; code: string }
    | undefined;
  if (!course) {
    res.status(403).json({ error: 'Unauthorized course access.' });
    return;
  }

  db.prepare(
    `INSERT INTO internal_marks (student_id, course_id, faculty_id, assessment_name, max_marks, marks_obtained)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(student_id, course_id, assessment_name)
     DO UPDATE SET max_marks = excluded.max_marks, marks_obtained = excluded.marks_obtained, updated_at = datetime('now')`
  ).run(Number(studentId), course.id, fac.id, String(assessmentName).trim(), maxNum, obtainedNum);

  logAudit(req.user!.id, 'FACULTY_MARKS_SAVED', 'internal_marks', `${studentId}:${course.id}`, `${assessmentName}: ${obtainedNum}/${maxNum}`);
  res.json({ message: 'Internal marks recorded successfully.' });
});

portalRouter.get('/faculty/timetable', requireRole('faculty'), (req: AuthenticatedRequest, res) => {
  const fac = getFacultyProfile(req.user!.id);
  if (!fac) {
    res.status(404).json({ error: 'Faculty profile not found.' });
    return;
  }
  const slots = db
    .prepare(
      `SELECT t.*, c.code AS course_code, c.name AS course_name, d.code AS department_code
       FROM timetable t
       JOIN courses c ON t.course_id = c.id
       JOIN departments d ON t.department_id = d.id
       WHERE t.faculty_id = ?
       ORDER BY CASE t.day_of_week
         WHEN 'Monday' THEN 1 WHEN 'Tuesday' THEN 2 WHEN 'Wednesday' THEN 3
         WHEN 'Thursday' THEN 4 WHEN 'Friday' THEN 5 ELSE 6 END, t.start_time ASC`
    )
    .all(fac.id);
  res.json({ timetable: slots });
});

// ================= STUDENT ROUTES =================
function getStudentProfile(userId: number) {
  return db
    .prepare(
      `SELECT s.*, u.full_name, u.email, u.phone, u.username, d.code AS department_code, d.name AS department_name
       FROM students s
       JOIN users u ON s.user_id = u.id
       JOIN departments d ON s.department_id = d.id
       WHERE s.user_id = ?`
    )
    .get(userId) as (Record<string, unknown> & { id: number; department_id: number; semester: number; section: string }) | undefined;
}

portalRouter.get('/student/dashboard', requireRole('student'), (req: AuthenticatedRequest, res) => {
  const stu = getStudentProfile(req.user!.id);
  if (!stu) {
    res.status(404).json({ error: 'Student profile not found.' });
    return;
  }

  const attSummary = db
    .prepare(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN status IN ('Present','Late') THEN 1 ELSE 0 END) AS attended
       FROM attendance WHERE student_id = ?`
    )
    .get(stu.id) as { total: number; attended: number | null };

  const overallAttendancePct =
    attSummary.total > 0 ? Number((((attSummary.attended || 0) / attSummary.total) * 100).toFixed(1)) : 100;

  const totalSubjects = (
    db.prepare(`SELECT COUNT(*) AS count FROM student_enrollments WHERE student_id = ?`).get(stu.id) as { count: number }
  ).count;

  const marksAgg = db
    .prepare(`SELECT SUM(marks_obtained) AS obtained, SUM(max_marks) AS totalMax FROM internal_marks WHERE student_id = ?`)
    .get(stu.id) as { obtained: number | null; totalMax: number | null };

  const marksAveragePct =
    marksAgg.totalMax && marksAgg.totalMax > 0
      ? Number((((marksAgg.obtained || 0) / marksAgg.totalMax) * 100).toFixed(1))
      : 0;

  const upcomingClasses = db
    .prepare(
      `SELECT t.*, c.code AS course_code, c.name AS course_name, u.full_name AS faculty_name
       FROM timetable t
       JOIN courses c ON t.course_id = c.id
       JOIN faculty f ON t.faculty_id = f.id
       JOIN users u ON f.user_id = u.id
       WHERE t.department_id = ? AND t.semester = ? AND t.section = ?
       ORDER BY CASE t.day_of_week
         WHEN 'Monday' THEN 1 WHEN 'Tuesday' THEN 2 WHEN 'Wednesday' THEN 3
         WHEN 'Thursday' THEN 4 WHEN 'Friday' THEN 5 ELSE 6 END, t.start_time ASC
       LIMIT 6`
    )
    .all(stu.department_id, stu.semester, stu.section);

  res.json({
    profile: stu,
    metrics: {
      overallAttendancePct,
      totalSubjects,
      marksAveragePct,
      upcomingClassesCount: upcomingClasses.length,
    },
    upcomingClasses,
  });
});

portalRouter.get('/student/profile', requireRole('student'), (req: AuthenticatedRequest, res) => {
  const stu = getStudentProfile(req.user!.id);
  if (!stu) {
    res.status(404).json({ error: 'Student profile not found.' });
    return;
  }
  res.json({ profile: stu });
});

portalRouter.get('/student/attendance', requireRole('student'), (req: AuthenticatedRequest, res) => {
  const stu = getStudentProfile(req.user!.id);
  if (!stu) {
    res.status(404).json({ error: 'Student profile not found.' });
    return;
  }

  const subjects = db
    .prepare(
      `SELECT c.id AS course_id, c.code AS course_code, c.name AS course_name,
              COUNT(a.id) AS total_classes,
              SUM(CASE WHEN a.status IN ('Present','Late') THEN 1 ELSE 0 END) AS attended_classes,
              SUM(CASE WHEN a.status = 'Absent' THEN 1 ELSE 0 END) AS absent_classes,
              COALESCE(ROUND(100.0 * SUM(CASE WHEN a.status IN ('Present','Late') THEN 1 ELSE 0 END) / NULLIF(COUNT(a.id), 0), 1), 100.0) AS percentage
       FROM student_enrollments se
       JOIN courses c ON se.course_id = c.id
       LEFT JOIN attendance a ON a.student_id = se.student_id AND a.course_id = c.id
       WHERE se.student_id = ?
       GROUP BY c.id
       ORDER BY c.code ASC`
    )
    .all(stu.id);

  res.json({ subjects });
});

portalRouter.get('/student/marks', requireRole('student'), (req: AuthenticatedRequest, res) => {
  const stu = getStudentProfile(req.user!.id);
  if (!stu) {
    res.status(404).json({ error: 'Student profile not found.' });
    return;
  }

  const marks = db
    .prepare(
      `SELECT m.*, c.code AS course_code, c.name AS course_name
       FROM internal_marks m
       JOIN courses c ON m.course_id = c.id
       WHERE m.student_id = ?
       ORDER BY c.code ASC, m.assessment_name ASC`
    )
    .all(stu.id);

  const subjectAverages = db
    .prepare(
      `SELECT c.code AS course_code, c.name AS course_name,
              SUM(m.marks_obtained) AS obtained, SUM(m.max_marks) AS max_marks,
              ROUND(100.0 * SUM(m.marks_obtained) / NULLIF(SUM(m.max_marks), 0), 1) AS percentage
       FROM internal_marks m
       JOIN courses c ON m.course_id = c.id
       WHERE m.student_id = ?
       GROUP BY c.id
       ORDER BY c.code ASC`
    )
    .all(stu.id);

  res.json({ marks, subjectAverages });
});

portalRouter.get('/student/timetable', requireRole('student'), (req: AuthenticatedRequest, res) => {
  const stu = getStudentProfile(req.user!.id);
  if (!stu) {
    res.status(404).json({ error: 'Student profile not found.' });
    return;
  }

  const timetable = db
    .prepare(
      `SELECT t.*, c.code AS course_code, c.name AS course_name, u.full_name AS faculty_name
       FROM timetable t
       JOIN courses c ON t.course_id = c.id
       JOIN faculty f ON t.faculty_id = f.id
       JOIN users u ON f.user_id = u.id
       WHERE t.department_id = ? AND t.semester = ? AND t.section = ?
       ORDER BY CASE t.day_of_week
         WHEN 'Monday' THEN 1 WHEN 'Tuesday' THEN 2 WHEN 'Wednesday' THEN 3
         WHEN 'Thursday' THEN 4 WHEN 'Friday' THEN 5 ELSE 6 END, t.start_time ASC`
    )
    .all(stu.department_id, stu.semester, stu.section);

  res.json({ timetable });
});
