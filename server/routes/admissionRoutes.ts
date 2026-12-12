import crypto from 'crypto';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { Router } from 'express';
import { hashPassword, requireAuth, requireRole, type AuthenticatedRequest } from '../auth.ts';
import { createNotification, db, logAudit, UPLOAD_DIR } from '../db.ts';

export const admissionRouter = Router();

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
    filename: (_req, file, cb) => {
      const ext = EXT_BY_MIME[file.mimetype] || '.bin';
      cb(null, `adm_${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB max per file
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(new Error('Only JPG, PNG, WebP, or PDF documents up to 5MB are allowed.'));
      return;
    }
    cb(null, true);
  },
});

const uploadFields = upload.fields([
  { name: 'photo', maxCount: 1 },
  { name: 'sslc_marksheet', maxCount: 1 },
  { name: 'hsc_marksheet', maxCount: 1 },
  { name: 'transfer_certificate', maxCount: 1 },
  { name: 'other', maxCount: 1 },
]);

admissionRouter.post('/admissions/apply', (req, res) => {
  uploadFields(req, res, (err) => {
    if (err) {
      res.status(400).json({ error: err.message || 'Document upload failed.' });
      return;
    }

    const {
      fullName,
      dateOfBirth,
      gender,
      email,
      mobileNumber,
      address,
      parentName,
      parentPhone,
      sslcPercentage,
      hscPercentage,
      schoolName,
      boardOfEducation,
      passingYear,
      preferredDepartmentId,
      preferredCourse,
    } = req.body ?? {};

    if (
      !fullName ||
      !dateOfBirth ||
      !gender ||
      !email ||
      !mobileNumber ||
      !address ||
      !parentName ||
      !parentPhone ||
      !sslcPercentage ||
      !hscPercentage ||
      !schoolName ||
      !boardOfEducation ||
      !passingYear ||
      !preferredDepartmentId ||
      !preferredCourse
    ) {
      res.status(400).json({ error: 'Please complete all personal and academic details.' });
      return;
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const sslc = Number(sslcPercentage);
    const hsc = Number(hscPercentage);
    const deptId = Number(preferredDepartmentId);
    const passYr = Number(passingYear);

    if (Number.isNaN(sslc) || sslc < 0 || sslc > 100 || Number.isNaN(hsc) || hsc < 0 || hsc > 100) {
      res.status(400).json({ error: 'SSLC and HSC percentages must be between 0 and 100.' });
      return;
    }

    const dept = db.prepare(`SELECT id, code, name FROM departments WHERE id = ?`).get(deptId) as
      | { id: number; code: string; name: string }
      | undefined;
    if (!dept) {
      res.status(400).json({ error: 'Preferred department is invalid.' });
      return;
    }

    const files = (req.files as Record<string, Express.Multer.File[]>) || {};

    let appNumber = '';
    for (let i = 0; i < 8; i++) {
      const candidate = `ADM-2026-${Math.floor(2000 + Math.random() * 7999)}`;
      const exists = db
        .prepare(`SELECT id FROM admission_applications WHERE application_number = ?`)
        .get(candidate);
      if (!exists) {
        appNumber = candidate;
        break;
      }
    }
    if (!appNumber) {
      res.status(500).json({ error: 'Could not generate unique application number.' });
      return;
    }

    const tx = db.transaction(() => {
      const appRes = db
        .prepare(
          `INSERT INTO admission_applications (
            application_number, full_name, date_of_birth, gender, email, mobile_number, address,
            parent_name, parent_phone, sslc_percentage, hsc_percentage, school_name, board_of_education,
            passing_year, preferred_department_id, preferred_course, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Submitted')`
        )
        .run(
          appNumber,
          String(fullName).trim(),
          String(dateOfBirth).trim(),
          String(gender).trim(),
          cleanEmail,
          String(mobileNumber).trim(),
          String(address).trim(),
          String(parentName).trim(),
          String(parentPhone).trim(),
          sslc,
          hsc,
          String(schoolName).trim(),
          String(boardOfEducation).trim(),
          passYr,
          deptId,
          String(preferredCourse).trim()
        );
      const appId = Number(appRes.lastInsertRowid);

      const insertDoc = db.prepare(
        `INSERT INTO admission_documents (application_id, doc_type, original_filename, stored_filename, mime_type, file_size)
         VALUES (?, ?, ?, ?, ?, ?)`
      );

      for (const docType of ['photo', 'sslc_marksheet', 'hsc_marksheet', 'transfer_certificate', 'other'] as const) {
        const uploaded = files[docType]?.[0];
        if (uploaded) {
          insertDoc.run(
            appId,
            docType,
            uploaded.originalname,
            uploaded.filename,
            uploaded.mimetype,
            uploaded.size
          );
        }
      }

      const admins = db.prepare(`SELECT id FROM users WHERE role = 'admin' AND status = 'active'`).all() as Array<{ id: number }>;
      for (const admin of admins) {
        createNotification(
          admin.id,
          'New Admission Application',
          `${String(fullName).trim()} (${appNumber}) applied for ${dept.code}.`,
          'admission'
        );
      }

      logAudit(null, 'ADMISSION_SUBMITTED', 'admission', appNumber, `Applicant ${cleanEmail} for ${dept.code}`);
      return appId;
    });

    const applicationId = tx();
    res.status(201).json({
      message: 'Admission application submitted successfully.',
      applicationNumber: appNumber,
      applicationId,
      email: cleanEmail,
      department: dept.name,
    });
  });
});

admissionRouter.post('/admissions/track', (req, res) => {
  const { applicationNumber, email } = req.body ?? {};
  if (typeof applicationNumber !== 'string' || typeof email !== 'string' || !applicationNumber.trim() || !email.trim()) {
    res.status(400).json({ error: 'Application number and registered email are required.' });
    return;
  }

  const row = db
    .prepare(
      `SELECT a.*, d.code AS department_code, d.name AS department_name
       FROM admission_applications a
       JOIN departments d ON a.preferred_department_id = d.id
       WHERE UPPER(a.application_number) = ? AND LOWER(a.email) = ?`
    )
    .get(applicationNumber.trim().toUpperCase(), email.trim().toLowerCase()) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'No matching application found. Check your application number and email.' });
    return;
  }

  const docs = db
    .prepare(`SELECT id, doc_type, original_filename, mime_type, file_size, uploaded_at FROM admission_documents WHERE application_id = ?`)
    .all(row.id);

  res.json({ application: row, documents: docs });
});

// Admin-only routes below
admissionRouter.get('/admissions', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
  const departmentId = req.query.departmentId ? Number(req.query.departmentId) : null;

  let sql = `
    SELECT a.*, d.code AS department_code, d.name AS department_name
    FROM admission_applications a
    JOIN departments d ON a.preferred_department_id = d.id
    WHERE 1=1
  `;
  const params: unknown[] = [];

  if (search) {
    sql += ` AND (LOWER(a.application_number) LIKE ? OR LOWER(a.full_name) LIKE ? OR LOWER(a.email) LIKE ?)`;
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (status && status !== 'all') {
    sql += ` AND a.status = ?`;
    params.push(status);
  }
  if (departmentId) {
    sql += ` AND a.preferred_department_id = ?`;
    params.push(departmentId);
  }

  sql += ` ORDER BY a.created_at DESC, a.id DESC`;
  const applications = db.prepare(sql).all(...params);
  res.json({ applications });
});

admissionRouter.get('/admissions/export/csv', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare(
      `SELECT a.application_number, a.full_name, a.email, a.mobile_number, d.name AS department,
              a.preferred_course, a.sslc_percentage, a.hsc_percentage, a.status, a.generated_reg_no, a.created_at
       FROM admission_applications a
       JOIN departments d ON a.preferred_department_id = d.id
       ORDER BY a.created_at DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const headers = [
    'Application Number',
    'Applicant Name',
    'Email',
    'Phone',
    'Department',
    'Course',
    'SSLC %',
    'HSC %',
    'Status',
    'Generated Student Reg No',
    'Application Date',
  ];

  const escapeCsv = (val: unknown) => {
    const str = val === null || val === undefined ? '' : String(val);
    return `"${str.replace(/"/g, '""')}"`;
  };

  const lines = [
    headers.map(escapeCsv).join(','),
    ...rows.map((r) =>
      [
        r.application_number,
        r.full_name,
        r.email,
        r.mobile_number,
        r.department,
        r.preferred_course,
        r.sslc_percentage,
        r.hsc_percentage,
        r.status,
        r.generated_reg_no,
        r.created_at,
      ]
        .map(escapeCsv)
        .join(',')
    ),
  ];

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="smart_campus_admissions.csv"');
  res.send(lines.join('\r\n'));
});

admissionRouter.get('/admissions/:id', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const application = db
    .prepare(
      `SELECT a.*, d.code AS department_code, d.name AS department_name
       FROM admission_applications a
       JOIN departments d ON a.preferred_department_id = d.id
       WHERE a.id = ?`
    )
    .get(id);

  if (!application) {
    res.status(404).json({ error: 'Admission application not found.' });
    return;
  }

  const documents = db
    .prepare(`SELECT id, doc_type, original_filename, mime_type, file_size, uploaded_at FROM admission_documents WHERE application_id = ?`)
    .all(id);

  res.json({ application, documents });
});

admissionRouter.get('/admissions/documents/:docId', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res) => {
  const docId = Number(req.params.docId);
  const doc = db
    .prepare(`SELECT original_filename, stored_filename, mime_type FROM admission_documents WHERE id = ?`)
    .get(docId) as { original_filename: string; stored_filename: string; mime_type: string } | undefined;

  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }

  const resolvedPath = path.resolve(UPLOAD_DIR, doc.stored_filename);
  if (!resolvedPath.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
    res.status(404).json({ error: 'Document file missing on server.' });
    return;
  }

  res.setHeader('Content-Type', doc.mime_type);
  res.setHeader('Content-Disposition', `inline; filename="${doc.original_filename.replace(/[^a-zA-Z0-9._-]/g, '_')}"`);
  fs.createReadStream(resolvedPath).pipe(res);
});

admissionRouter.patch('/admissions/:id/status', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const { status, adminRemarks, rejectionReason } = req.body ?? {};
  const validStatuses = ['Submitted', 'Under Review', 'Approved', 'Rejected', 'Waitlisted'];

  if (!validStatuses.includes(status)) {
    res.status(400).json({ error: 'Invalid admission status.' });
    return;
  }

  const existing = db.prepare(`SELECT * FROM admission_applications WHERE id = ?`).get(id) as
    | Record<string, unknown>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Admission application not found.' });
    return;
  }

  db.prepare(
    `UPDATE admission_applications
     SET status = ?, admin_remarks = ?, rejection_reason = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    status,
    typeof adminRemarks === 'string' ? adminRemarks.trim() : existing.admin_remarks,
    status === 'Rejected' && typeof rejectionReason === 'string'
      ? rejectionReason.trim()
      : status !== 'Rejected'
      ? ''
      : existing.rejection_reason,
    id
  );

  logAudit(req.user!.id, 'ADMISSION_STATUS_UPDATED', 'admission', String(existing.application_number), `Status -> ${status}`);
  res.json({ message: `Application status updated to ${status}.` });
});

admissionRouter.post('/admissions/:id/create-student', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const { yearOfStudy = 1, semester = 1, section = 'A', initialPassword = 'Student@2026' } = req.body ?? {};

  const app = db
    .prepare(
      `SELECT a.*, d.code AS department_code, d.name AS department_name
       FROM admission_applications a
       JOIN departments d ON a.preferred_department_id = d.id
       WHERE a.id = ?`
    )
    .get(id) as Record<string, unknown> | undefined;

  if (!app) {
    res.status(404).json({ error: 'Application not found.' });
    return;
  }

  if (app.student_user_id) {
    res.status(409).json({
      error: `Student account already created (${app.generated_reg_no}). Duplicate student creation is prevented.`,
    });
    return;
  }

  const existingEmail = db
    .prepare(`SELECT id FROM users WHERE LOWER(email) = ?`)
    .get(String(app.email).toLowerCase());
  if (existingEmail) {
    res.status(409).json({ error: 'A user account with this applicant email already exists.' });
    return;
  }

  const deptCode = String(app.department_code);
  let regNo = '';
  for (let i = 0; i < 10; i++) {
    const candidate = `SC2026${deptCode}${String(Math.floor(100 + Math.random() * 899))}`;
    if (!db.prepare(`SELECT id FROM students WHERE registration_number = ?`).get(candidate)) {
      regNo = candidate;
      break;
    }
  }

  const baseUsername = String(app.email).split('@')[0].replace(/[^a-z0-9._-]/g, '');
  let username = baseUsername;
  let suffix = 1;
  while (db.prepare(`SELECT id FROM users WHERE LOWER(username) = ?`).get(username.toLowerCase())) {
    username = `${baseUsername}${suffix++}`;
  }

  const tx = db.transaction(() => {
    const userRes = db
      .prepare(
        `INSERT INTO users (full_name, username, email, phone, password_hash, role, department_id, status)
         VALUES (?, ?, ?, ?, ?, 'student', ?, 'active')`
      )
      .run(
        String(app.full_name),
        username,
        String(app.email).toLowerCase(),
        String(app.mobile_number),
        hashPassword(String(initialPassword)),
        Number(app.preferred_department_id)
      );
    const userId = Number(userRes.lastInsertRowid);

    const studentRes = db
      .prepare(
        `INSERT INTO students (
          user_id, registration_number, department_id, year_of_study, semester, section,
          admission_date, date_of_birth, gender, address, guardian_name, guardian_phone, status
        ) VALUES (?, ?, ?, ?, ?, ?, date('now'), ?, ?, ?, ?, ?, 'active')`
      )
      .run(
        userId,
        regNo,
        Number(app.preferred_department_id),
        Number(yearOfStudy),
        Number(semester),
        String(section).toUpperCase(),
        String(app.date_of_birth),
        String(app.gender),
        String(app.address),
        String(app.parent_name),
        String(app.parent_phone)
      );
    const studentId = Number(studentRes.lastInsertRowid);

    const courses = db
      .prepare(`SELECT id FROM courses WHERE department_id = ? LIMIT 4`)
      .all(Number(app.preferred_department_id)) as Array<{ id: number }>;
    const insertEnroll = db.prepare(
      `INSERT OR IGNORE INTO student_enrollments (student_id, course_id, academic_year, semester) VALUES (?, ?, '2026-2027', ?)`
    );
    for (const c of courses) {
      insertEnroll.run(studentId, c.id, Number(semester));
    }

    db.prepare(
      `UPDATE admission_applications
       SET status = 'Approved', student_user_id = ?, generated_reg_no = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(userId, regNo, id);

    createNotification(
      userId,
      'Admission Approved & Student Account Ready',
      `Congratulations! Your application ${app.application_number} is approved. Registration No: ${regNo}.`,
      'success'
    );

    logAudit(req.user!.id, 'STUDENT_CREATED_FROM_ADMISSION', 'student', studentId, `Created ${regNo} from ${app.application_number}`);
    return { userId, studentId, regNo };
  });

  const created = tx();
  res.status(201).json({
    message: `Student account created successfully (${created.regNo}).`,
    registrationNumber: created.regNo,
    email: app.email,
    initialPassword,
  });
});
