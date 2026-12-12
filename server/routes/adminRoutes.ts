import { Router } from 'express';
import { hashPassword, requireAuth, requireRole, type AuthenticatedRequest } from '../auth.ts';
import { createNotification, db, logAudit } from '../db.ts';

export const adminRouter = Router();
adminRouter.use('/admin', requireAuth, requireRole('admin'));

adminRouter.get('/admin/overview', (_req, res) => {
  const totalUsers = (db.prepare(`SELECT COUNT(*) AS count FROM users`).get() as { count: number }).count;
  const totalStudents = (db.prepare(`SELECT COUNT(*) AS count FROM students`).get() as { count: number }).count;
  const totalFaculty = (db.prepare(`SELECT COUNT(*) AS count FROM faculty`).get() as { count: number }).count;
  const totalAdmissions = (db.prepare(`SELECT COUNT(*) AS count FROM admission_applications`).get() as { count: number }).count;
  const pendingAdmissions = (
    db
      .prepare(`SELECT COUNT(*) AS count FROM admission_applications WHERE status IN ('Submitted', 'Under Review', 'Waitlisted')`)
      .get() as { count: number }
  ).count;
  const approvedAdmissions = (
    db.prepare(`SELECT COUNT(*) AS count FROM admission_applications WHERE status = 'Approved'`).get() as { count: number }
  ).count;
  const rejectedAdmissions = (
    db.prepare(`SELECT COUNT(*) AS count FROM admission_applications WHERE status = 'Rejected'`).get() as { count: number }
  ).count;
  const totalDepartments = (db.prepare(`SELECT COUNT(*) AS count FROM departments`).get() as { count: number }).count;

  const monthlyAdmissions = db
    .prepare(
      `SELECT strftime('%Y-%m', created_at) AS month,
              COUNT(*) AS applications,
              SUM(CASE WHEN status = 'Approved' THEN 1 ELSE 0 END) AS approved
       FROM admission_applications
       GROUP BY strftime('%Y-%m', created_at)
       ORDER BY month ASC`
    )
    .all();

  const departmentStudents = db
    .prepare(
      `SELECT d.code AS department, d.name AS fullName, COUNT(s.id) AS students
       FROM departments d
       LEFT JOIN students s ON s.department_id = d.id
       GROUP BY d.id
       ORDER BY students DESC`
    )
    .all();

  const registrationTrends = db
    .prepare(
      `SELECT strftime('%Y-%m', created_at) AS month,
              SUM(CASE WHEN role = 'student' THEN 1 ELSE 0 END) AS students,
              SUM(CASE WHEN role = 'faculty' THEN 1 ELSE 0 END) AS faculty
       FROM users
       GROUP BY strftime('%Y-%m', created_at)
       ORDER BY month ASC`
    )
    .all();

  const admissionStatusDistribution = db
    .prepare(
      `SELECT status AS name, COUNT(*) AS value
       FROM admission_applications
       GROUP BY status`
    )
    .all();

  res.json({
    metrics: {
      totalUsers,
      totalStudents,
      totalFaculty,
      totalAdmissions,
      pendingAdmissions,
      approvedAdmissions,
      rejectedAdmissions,
      totalDepartments,
    },
    charts: {
      monthlyAdmissions,
      departmentStudents,
      registrationTrends,
      admissionStatusDistribution,
    },
  });
});

// User Management
adminRouter.get('/admin/users', (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const role = typeof req.query.role === 'string' ? req.query.role.trim() : '';
  const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';

  let sql = `
    SELECT u.id, u.full_name, u.username, u.email, u.phone, u.role, u.department_id, u.status,
           u.created_at, u.last_login_at, d.code AS department_code, d.name AS department_name,
           f.employee_id, f.designation, f.approval_status,
           s.registration_number, s.year_of_study, s.semester, s.section
    FROM users u
    LEFT JOIN departments d ON u.department_id = d.id
    LEFT JOIN faculty f ON f.user_id = u.id
    LEFT JOIN students s ON s.user_id = u.id
    WHERE 1=1
  `;
  const params: unknown[] = [];

  if (search) {
    sql += ` AND (LOWER(u.full_name) LIKE ? OR LOWER(u.email) LIKE ? OR LOWER(u.username) LIKE ?)`;
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (role && role !== 'all') {
    sql += ` AND u.role = ?`;
    params.push(role);
  }
  if (status && status !== 'all') {
    sql += ` AND u.status = ?`;
    params.push(status);
  }

  sql += ` ORDER BY u.created_at DESC, u.id DESC`;
  const users = db.prepare(sql).all(...params);
  res.json({ users });
});

adminRouter.get('/admin/users/:id', (req, res) => {
  const id = Number(req.params.id);
  const user = db
    .prepare(
      `SELECT u.id, u.full_name, u.username, u.email, u.phone, u.role, u.department_id, u.status,
              u.created_at, u.updated_at, u.last_login_at, d.code AS department_code, d.name AS department_name
       FROM users u
       LEFT JOIN departments d ON u.department_id = d.id
       WHERE u.id = ?`
    )
    .get(id);

  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  const studentProfile = db.prepare(`SELECT * FROM students WHERE user_id = ?`).get(id);
  const facultyProfile = db.prepare(`SELECT * FROM faculty WHERE user_id = ?`).get(id);
  const history = db
    .prepare(
      `SELECT a.*, actor.full_name AS actor_name
       FROM audit_logs a
       LEFT JOIN users actor ON a.actor_user_id = actor.id
       WHERE (a.entity_type IN ('user', 'student', 'faculty') AND (a.entity_id = ? OR a.actor_user_id = ?))
       ORDER BY a.created_at DESC LIMIT 15`
    )
    .all(String(id), id);

  res.json({ user, studentProfile, facultyProfile, history });
});

adminRouter.patch('/admin/users/:id', (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const { fullName, email, phone, role, departmentId, status } = req.body ?? {};

  const existing = db.prepare(`SELECT * FROM users WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  if (id === req.user!.id && status && status !== 'active') {
    res.status(400).json({ error: 'You cannot deactivate your own Admin account.' });
    return;
  }
  if (id === req.user!.id && role && role !== 'admin') {
    res.status(400).json({ error: 'You cannot demote your own Admin role.' });
    return;
  }

  const nextEmail = typeof email === 'string' && email.trim() ? email.trim().toLowerCase() : String(existing.email);
  const dupEmail = db.prepare(`SELECT id FROM users WHERE LOWER(email) = ? AND id != ?`).get(nextEmail, id);
  if (dupEmail) {
    res.status(409).json({ error: 'Another user already uses this email address.' });
    return;
  }

  const validRoles = ['admin', 'faculty', 'student'];
  const validStatuses = ['active', 'pending', 'inactive', 'rejected'];
  const nextRole = validRoles.includes(role) ? role : String(existing.role);
  const nextStatus = validStatuses.includes(status) ? status : String(existing.status);
  const nextDept = departmentId !== undefined ? (departmentId ? Number(departmentId) : null) : existing.department_id;

  db.prepare(
    `UPDATE users SET full_name = ?, email = ?, phone = ?, role = ?, department_id = ?, status = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(
    typeof fullName === 'string' && fullName.trim() ? fullName.trim() : existing.full_name,
    nextEmail,
    typeof phone === 'string' && phone.trim() ? phone.trim() : existing.phone,
    nextRole,
    nextDept,
    nextStatus,
    id
  );

  if (nextRole === 'faculty' && nextStatus === 'active') {
    db.prepare(`UPDATE faculty SET approval_status = 'approved' WHERE user_id = ?`).run(id);
  }

  logAudit(req.user!.id, 'USER_UPDATED', 'user', id, `Role: ${nextRole}, Status: ${nextStatus}`);
  res.json({ message: 'User account updated successfully.' });
});

adminRouter.post('/admin/users/:id/approve-faculty', (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const { decision } = req.body ?? {};
  const approve = decision !== 'reject';

  const user = db.prepare(`SELECT id, full_name, role FROM users WHERE id = ?`).get(id) as
    | { id: number; full_name: string; role: string }
    | undefined;
  if (!user || user.role !== 'faculty') {
    res.status(404).json({ error: 'Faculty account not found.' });
    return;
  }

  db.prepare(`UPDATE users SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(
    approve ? 'active' : 'rejected',
    id
  );
  db.prepare(`UPDATE faculty SET approval_status = ? WHERE user_id = ?`).run(
    approve ? 'approved' : 'rejected',
    id
  );

  createNotification(
    id,
    approve ? 'Faculty Account Approved' : 'Faculty Registration Declined',
    approve
      ? 'Your faculty registration has been approved by the Administrator. You can now access the Faculty Dashboard.'
      : 'Your faculty registration request was declined by the Administrator.',
    approve ? 'success' : 'warning'
  );

  logAudit(req.user!.id, approve ? 'FACULTY_APPROVED' : 'FACULTY_REJECTED', 'faculty', id, user.full_name);
  res.json({ message: approve ? `${user.full_name} approved and activated.` : `${user.full_name} rejected.` });
});

adminRouter.post('/admin/users/:id/reset-password', (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const { newPassword } = req.body ?? {};
  if (typeof newPassword !== 'string' || newPassword.length < 8) {
    res.status(400).json({ error: 'New password must be at least 8 characters.' });
    return;
  }

  const user = db.prepare(`SELECT id, full_name FROM users WHERE id = ?`).get(id) as { id: number; full_name: string } | undefined;
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  db.prepare(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`).run(
    hashPassword(newPassword),
    id
  );
  createNotification(id, 'Account Password Reset', 'Your account password was reset by an Administrator.', 'info');
  logAudit(req.user!.id, 'ADMIN_RESET_USER_PASSWORD', 'user', id, `Reset password for ${user.full_name}`);
  res.json({ message: `Password reset securely for ${user.full_name}.` });
});

adminRouter.delete('/admin/users/:id', (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  if (id === req.user!.id) {
    res.status(400).json({ error: 'You cannot delete your own active Admin account.' });
    return;
  }

  const existing = db.prepare(`SELECT id, full_name, email FROM users WHERE id = ?`).get(id) as
    | { id: number; full_name: string; email: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  db.prepare(`DELETE FROM users WHERE id = ?`).run(id);
  logAudit(req.user!.id, 'USER_DELETED', 'user', id, `Deleted ${existing.full_name} (${existing.email})`);
  res.json({ message: `Deleted account ${existing.full_name}.` });
});

// Student Management
adminRouter.get('/admin/students', (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const departmentId = req.query.departmentId ? Number(req.query.departmentId) : null;

  let sql = `
    SELECT s.*, u.full_name, u.email, u.phone, u.status AS account_status,
           d.code AS department_code, d.name AS department_name,
           ROUND(
             100.0 * COALESCE((SELECT SUM(CASE WHEN a.status IN ('Present','Late') THEN 1 ELSE 0 END) FROM attendance a WHERE a.student_id = s.id), 0)
             / NULLIF((SELECT COUNT(*) FROM attendance a WHERE a.student_id = s.id), 0),
             1
           ) AS attendance_pct
    FROM students s
    JOIN users u ON s.user_id = u.id
    JOIN departments d ON s.department_id = d.id
    WHERE 1=1
  `;
  const params: unknown[] = [];

  if (search) {
    sql += ` AND (LOWER(u.full_name) LIKE ? OR LOWER(s.registration_number) LIKE ? OR LOWER(u.email) LIKE ?)`;
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (departmentId) {
    sql += ` AND s.department_id = ?`;
    params.push(departmentId);
  }
  sql += ` ORDER BY s.registration_number ASC`;

  const students = db.prepare(sql).all(...params);
  res.json({ students });
});

adminRouter.patch('/admin/students/:id', (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const { departmentId, yearOfStudy, semester, section, status, guardianName, guardianPhone } = req.body ?? {};
  const existing = db.prepare(`SELECT * FROM students WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }

  db.prepare(
    `UPDATE students SET department_id = ?, year_of_study = ?, semester = ?, section = ?, status = ?, guardian_name = ?, guardian_phone = ? WHERE id = ?`
  ).run(
    departmentId ? Number(departmentId) : existing.department_id,
    yearOfStudy ? Number(yearOfStudy) : existing.year_of_study,
    semester ? Number(semester) : existing.semester,
    section ? String(section).toUpperCase() : existing.section,
    status || existing.status,
    guardianName !== undefined ? String(guardianName) : existing.guardian_name,
    guardianPhone !== undefined ? String(guardianPhone) : existing.guardian_phone,
    id
  );
  logAudit(req.user!.id, 'STUDENT_UPDATED', 'student', id, 'Updated student academic record.');
  res.json({ message: 'Student details updated.' });
});

// Faculty Management
adminRouter.get('/admin/faculty', (_req, res) => {
  const faculty = db
    .prepare(
      `SELECT f.*, u.full_name, u.email, u.phone, u.status AS account_status,
              d.code AS department_code, d.name AS department_name,
              (SELECT COUNT(*) FROM courses c WHERE c.faculty_id = f.id) AS assigned_courses
       FROM faculty f
       JOIN users u ON f.user_id = u.id
       JOIN departments d ON f.department_id = d.id
       ORDER BY CASE WHEN f.approval_status = 'pending' THEN 0 ELSE 1 END, f.employee_id ASC`
    )
    .all();
  res.json({ faculty });
});

adminRouter.patch('/admin/faculty/:id', (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const { designation, departmentId, officeRoom, qualification } = req.body ?? {};
  const existing = db.prepare(`SELECT * FROM faculty WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Faculty record not found.' });
    return;
  }

  db.prepare(`UPDATE faculty SET designation = ?, department_id = ?, office_room = ?, qualification = ? WHERE id = ?`).run(
    designation || existing.designation,
    departmentId ? Number(departmentId) : existing.department_id,
    officeRoom || existing.office_room,
    qualification || existing.qualification,
    id
  );
  logAudit(req.user!.id, 'FACULTY_UPDATED', 'faculty', id, 'Updated faculty profile.');
  res.json({ message: 'Faculty record updated.' });
});

// Department Management
adminRouter.get('/admin/departments', (_req, res) => {
  const departments = db
    .prepare(
      `SELECT d.*,
              (SELECT COUNT(*) FROM students s WHERE s.department_id = d.id) AS student_count,
              (SELECT COUNT(*) FROM faculty f WHERE f.department_id = d.id AND f.approval_status = 'approved') AS faculty_count,
              (SELECT COUNT(*) FROM courses c WHERE c.department_id = d.id) AS course_count
       FROM departments d
       ORDER BY d.code ASC`
    )
    .all();
  res.json({ departments });
});

adminRouter.post('/admin/departments', (req: AuthenticatedRequest, res) => {
  const { code, name, headName, building, establishedYear } = req.body ?? {};
  if (!code || !name || !headName || !building) {
    res.status(400).json({ error: 'Department code, name, HOD, and building are required.' });
    return;
  }
  const cleanCode = String(code).trim().toUpperCase();
  if (db.prepare(`SELECT id FROM departments WHERE code = ? OR LOWER(name) = ?`).get(cleanCode, String(name).trim().toLowerCase())) {
    res.status(409).json({ error: 'Department code or name already exists.' });
    return;
  }

  const info = db
    .prepare(`INSERT INTO departments (code, name, head_name, building, established_year) VALUES (?, ?, ?, ?, ?)`)
    .run(cleanCode, String(name).trim(), String(headName).trim(), String(building).trim(), Number(establishedYear) || 2026);
  logAudit(req.user!.id, 'DEPARTMENT_CREATED', 'department', Number(info.lastInsertRowid), cleanCode);
  res.status(201).json({ message: 'Department created successfully.' });
});

adminRouter.delete('/admin/departments/:id', (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const hasStudents = db.prepare(`SELECT COUNT(*) AS count FROM students WHERE department_id = ?`).get(id) as { count: number };
  if (hasStudents.count > 0) {
    res.status(400).json({ error: 'Cannot delete department with enrolled students.' });
    return;
  }
  db.prepare(`DELETE FROM departments WHERE id = ?`).run(id);
  logAudit(req.user!.id, 'DEPARTMENT_DELETED', 'department', id, '');
  res.json({ message: 'Department deleted.' });
});

// Course Management
adminRouter.get('/admin/courses', (_req, res) => {
  const courses = db
    .prepare(
      `SELECT c.*, d.code AS department_code, d.name AS department_name,
              u.full_name AS faculty_name, f.employee_id AS faculty_employee_id,
              (SELECT COUNT(*) FROM student_enrollments se WHERE se.course_id = c.id) AS enrolled_count
       FROM courses c
       JOIN departments d ON c.department_id = d.id
       LEFT JOIN faculty f ON c.faculty_id = f.id
       LEFT JOIN users u ON f.user_id = u.id
       ORDER BY c.code ASC`
    )
    .all();
  res.json({ courses });
});

adminRouter.post('/admin/courses', (req: AuthenticatedRequest, res) => {
  const { departmentId, code, name, degree = 'B.Tech', semester, credits = 4, facultyId } = req.body ?? {};
  if (!departmentId || !code || !name || !semester) {
    res.status(400).json({ error: 'Department, course code, name, and semester are required.' });
    return;
  }
  const cleanCode = String(code).trim().toUpperCase();
  if (db.prepare(`SELECT id FROM courses WHERE code = ?`).get(cleanCode)) {
    res.status(409).json({ error: 'Course code already exists.' });
    return;
  }
  const info = db
    .prepare(`INSERT INTO courses (department_id, code, name, degree, semester, credits, faculty_id) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(Number(departmentId), cleanCode, String(name).trim(), String(degree), Number(semester), Number(credits), facultyId ? Number(facultyId) : null);
  logAudit(req.user!.id, 'COURSE_CREATED', 'course', Number(info.lastInsertRowid), cleanCode);
  res.status(201).json({ message: 'Course added successfully.' });
});

adminRouter.patch('/admin/courses/:id', (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const { facultyId, credits, semester, name } = req.body ?? {};
  const existing = db.prepare(`SELECT * FROM courses WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Course not found.' });
    return;
  }
  db.prepare(`UPDATE courses SET faculty_id = ?, credits = ?, semester = ?, name = ? WHERE id = ?`).run(
    facultyId !== undefined ? (facultyId ? Number(facultyId) : null) : existing.faculty_id,
    credits ? Number(credits) : existing.credits,
    semester ? Number(semester) : existing.semester,
    name ? String(name).trim() : existing.name,
    id
  );
  logAudit(req.user!.id, 'COURSE_UPDATED', 'course', id, 'Updated course assignment.');
  res.json({ message: 'Course updated.' });
});

adminRouter.delete('/admin/courses/:id', (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  db.prepare(`DELETE FROM courses WHERE id = ?`).run(id);
  logAudit(req.user!.id, 'COURSE_DELETED', 'course', id, '');
  res.json({ message: 'Course removed.' });
});

// Admin Attendance & Marks
adminRouter.get('/admin/attendance', (req, res) => {
  const courseId = req.query.courseId ? Number(req.query.courseId) : null;
  const date = typeof req.query.date === 'string' ? req.query.date : '';
  let sql = `
    SELECT a.*, s.registration_number, u.full_name AS student_name,
           c.code AS course_code, c.name AS course_name, fu.full_name AS faculty_name
    FROM attendance a
    JOIN students s ON a.student_id = s.id
    JOIN users u ON s.user_id = u.id
    JOIN courses c ON a.course_id = c.id
    JOIN faculty f ON a.faculty_id = f.id
    JOIN users fu ON f.user_id = fu.id
    WHERE 1=1
  `;
  const params: unknown[] = [];
  if (courseId) {
    sql += ` AND a.course_id = ?`;
    params.push(courseId);
  }
  if (date) {
    sql += ` AND a.attendance_date = ?`;
    params.push(date);
  }
  sql += ` ORDER BY a.attendance_date DESC, s.registration_number ASC LIMIT 200`;
  res.json({ records: db.prepare(sql).all(...params) });
});

adminRouter.post('/admin/attendance', (req: AuthenticatedRequest, res) => {
  const { courseId, attendanceDate, entries } = req.body ?? {};
  if (!courseId || !attendanceDate || !Array.isArray(entries)) {
    res.status(400).json({ error: 'Course, date, and attendance entries are required.' });
    return;
  }
  const course = db.prepare(`SELECT faculty_id FROM courses WHERE id = ?`).get(Number(courseId)) as
    | { faculty_id: number | null }
    | undefined;
  const fallbackFaculty = db.prepare(`SELECT id FROM faculty LIMIT 1`).get() as { id: number } | undefined;
  const facultyId = course?.faculty_id || fallbackFaculty?.id;
  if (!facultyId) {
    res.status(400).json({ error: 'Course has no faculty reference.' });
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
      upsert.run(Number(item.studentId), Number(courseId), facultyId, String(attendanceDate), item.status, item.remarks || '');
    }
  });
  tx();
  logAudit(req.user!.id, 'ADMIN_ATTENDANCE_SAVED', 'attendance', Number(courseId), `Date: ${attendanceDate}`);
  res.json({ message: 'Attendance records saved.' });
});

adminRouter.get('/admin/marks', (req, res) => {
  const courseId = req.query.courseId ? Number(req.query.courseId) : null;
  let sql = `
    SELECT m.*, s.registration_number, u.full_name AS student_name,
           c.code AS course_code, c.name AS course_name
    FROM internal_marks m
    JOIN students s ON m.student_id = s.id
    JOIN users u ON s.user_id = u.id
    JOIN courses c ON m.course_id = c.id
    WHERE 1=1
  `;
  const params: unknown[] = [];
  if (courseId) {
    sql += ` AND m.course_id = ?`;
    params.push(courseId);
  }
  sql += ` ORDER BY c.code ASC, s.registration_number ASC, m.assessment_name ASC LIMIT 300`;
  res.json({ marks: db.prepare(sql).all(...params) });
});

adminRouter.post('/admin/marks', (req: AuthenticatedRequest, res) => {
  const { studentId, courseId, assessmentName, maxMarks, marksObtained } = req.body ?? {};
  if (!studentId || !courseId || !assessmentName || maxMarks === undefined || marksObtained === undefined) {
    res.status(400).json({ error: 'All internal marks fields are required.' });
    return;
  }
  const course = db.prepare(`SELECT faculty_id FROM courses WHERE id = ?`).get(Number(courseId)) as
    | { faculty_id: number | null }
    | undefined;
  const fallbackFaculty = db.prepare(`SELECT id FROM faculty LIMIT 1`).get() as { id: number } | undefined;
  const facultyId = course?.faculty_id || fallbackFaculty?.id;
  if (!facultyId) {
    res.status(400).json({ error: 'No faculty reference found.' });
    return;
  }

  db.prepare(
    `INSERT INTO internal_marks (student_id, course_id, faculty_id, assessment_name, max_marks, marks_obtained)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(student_id, course_id, assessment_name)
     DO UPDATE SET max_marks = excluded.max_marks, marks_obtained = excluded.marks_obtained, updated_at = datetime('now')`
  ).run(Number(studentId), Number(courseId), facultyId, String(assessmentName), Number(maxMarks), Number(marksObtained));

  logAudit(req.user!.id, 'ADMIN_MARKS_SAVED', 'internal_marks', `${studentId}:${courseId}`, `${assessmentName}: ${marksObtained}/${maxMarks}`);
  res.json({ message: 'Internal marks saved.' });
});

// Timetable
adminRouter.get('/admin/timetable', (_req, res) => {
  const slots = db
    .prepare(
      `SELECT t.*, d.code AS department_code, c.code AS course_code, c.name AS course_name, u.full_name AS faculty_name
       FROM timetable t
       JOIN departments d ON t.department_id = d.id
       JOIN courses c ON t.course_id = c.id
       JOIN faculty f ON t.faculty_id = f.id
       JOIN users u ON f.user_id = u.id
       ORDER BY CASE t.day_of_week
         WHEN 'Monday' THEN 1 WHEN 'Tuesday' THEN 2 WHEN 'Wednesday' THEN 3
         WHEN 'Thursday' THEN 4 WHEN 'Friday' THEN 5 ELSE 6 END, t.start_time ASC`
    )
    .all();
  res.json({ timetable: slots });
});

adminRouter.post('/admin/timetable', (req: AuthenticatedRequest, res) => {
  const { departmentId, courseId, facultyId, dayOfWeek, startTime, endTime, roomNumber, semester, section } = req.body ?? {};
  if (!departmentId || !courseId || !facultyId || !dayOfWeek || !startTime || !endTime || !roomNumber || !semester) {
    res.status(400).json({ error: 'All timetable slot fields are required.' });
    return;
  }
  const info = db
    .prepare(
      `INSERT INTO timetable (department_id, course_id, faculty_id, day_of_week, start_time, end_time, room_number, semester, section)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(Number(departmentId), Number(courseId), Number(facultyId), String(dayOfWeek), String(startTime), String(endTime), String(roomNumber), Number(semester), String(section || 'A').toUpperCase());
  logAudit(req.user!.id, 'TIMETABLE_SLOT_CREATED', 'timetable', Number(info.lastInsertRowid), `${dayOfWeek} ${startTime}`);
  res.status(201).json({ message: 'Timetable slot added.' });
});

adminRouter.delete('/admin/timetable/:id', (req: AuthenticatedRequest, res) => {
  db.prepare(`DELETE FROM timetable WHERE id = ?`).run(Number(req.params.id));
  res.json({ message: 'Timetable slot deleted.' });
});

// Announcements
adminRouter.get('/admin/announcements', (_req, res) => {
  const announcements = db
    .prepare(
      `SELECT a.*, u.full_name AS author_name
       FROM announcements a
       JOIN users u ON a.author_id = u.id
       ORDER BY a.published_at DESC`
    )
    .all();
  res.json({ announcements });
});

adminRouter.post('/admin/announcements', (req: AuthenticatedRequest, res) => {
  const { title, content, category = 'Academic', targetRole = 'all', isImportant = false } = req.body ?? {};
  if (!title || !content) {
    res.status(400).json({ error: 'Announcement title and content are required.' });
    return;
  }

  const info = db
    .prepare(`INSERT INTO announcements (title, content, category, target_role, author_id, is_important) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(String(title).trim(), String(content).trim(), String(category), String(targetRole), req.user!.id, isImportant ? 1 : 0);

  // Notify targeted active users
  const targetUsers =
    targetRole === 'all'
      ? (db.prepare(`SELECT id FROM users WHERE status = 'active' AND id != ?`).all(req.user!.id) as Array<{ id: number }>)
      : (db.prepare(`SELECT id FROM users WHERE role = ? AND status = 'active'`).all(targetRole) as Array<{ id: number }>);

  for (const u of targetUsers) {
    createNotification(u.id, `Notice: ${String(title).trim()}`, String(content).trim().slice(0, 140), isImportant ? 'warning' : 'info');
  }

  logAudit(req.user!.id, 'ANNOUNCEMENT_PUBLISHED', 'announcement', Number(info.lastInsertRowid), String(title).trim());
  res.status(201).json({ message: 'Announcement published and notifications dispatched.' });
});

adminRouter.delete('/admin/announcements/:id', (req: AuthenticatedRequest, res) => {
  db.prepare(`DELETE FROM announcements WHERE id = ?`).run(Number(req.params.id));
  res.json({ message: 'Announcement deleted.' });
});

// Reports & Audit Logs
adminRouter.get('/admin/reports', (_req, res) => {
  const lowAttendance = db
    .prepare(
      `SELECT s.registration_number, u.full_name AS student_name, d.code AS department_code,
              c.code AS course_code, c.name AS course_name,
              COUNT(a.id) AS total_classes,
              SUM(CASE WHEN a.status IN ('Present','Late') THEN 1 ELSE 0 END) AS attended_classes,
              ROUND(100.0 * SUM(CASE WHEN a.status IN ('Present','Late') THEN 1 ELSE 0 END) / COUNT(a.id), 1) AS percentage
       FROM attendance a
       JOIN students s ON a.student_id = s.id
       JOIN users u ON s.user_id = u.id
       JOIN departments d ON s.department_id = d.id
       JOIN courses c ON a.course_id = c.id
       GROUP BY s.id, c.id
       HAVING percentage < 75
       ORDER BY percentage ASC`
    )
    .all();

  const departmentSummary = db
    .prepare(
      `SELECT d.code, d.name,
              COUNT(DISTINCT s.id) AS students,
              COUNT(DISTINCT f.id) AS faculty,
              COUNT(DISTINCT c.id) AS courses,
              (SELECT COUNT(*) FROM admission_applications aa WHERE aa.preferred_department_id = d.id) AS applications,
              (SELECT COUNT(*) FROM admission_applications aa WHERE aa.preferred_department_id = d.id AND aa.status = 'Approved') AS approved_admissions
       FROM departments d
       LEFT JOIN students s ON s.department_id = d.id
       LEFT JOIN faculty f ON f.department_id = d.id AND f.approval_status = 'approved'
       LEFT JOIN courses c ON c.department_id = d.id
       GROUP BY d.id
       ORDER BY d.code ASC`
    )
    .all();

  res.json({ lowAttendance, departmentSummary });
});

adminRouter.get('/admin/audit-logs', (_req, res) => {
  const logs = db
    .prepare(
      `SELECT l.*, u.full_name AS actor_name, u.role AS actor_role
       FROM audit_logs l
       LEFT JOIN users u ON l.actor_user_id = u.id
       ORDER BY l.created_at DESC, l.id DESC
       LIMIT 100`
    )
    .all();
  res.json({ logs });
});
