import crypto from 'crypto';
import { Router } from 'express';
import {
  clearRememberCookie,
  hashPassword,
  requireAuth,
  setRememberCookie,
  signAuthToken,
  verifyPassword,
  type AuthenticatedRequest,
  type AuthUser,
} from '../auth.ts';
import { createNotification, db, logAudit } from '../db.ts';

export const authRouter = Router();

authRouter.get('/public/departments', (_req, res) => {
  const rows = db
    .prepare(`SELECT id, code, name, head_name, building, established_year FROM departments ORDER BY name ASC`)
    .all();
  res.json({ departments: rows });
});

authRouter.post('/auth/login', (req, res) => {
  const { identifier, password, rememberMe } = req.body ?? {};
  if (typeof identifier !== 'string' || typeof password !== 'string' || !identifier.trim() || !password) {
    res.status(400).json({ error: 'Email or username and password are required.' });
    return;
  }

  const normalized = identifier.trim().toLowerCase();
  const userRow = db
    .prepare(
      `SELECT id, full_name, username, email, phone, password_hash, role, department_id, status
       FROM users
       WHERE LOWER(email) = ? OR LOWER(username) = ?`
    )
    .get(normalized, normalized) as (AuthUser & { password_hash: string }) | undefined;

  if (!userRow || !verifyPassword(password, userRow.password_hash)) {
    res.status(401).json({ error: 'Invalid credentials. Please verify your email/username and password.' });
    return;
  }

  if (userRow.status === 'pending') {
    res.status(403).json({
      error: 'Your account is pending Administrator approval. You will be notified once approved.',
    });
    return;
  }

  if (userRow.status !== 'active') {
    res.status(403).json({
      error: 'Your account is currently deactivated. Please contact the campus administrator.',
    });
    return;
  }

  const safeUser: AuthUser = {
    id: userRow.id,
    full_name: userRow.full_name,
    username: userRow.username,
    email: userRow.email,
    phone: userRow.phone,
    role: userRow.role,
    department_id: userRow.department_id,
    status: userRow.status,
  };

  db.prepare(`UPDATE users SET last_login_at = datetime('now') WHERE id = ?`).run(userRow.id);
  logAudit(userRow.id, 'USER_LOGIN', 'user', userRow.id, `Logged in as ${userRow.role}`);

  const token = signAuthToken(safeUser, rememberMe ? '7d' : '24h');
  if (rememberMe) {
    setRememberCookie(res, token);
  } else {
    clearRememberCookie(res);
  }

  res.json({ token, user: safeUser });
});

authRouter.post('/auth/logout', (req: AuthenticatedRequest, res) => {
  clearRememberCookie(res);
  res.json({ message: 'Signed out successfully.' });
});

authRouter.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const dept = user.department_id
    ? db.prepare(`SELECT id, code, name FROM departments WHERE id = ?`).get(user.department_id)
    : null;

  let profile: unknown = null;
  if (user.role === 'student') {
    profile = db
      .prepare(`SELECT * FROM students WHERE user_id = ?`)
      .get(user.id);
  } else if (user.role === 'faculty') {
    profile = db
      .prepare(`SELECT * FROM faculty WHERE user_id = ?`)
      .get(user.id);
  }

  const unreadCount = (
    db.prepare(`SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND is_read = 0`).get(user.id) as {
      count: number;
    }
  ).count;

  res.json({ user, department: dept, profile, unreadNotifications: unreadCount });
});

authRouter.post('/auth/change-password', requireAuth, (req: AuthenticatedRequest, res) => {
  const { currentPassword, newPassword } = req.body ?? {};
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || newPassword.length < 8) {
    res.status(400).json({ error: 'New password must be at least 8 characters long.' });
    return;
  }

  const row = db
    .prepare(`SELECT password_hash FROM users WHERE id = ?`)
    .get(req.user!.id) as { password_hash: string } | undefined;

  if (!row || !verifyPassword(currentPassword, row.password_hash)) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }

  db.prepare(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`).run(
    hashPassword(newPassword),
    req.user!.id
  );
  logAudit(req.user!.id, 'PASSWORD_CHANGED', 'user', req.user!.id, 'User updated password.');
  res.json({ message: 'Password updated successfully.' });
});

authRouter.post('/auth/register/student', (req, res) => {
  const {
    fullName,
    registrationNumber,
    applicationNumber,
    email,
    phone,
    password,
    confirmPassword,
    departmentId,
    yearOfStudy,
    semester,
    section,
  } = req.body ?? {};

  if (!fullName || !email || !phone || !password || !departmentId || !yearOfStudy || !semester || !section) {
    res.status(400).json({ error: 'All required student registration fields must be provided.' });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }
  if (String(password).length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters.' });
    return;
  }

  const cleanEmail = String(email).trim().toLowerCase();
  const cleanName = String(fullName).trim();
  const cleanPhone = String(phone).trim();
  const deptIdNum = Number(departmentId);
  const yearNum = Number(yearOfStudy);
  const semNum = Number(semester);
  const cleanSection = String(section).trim().toUpperCase().slice(0, 2) || 'A';

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }

  const dept = db.prepare(`SELECT id, code, name FROM departments WHERE id = ?`).get(deptIdNum) as
    | { id: number; code: string; name: string }
    | undefined;
  if (!dept) {
    res.status(400).json({ error: 'Selected department does not exist.' });
    return;
  }

  // Optional activation from approved admission application
  let approvedAppId: number | null = null;
  let preAssignedRegNo: string | null = null;
  if (applicationNumber && String(applicationNumber).trim()) {
    const appNo = String(applicationNumber).trim().toUpperCase();
    const appRow = db
      .prepare(`SELECT id, email, status, student_user_id, generated_reg_no FROM admission_applications WHERE application_number = ?`)
      .get(appNo) as
      | { id: number; email: string; status: string; student_user_id: number | null; generated_reg_no: string | null }
      | undefined;

    if (!appRow) {
      res.status(404).json({ error: 'Admission application number not found.' });
      return;
    }
    if (appRow.status !== 'Approved') {
      res.status(403).json({ error: `Admission application is currently "${appRow.status}". Only Approved applications can activate student accounts.` });
      return;
    }
    if (appRow.email.toLowerCase() !== cleanEmail) {
      res.status(400).json({ error: 'Email must match the email on your approved admission application.' });
      return;
    }
    if (appRow.student_user_id) {
      // Check if Admin already created a student account for this application -> allow activation by updating password if inactive or inform
      const existingLinkedUser = db
        .prepare(`SELECT id, status FROM users WHERE id = ?`)
        .get(appRow.student_user_id) as { id: number; status: string } | undefined;
      if (existingLinkedUser) {
        db.prepare(`UPDATE users SET password_hash = ?, status = 'active', phone = ?, updated_at = datetime('now') WHERE id = ?`).run(
          hashPassword(String(password)),
          cleanPhone,
          existingLinkedUser.id
        );
        createNotification(
          existingLinkedUser.id,
          'Student Account Activated',
          `Your student account (${appRow.generated_reg_no}) has been activated. Welcome to SMART CAMPUS!`,
          'success'
        );
        logAudit(existingLinkedUser.id, 'STUDENT_ACTIVATED', 'student', existingLinkedUser.id, `Activated via ${appNo}`);
        res.status(201).json({
          message: 'Approved admission account activated successfully! You can now sign in.',
          registrationNumber: appRow.generated_reg_no,
        });
        return;
      }
    }
    approvedAppId = appRow.id;
    preAssignedRegNo = appRow.generated_reg_no;
  }

  const existingEmail = db.prepare(`SELECT id FROM users WHERE LOWER(email) = ?`).get(cleanEmail);
  if (existingEmail) {
    res.status(409).json({ error: 'An account with this email address already exists.' });
    return;
  }

  const finalRegNo =
    preAssignedRegNo ||
    (registrationNumber && String(registrationNumber).trim()
      ? String(registrationNumber).trim().toUpperCase()
      : `SC2026${dept.code}${String(Math.floor(100 + Math.random() * 900))}`);

  const existingReg = db
    .prepare(`SELECT id FROM students WHERE LOWER(registration_number) = ?`)
    .get(finalRegNo.toLowerCase());
  if (existingReg) {
    res.status(409).json({ error: 'This registration number is already assigned to another student.' });
    return;
  }

  const baseUsername = cleanEmail.split('@')[0].replace(/[^a-z0-9._-]/g, '');
  let username = baseUsername;
  let suffix = 1;
  while (db.prepare(`SELECT id FROM users WHERE LOWER(username) = ?`).get(username.toLowerCase())) {
    username = `${baseUsername}${suffix++}`;
  }

  const createTx = db.transaction(() => {
    const userRes = db
      .prepare(
        `INSERT INTO users (full_name, username, email, phone, password_hash, role, department_id, status)
         VALUES (?, ?, ?, ?, ?, 'student', ?, 'active')`
      )
      .run(cleanName, username, cleanEmail, cleanPhone, hashPassword(String(password)), deptIdNum);
    const userId = Number(userRes.lastInsertRowid);

    const studentRes = db
      .prepare(
        `INSERT INTO students (user_id, registration_number, department_id, year_of_study, semester, section, admission_date, status)
         VALUES (?, ?, ?, ?, ?, ?, date('now'), 'active')`
      )
      .run(userId, finalRegNo, deptIdNum, yearNum, semNum, cleanSection);
    const studentId = Number(studentRes.lastInsertRowid);

    // Auto-enroll in department courses
    const courses = db
      .prepare(`SELECT id FROM courses WHERE department_id = ? LIMIT 4`)
      .all(deptIdNum) as Array<{ id: number }>;
    const insertEnroll = db.prepare(
      `INSERT OR IGNORE INTO student_enrollments (student_id, course_id, academic_year, semester) VALUES (?, ?, '2026-2027', ?)`
    );
    for (const c of courses) {
      insertEnroll.run(studentId, c.id, semNum);
    }

    if (approvedAppId) {
      db.prepare(
        `UPDATE admission_applications SET student_user_id = ?, generated_reg_no = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(userId, finalRegNo, approvedAppId);
    }

    createNotification(
      userId,
      'Welcome to SMART CAMPUS',
      `Your student account (${finalRegNo}) in ${dept.name} has been created.`,
      'success'
    );

    const admins = db.prepare(`SELECT id FROM users WHERE role = 'admin' AND status = 'active'`).all() as Array<{ id: number }>;
    for (const admin of admins) {
      createNotification(
        admin.id,
        'New Student Registered',
        `${cleanName} (${finalRegNo}) registered for ${dept.code} Year ${yearNum}.`,
        'info'
      );
    }

    logAudit(userId, 'STUDENT_REGISTERED', 'student', studentId, `Registered ${finalRegNo} (${cleanEmail})`);
    return { userId, finalRegNo };
  });

  const result = createTx();
  res.status(201).json({
    message: 'Student registration completed successfully. You may now sign in.',
    registrationNumber: result.finalRegNo,
  });
});

authRouter.post('/auth/register/faculty', (req, res) => {
  const { fullName, employeeId, email, phone, departmentId, designation, password, confirmPassword } = req.body ?? {};

  if (!fullName || !employeeId || !email || !phone || !departmentId || !designation || !password) {
    res.status(400).json({ error: 'All faculty registration fields are required.' });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }
  if (String(password).length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters.' });
    return;
  }

  const cleanEmail = String(email).trim().toLowerCase();
  const cleanEmpId = String(employeeId).trim().toUpperCase();
  const cleanName = String(fullName).trim();
  const cleanPhone = String(phone).trim();
  const deptIdNum = Number(departmentId);

  const dept = db.prepare(`SELECT id, code, name FROM departments WHERE id = ?`).get(deptIdNum) as
    | { id: number; code: string; name: string }
    | undefined;
  if (!dept) {
    res.status(400).json({ error: 'Selected department does not exist.' });
    return;
  }

  if (db.prepare(`SELECT id FROM users WHERE LOWER(email) = ?`).get(cleanEmail)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }
  if (db.prepare(`SELECT id FROM faculty WHERE LOWER(employee_id) = ?`).get(cleanEmpId.toLowerCase())) {
    res.status(409).json({ error: 'This Employee ID is already registered.' });
    return;
  }

  const baseUsername = cleanEmail.split('@')[0].replace(/[^a-z0-9._-]/g, '');
  let username = baseUsername;
  let suffix = 1;
  while (db.prepare(`SELECT id FROM users WHERE LOWER(username) = ?`).get(username.toLowerCase())) {
    username = `${baseUsername}${suffix++}`;
  }

  const tx = db.transaction(() => {
    const userRes = db
      .prepare(
        `INSERT INTO users (full_name, username, email, phone, password_hash, role, department_id, status)
         VALUES (?, ?, ?, ?, ?, 'faculty', ?, 'pending')`
      )
      .run(cleanName, username, cleanEmail, cleanPhone, hashPassword(String(password)), deptIdNum);
    const userId = Number(userRes.lastInsertRowid);

    const facRes = db
      .prepare(
        `INSERT INTO faculty (user_id, employee_id, department_id, designation, approval_status)
         VALUES (?, ?, ?, ?, 'pending')`
      )
      .run(userId, cleanEmpId, deptIdNum, String(designation).trim());

    const admins = db.prepare(`SELECT id FROM users WHERE role = 'admin' AND status = 'active'`).all() as Array<{ id: number }>;
    for (const admin of admins) {
      createNotification(
        admin.id,
        'Faculty Approval Required',
        `${cleanName} (${cleanEmpId}) applied for ${dept.code} faculty access.`,
        'approval'
      );
    }

    logAudit(userId, 'FACULTY_REGISTERED_PENDING', 'faculty', Number(facRes.lastInsertRowid), `${cleanEmpId} pending approval`);
  });

  tx();
  res.status(201).json({
    message: 'Faculty registration submitted. Your account requires Administrator approval before you can sign in.',
  });
});

authRouter.post('/auth/forgot-password', (req, res) => {
  const { email } = req.body ?? {};
  if (typeof email !== 'string' || !email.trim()) {
    res.status(400).json({ error: 'Email address is required.' });
    return;
  }

  const cleanEmail = email.trim().toLowerCase();
  const user = db.prepare(`SELECT id, full_name FROM users WHERE LOWER(email) = ?`).get(cleanEmail) as
    | { id: number; full_name: string }
    | undefined;

  if (!user) {
    res.json({
      message: 'If an account matches this email, a password reset code has been generated.',
    });
    return;
  }

  const rawToken = crypto.randomBytes(16).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();

  db.prepare(`UPDATE users SET reset_token_hash = ?, reset_token_expires = ? WHERE id = ?`).run(
    tokenHash,
    expiresAt,
    user.id
  );
  logAudit(user.id, 'PASSWORD_RESET_REQUESTED', 'user', user.id, 'Generated password reset token.');

  res.json({
    message: 'Password reset token generated. Enter this token on the Reset Password screen (valid 30 minutes).',
    demoResetToken: rawToken,
  });
});

authRouter.post('/auth/reset-password', (req, res) => {
  const { token, newPassword, confirmPassword } = req.body ?? {};
  if (typeof token !== 'string' || !token.trim() || typeof newPassword !== 'string') {
    res.status(400).json({ error: 'Reset token and new password are required.' });
    return;
  }
  if (newPassword !== confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }
  if (newPassword.length < 8) {
    res.status(400).json({ error: 'New password must be at least 8 characters.' });
    return;
  }

  const tokenHash = crypto.createHash('sha256').update(token.trim()).digest('hex');
  const user = db
    .prepare(`SELECT id, reset_token_expires FROM users WHERE reset_token_hash = ?`)
    .get(tokenHash) as { id: number; reset_token_expires: string | null } | undefined;

  if (!user || !user.reset_token_expires || new Date(user.reset_token_expires).getTime() < Date.now()) {
    res.status(400).json({ error: 'Reset token is invalid or has expired.' });
    return;
  }

  db.prepare(
    `UPDATE users SET password_hash = ?, reset_token_hash = NULL, reset_token_expires = NULL, updated_at = datetime('now') WHERE id = ?`
  ).run(hashPassword(newPassword), user.id);

  logAudit(user.id, 'PASSWORD_RESET_COMPLETED', 'user', user.id, 'Password reset via token.');
  res.json({ message: 'Your password has been reset successfully. You may now sign in.' });
});
