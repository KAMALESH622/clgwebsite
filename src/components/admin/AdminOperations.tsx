import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Trash2, Check, X, Megaphone, AlertTriangle, Download } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import type { AnnouncementItem, AuthUser, Department } from '../../types.ts';
import { StatusIndicator } from '../StatusIndicator.tsx';

export function AdminStudentManagement({
  departments,
  onToast,
}: {
  departments: Department[];
  onToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}) {
  const [students, setStudents] = useState<Array<Record<string, unknown>>>([]);
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');

  const load = () => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (deptFilter !== 'all') params.set('departmentId', deptFilter);
    apiRequest<{ students: Array<Record<string, unknown>> }>(`/api/admin/students?${params.toString()}`)
      .then((res) => setStudents(res.students))
      .catch((err) => onToast('error', 'Load Failed', err.message));
  };

  useEffect(() => {
    load();
  }, [deptFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F2557]">Student Management</h1>
        <p className="text-sm text-slate-600 mt-0.5">Browse enrolled students, registration numbers, department assignments, and attendance standing.</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
        >
          <option value="all">All Departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>{d.code} — {d.name}</option>
          ))}
        </select>

        <form onSubmit={(e) => { e.preventDefault(); load(); }} className="flex gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search reg no, name, email..."
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg w-64"
          />
          <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] rounded-lg">Search</button>
        </form>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Reg. Number</th>
                <th className="py-3 px-4">Student Name</th>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4">Year / Sem / Sec</th>
                <th className="py-3 px-4">Attendance</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {students.map((s) => {
                const pct = Number(s.attendance_pct ?? 100);
                return (
                  <tr key={String(s.id)} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#0F2557]">{String(s.registration_number)}</td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{String(s.full_name)}</p>
                      <p className="text-xs text-slate-500">{String(s.email)}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">{String(s.department_code)}</td>
                    <td className="py-3 px-4 text-xs text-slate-700 tabular-nums">
                      Yr {String(s.year_of_study)} · Sem {String(s.semester)} · Sec {String(s.section)}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold tabular-nums">
                      <span className={pct < 75 ? 'text-rose-600' : 'text-emerald-700'}>{pct}%</span>
                    </td>
                    <td className="py-3 px-4">
                      <StatusIndicator status={String(s.account_status)} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function AdminFacultyManagement({
  onToast,
}: {
  onToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}) {
  const [faculty, setFaculty] = useState<Array<Record<string, unknown>>>([]);

  const load = () => {
    apiRequest<{ faculty: Array<Record<string, unknown>> }>('/api/admin/faculty')
      .then((res) => setFaculty(res.faculty))
      .catch((err) => onToast('error', 'Load Failed', err.message));
  };

  useEffect(() => {
    load();
  }, []);

  const decide = async (userId: number, decision: 'approve' | 'reject') => {
    try {
      const res = await apiRequest<{ message: string }>(`/api/admin/users/${userId}/approve-faculty`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      onToast('success', decision === 'approve' ? 'Approved' : 'Declined', res.message);
      load();
    } catch (err) {
      onToast('error', 'Action Failed', err instanceof Error ? err.message : '');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F2557]">Faculty Management</h1>
        <p className="text-sm text-slate-600 mt-0.5">Manage teaching staff, assigned course counts, and pending faculty account approvals.</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Employee ID</th>
                <th className="py-3 px-4">Faculty Name</th>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4">Designation</th>
                <th className="py-3 px-4">Courses</th>
                <th className="py-3 px-4">Approval Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {faculty.map((f) => (
                <tr key={String(f.id)} className="hover:bg-slate-50/80">
                  <td className="py-3 px-4 font-mono text-xs font-semibold text-[#0F2557]">{String(f.employee_id)}</td>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-900">{String(f.full_name)}</p>
                    <p className="text-xs text-slate-500">{String(f.email)}</p>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700">{String(f.department_code)}</td>
                  <td className="py-3 px-4 text-xs text-slate-700">{String(f.designation)}</td>
                  <td className="py-3 px-4 text-xs font-semibold tabular-nums">{String(f.assigned_courses)}</td>
                  <td className="py-3 px-4">
                    <StatusIndicator status={String(f.approval_status)} />
                  </td>
                  <td className="py-3 px-4 text-right">
                    {f.approval_status === 'pending' ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => decide(Number(f.user_id), 'approve')}
                          className="px-2.5 py-1 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded inline-flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => decide(Number(f.user_id), 'reject')}
                          className="px-2.5 py-1 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded inline-flex items-center gap-1"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">Verified</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function AdminDepartmentManagement({
  onDepartmentsChanged,
  onToast,
}: {
  onDepartmentsChanged: () => void;
  onToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}) {
  const [depts, setDepts] = useState<Department[]>([]);
  const [form, setForm] = useState({ code: '', name: '', headName: '', building: '', establishedYear: '2026' });

  const load = () => {
    apiRequest<{ departments: Department[] }>('/api/admin/departments')
      .then((res) => setDepts(res.departments))
      .catch((err) => onToast('error', 'Load Failed', err.message));
  };

  useEffect(() => {
    load();
  }, []);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/departments', { method: 'POST', body: JSON.stringify(form) });
      onToast('success', 'Department Created', form.name);
      setForm({ code: '', name: '', headName: '', building: '', establishedYear: '2026' });
      load();
      onDepartmentsChanged();
    } catch (err) {
      onToast('error', 'Error', err instanceof Error ? err.message : '');
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiRequest(`/api/admin/departments/${id}`, { method: 'DELETE' });
      onToast('success', 'Department Removed');
      load();
      onDepartmentsChanged();
    } catch (err) {
      onToast('error', 'Cannot Delete', err instanceof Error ? err.message : '');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F2557]">Department Management</h1>
        <p className="text-sm text-slate-600 mt-0.5">Configure academic departments, Heads of Department, and campus buildings.</p>
      </div>

      <form onSubmit={handleAdd} className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Code</label>
          <input required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="IT" className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono" />
        </div>
        <div className="lg:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 mb-1">Department Name</label>
          <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Information Technology" className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">HOD Name</label>
          <input required value={form.headName} onChange={(e) => setForm({ ...form, headName: e.target.value })} placeholder="Dr. ..." className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Building</label>
          <input required value={form.building} onChange={(e) => setForm({ ...form, building: e.target.value })} placeholder="Block B" className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg" />
        </div>
        <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg inline-flex items-center justify-center gap-1.5">
          <Plus className="w-4 h-4" />
          <span>Add Dept</span>
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {depts.map((d) => (
          <div key={d.id} className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-mono font-bold text-[#1D4ED8]">{d.code} · Est. {d.established_year}</p>
              <h3 className="text-base font-bold text-[#0F2557] mt-0.5">{d.name}</h3>
              <p className="text-xs text-slate-600 mt-1">Head: {d.head_name} · {d.building}</p>
              <p className="text-xs text-slate-500 mt-2 tabular-nums">
                {d.student_count ?? 0} Students · {d.faculty_count ?? 0} Faculty · {d.course_count ?? 0} Courses
              </p>
            </div>
            <button type="button" onClick={() => handleDelete(d.id)} className="p-1.5 text-slate-400 hover:text-rose-600 rounded">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminCourseManagement({
  departments,
  onToast,
}: {
  departments: Department[];
  onToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}) {
  const [courses, setCourses] = useState<Array<Record<string, unknown>>>([]);
  const [faculty, setFaculty] = useState<Array<Record<string, unknown>>>([]);
  const [form, setForm] = useState({ departmentId: String(departments[0]?.id || 1), code: '', name: '', semester: '3', credits: '4', facultyId: '' });

  const load = () => {
    apiRequest<{ courses: Array<Record<string, unknown>> }>('/api/admin/courses').then((r) => setCourses(r.courses));
    apiRequest<{ faculty: Array<Record<string, unknown>> }>('/api/admin/faculty').then((r) => setFaculty(r.faculty));
  };

  useEffect(() => {
    load();
  }, []);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/courses', { method: 'POST', body: JSON.stringify(form) });
      onToast('success', 'Course Created', form.code);
      setForm({ ...form, code: '', name: '' });
      load();
    } catch (err) {
      onToast('error', 'Failed', err instanceof Error ? err.message : '');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F2557]">Course Management</h1>
        <p className="text-sm text-slate-600 mt-0.5">Add subjects, assign faculty instructors, and manage semester credits.</p>
      </div>

      <form onSubmit={handleAdd} className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Dept</label>
          <select value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })} className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white">
            {departments.map((d) => <option key={d.id} value={d.id}>{d.code}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Code</label>
          <input required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="CS401" className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono" />
        </div>
        <div className="lg:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 mb-1">Course Title</label>
          <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Cloud Architecture" className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Faculty</label>
          <select value={form.facultyId} onChange={(e) => setForm({ ...form, facultyId: e.target.value })} className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white">
            <option value="">Unassigned</option>
            {faculty.filter((f) => f.approval_status === 'approved').map((f) => (
              <option key={String(f.id)} value={String(f.id)}>{String(f.full_name)}</option>
            ))}
          </select>
        </div>
        <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg">Add Course</button>
      </form>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Code</th>
                <th className="py-3 px-4">Course Name</th>
                <th className="py-3 px-4">Dept</th>
                <th className="py-3 px-4">Sem / Credits</th>
                <th className="py-3 px-4">Assigned Faculty</th>
                <th className="py-3 px-4">Enrolled</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {courses.map((c) => (
                <tr key={String(c.id)} className="hover:bg-slate-50/80">
                  <td className="py-3 px-4 font-mono text-xs font-semibold text-[#0F2557]">{String(c.code)}</td>
                  <td className="py-3 px-4 font-medium text-slate-900">{String(c.name)}</td>
                  <td className="py-3 px-4 text-xs text-slate-700">{String(c.department_code)}</td>
                  <td className="py-3 px-4 text-xs tabular-nums text-slate-600">Sem {String(c.semester)} · {String(c.credits)} Cr</td>
                  <td className="py-3 px-4 text-xs text-slate-700">{c.faculty_name ? String(c.faculty_name) : 'Unassigned'}</td>
                  <td className="py-3 px-4 text-xs font-semibold tabular-nums">{String(c.enrolled_count)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function AdminAttendanceAndMarks({
  mode,
  onToast,
}: {
  mode: 'attendance' | 'marks';
  onToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}) {
  const [courses, setCourses] = useState<Array<Record<string, unknown>>>([]);
  const [selectedCourse, setSelectedCourse] = useState<string>('');
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);

  useEffect(() => {
    apiRequest<{ courses: Array<Record<string, unknown>> }>('/api/admin/courses').then((r) => {
      setCourses(r.courses);
      if (r.courses[0]) setSelectedCourse(String(r.courses[0].id));
    });
  }, []);

  useEffect(() => {
    if (!selectedCourse) return;
    if (mode === 'attendance') {
      apiRequest<{ records: Array<Record<string, unknown>> }>(`/api/admin/attendance?courseId=${selectedCourse}`)
        .then((r) => setRows(r.records))
        .catch((e) => onToast('error', 'Load Error', e.message));
    } else {
      apiRequest<{ marks: Array<Record<string, unknown>> }>(`/api/admin/marks?courseId=${selectedCourse}`)
        .then((r) => setRows(r.marks))
        .catch((e) => onToast('error', 'Load Error', e.message));
    }
  }, [selectedCourse, mode]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2557]">
            {mode === 'attendance' ? 'Attendance Management' : 'Internal Marks Registry'}
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            {mode === 'attendance'
              ? 'Audit daily attendance logs across all departments and subjects.'
              : 'Review internal assessment scores across CIA-1, CIA-2, and Assignments.'}
          </p>
        </div>

        <select
          value={selectedCourse}
          onChange={(e) => setSelectedCourse(e.target.value)}
          className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white"
        >
          {courses.map((c) => (
            <option key={String(c.id)} value={String(c.id)}>
              {String(c.code)} — {String(c.name)}
            </option>
          ))}
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Reg. Number</th>
                <th className="py-3 px-4">Student Name</th>
                <th className="py-3 px-4">Course</th>
                <th className="py-3 px-4">{mode === 'attendance' ? 'Date' : 'Assessment'}</th>
                <th className="py-3 px-4">{mode === 'attendance' ? 'Status' : 'Score'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">No records found for this course.</td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={String(r.id)} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#0F2557]">{String(r.registration_number)}</td>
                    <td className="py-3 px-4 text-slate-900 font-medium">{String(r.student_name)}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">{String(r.course_code)}</td>
                    <td className="py-3 px-4 text-xs tabular-nums text-slate-700">
                      {mode === 'attendance' ? String(r.attendance_date) : String(r.assessment_name)}
                    </td>
                    <td className="py-3 px-4">
                      {mode === 'attendance' ? (
                        <StatusIndicator status={String(r.status)} />
                      ) : (
                        <span className="font-mono text-xs font-semibold tabular-nums text-slate-900">
                          {String(r.marks_obtained)} / {String(r.max_marks)}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function AdminTimetableManagement({
  departments,
  onToast,
}: {
  departments: Department[];
  onToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}) {
  const [slots, setSlots] = useState<Array<Record<string, unknown>>>([]);
  const [courses, setCourses] = useState<Array<Record<string, unknown>>>([]);
  const [faculty, setFaculty] = useState<Array<Record<string, unknown>>>([]);
  const [form, setForm] = useState({
    departmentId: String(departments[0]?.id || 1),
    courseId: '',
    facultyId: '',
    dayOfWeek: 'Monday',
    startTime: '09:00',
    endTime: '10:00',
    roomNumber: 'LH-105',
    semester: '3',
    section: 'A',
  });

  const load = () => {
    apiRequest<{ timetable: Array<Record<string, unknown>> }>('/api/admin/timetable').then((r) => setSlots(r.timetable));
    apiRequest<{ courses: Array<Record<string, unknown>> }>('/api/admin/courses').then((r) => {
      setCourses(r.courses);
      if (r.courses[0]) setForm((p) => ({ ...p, courseId: String(r.courses[0].id) }));
    });
    apiRequest<{ faculty: Array<Record<string, unknown>> }>('/api/admin/faculty').then((r) => {
      setFaculty(r.faculty);
      if (r.faculty[0]) setForm((p) => ({ ...p, facultyId: String(r.faculty[0].id) }));
    });
  };

  useEffect(() => {
    load();
  }, []);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/timetable', { method: 'POST', body: JSON.stringify(form) });
      onToast('success', 'Timetable Updated');
      load();
    } catch (err) {
      onToast('error', 'Failed', err instanceof Error ? err.message : '');
    }
  };

  const handleDelete = async (id: number) => {
    await apiRequest(`/api/admin/timetable/${id}`, { method: 'DELETE' });
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F2557]">Academic Timetable</h1>
        <p className="text-sm text-slate-600 mt-0.5">Schedule weekly lecture slots, rooms, and assigned faculty.</p>
      </div>

      <form onSubmit={handleAdd} className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 items-end">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Dept</label>
          <select value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })} className="w-full px-2 py-2 text-xs border border-slate-300 rounded-lg bg-white">
            {departments.map((d) => <option key={d.id} value={d.id}>{d.code}</option>)}
          </select>
        </div>
        <div className="col-span-2">
          <label className="block text-xs font-semibold text-slate-700 mb-1">Course</label>
          <select value={form.courseId} onChange={(e) => setForm({ ...form, courseId: e.target.value })} className="w-full px-2 py-2 text-xs border border-slate-300 rounded-lg bg-white">
            {courses.map((c) => <option key={String(c.id)} value={String(c.id)}>{String(c.code)} — {String(c.name)}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Faculty</label>
          <select value={form.facultyId} onChange={(e) => setForm({ ...form, facultyId: e.target.value })} className="w-full px-2 py-2 text-xs border border-slate-300 rounded-lg bg-white">
            {faculty.map((f) => <option key={String(f.id)} value={String(f.id)}>{String(f.full_name)}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Day</label>
          <select value={form.dayOfWeek} onChange={(e) => setForm({ ...form, dayOfWeek: e.target.value })} className="w-full px-2 py-2 text-xs border border-slate-300 rounded-lg bg-white">
            {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Time</label>
          <input value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} className="w-full px-2 py-2 text-xs border border-slate-300 rounded-lg font-mono" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Room</label>
          <input value={form.roomNumber} onChange={(e) => setForm({ ...form, roomNumber: e.target.value })} className="w-full px-2 py-2 text-xs border border-slate-300 rounded-lg" />
        </div>
        <button type="submit" className="px-3 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg">Add Slot</button>
      </form>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Day</th>
                <th className="py-3 px-4">Timing</th>
                <th className="py-3 px-4">Course</th>
                <th className="py-3 px-4">Faculty</th>
                <th className="py-3 px-4">Dept / Sem / Sec</th>
                <th className="py-3 px-4">Room</th>
                <th className="py-3 px-4 text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {slots.map((t) => (
                <tr key={String(t.id)} className="hover:bg-slate-50/80">
                  <td className="py-3 px-4 font-semibold text-slate-900">{String(t.day_of_week)}</td>
                  <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-700">{String(t.start_time)} – {String(t.end_time)}</td>
                  <td className="py-3 px-4 text-xs">
                    <span className="font-mono font-semibold text-[#0F2557]">{String(t.course_code)}</span> · {String(t.course_name)}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700">{String(t.faculty_name)}</td>
                  <td className="py-3 px-4 text-xs text-slate-600">{String(t.department_code)} · Sem {String(t.semester)} · {String(t.section)}</td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-700">{String(t.room_number)}</td>
                  <td className="py-3 px-4 text-right">
                    <button type="button" onClick={() => handleDelete(Number(t.id))} className="p-1 text-slate-400 hover:text-rose-600">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function AdminAnnouncements({
  onToast,
}: {
  onToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}) {
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [form, setForm] = useState({ title: '', content: '', category: 'Academic', targetRole: 'all', isImportant: false });

  const load = () => {
    apiRequest<{ announcements: AnnouncementItem[] }>('/api/admin/announcements').then((r) => setAnnouncements(r.announcements));
  };

  useEffect(() => {
    load();
  }, []);

  const handlePublish = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ message: string }>('/api/admin/announcements', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      onToast('success', 'Published', res.message);
      setForm({ title: '', content: '', category: 'Academic', targetRole: 'all', isImportant: false });
      load();
    } catch (err) {
      onToast('error', 'Failed', err instanceof Error ? err.message : '');
    }
  };

  const handleDelete = async (id: number) => {
    await apiRequest(`/api/admin/announcements/${id}`, { method: 'DELETE' });
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F2557]">Announcements &amp; Notices</h1>
        <p className="text-sm text-slate-600 mt-0.5">Publish official college notices and push real-time notifications to students and faculty.</p>
      </div>

      <form onSubmit={handlePublish} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Notice Title *</label>
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Semester Practical Exam Schedule" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Audience</label>
              <select value={form.targetRole} onChange={(e) => setForm({ ...form, targetRole: e.target.value })} className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white">
                <option value="all">All Users</option>
                <option value="student">Students Only</option>
                <option value="faculty">Faculty Only</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white">
                <option value="Academic">Academic</option>
                <option value="Examinations">Examinations</option>
                <option value="Admissions">Admissions</option>
                <option value="Events">Events</option>
              </select>
            </div>
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Message Content *</label>
          <textarea required rows={3} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
        </div>
        <div className="flex items-center justify-between">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input type="checkbox" checked={form.isImportant} onChange={(e) => setForm({ ...form, isImportant: e.target.checked })} className="rounded border-slate-300 text-[#1D4ED8]" />
            <span>Mark as High-Priority Notice</span>
          </label>
          <button type="submit" className="px-5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg inline-flex items-center gap-2">
            <Megaphone className="w-4 h-4" />
            <span>Publish Notice</span>
          </button>
        </div>
      </form>

      <div className="space-y-3">
        {announcements.map((a) => (
          <div key={a.id} className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="font-semibold text-[#1D4ED8]">{a.category}</span>
                <span aria-hidden="true">·</span>
                <span className="capitalize">Audience: {a.target_role}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{a.published_at.slice(0, 10)}</span>
                {a.is_important === 1 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-rose-700 font-semibold inline-flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" /> Important
                    </span>
                  </>
                )}
              </div>
              <h3 className="text-base font-bold text-[#0F2557] mt-1">{a.title}</h3>
              <p className="text-sm text-slate-700 mt-1 leading-relaxed">{a.content}</p>
            </div>
            <button type="button" onClick={() => handleDelete(a.id)} className="p-1.5 text-slate-400 hover:text-rose-600">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminReports({
  onToast,
}: {
  onToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}) {
  const [data, setData] = useState<{
    lowAttendance: Array<Record<string, unknown>>;
    departmentSummary: Array<Record<string, unknown>>;
  } | null>(null);

  useEffect(() => {
    apiRequest<{
      lowAttendance: Array<Record<string, unknown>>;
      departmentSummary: Array<Record<string, unknown>>;
    }>('/api/admin/reports')
      .then(setData)
      .catch((e) => onToast('error', 'Load Failed', e.message));
  }, []);

  const exportDefaultersCsv = () => {
    if (!data) return;
    const headers = ['Reg No', 'Student', 'Dept', 'Course', 'Attended', 'Total', 'Percentage'];
    const lines = [
      headers.join(','),
      ...data.lowAttendance.map((r) =>
        [r.registration_number, r.student_name, r.department_code, r.course_code, r.attended_classes, r.total_classes, `${r.percentage}%`]
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(',')
      ),
    ];
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'attendance_below_75_report.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2557]">Institutional Reports</h1>
          <p className="text-sm text-slate-600 mt-0.5">Live department enrollment summaries and attendance shortfall reports (&lt;75%).</p>
        </div>
        <button type="button" onClick={exportDefaultersCsv} className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg inline-flex items-center gap-2">
          <Download className="w-4 h-4 text-[#1D4ED8]" />
          <span>Export Shortfall CSV</span>
        </button>
      </div>

      {data && (
        <>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-bold text-[#0F2557]">Department-Wise Academic &amp; Admission Summary</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Code</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4 text-right">Students</th>
                    <th className="py-3 px-4 text-right">Faculty</th>
                    <th className="py-3 px-4 text-right">Courses</th>
                    <th className="py-3 px-4 text-right">Applications</th>
                    <th className="py-3 px-4 text-right">Approved</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm tabular-nums">
                  {data.departmentSummary.map((d) => (
                    <tr key={String(d.code)}>
                      <td className="py-3 px-4 font-mono text-xs font-bold text-[#1D4ED8]">{String(d.code)}</td>
                      <td className="py-3 px-4 font-medium text-slate-900">{String(d.name)}</td>
                      <td className="py-3 px-4 text-right">{String(d.students)}</td>
                      <td className="py-3 px-4 text-right">{String(d.faculty)}</td>
                      <td className="py-3 px-4 text-right">{String(d.courses)}</td>
                      <td className="py-3 px-4 text-right">{String(d.applications)}</td>
                      <td className="py-3 px-4 text-right font-semibold text-emerald-700">{String(d.approved_admissions)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-bold text-rose-700">Students Below 75% Attendance Threshold</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Reg No</th>
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">Course</th>
                    <th className="py-3 px-4 text-right">Attended / Total</th>
                    <th className="py-3 px-4 text-right">Percentage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm tabular-nums">
                  {data.lowAttendance.map((r, i) => (
                    <tr key={i}>
                      <td className="py-3 px-4 font-mono text-xs font-semibold">{String(r.registration_number)}</td>
                      <td className="py-3 px-4 font-medium">{String(r.student_name)}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{String(r.course_code)} — {String(r.course_name)}</td>
                      <td className="py-3 px-4 text-right text-xs">{String(r.attended_classes)} / {String(r.total_classes)}</td>
                      <td className="py-3 px-4 text-right font-bold text-rose-600">{String(r.percentage)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function AdminSettings({
  user,
  onToast,
}: {
  user: AuthUser;
  onToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [logs, setLogs] = useState<Array<Record<string, unknown>>>([]);

  useEffect(() => {
    apiRequest<{ logs: Array<Record<string, unknown>> }>('/api/admin/audit-logs').then((r) => setLogs(r.logs));
  }, []);

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      onToast('success', 'Password Updated', res.message);
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      onToast('error', 'Failed', err instanceof Error ? err.message : '');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F2557]">Settings &amp; Audit Trail</h1>
        <p className="text-sm text-slate-600 mt-0.5">Manage Administrator security credentials and inspect system audit logs.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handlePasswordChange} className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h3 className="text-base font-bold text-[#0F2557]">Administrator Password</h3>
          <p className="text-xs text-slate-500">Signed in as {user.email}</p>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Current Password</label>
            <input type="password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">New Password (min 8 chars)</label>
            <input type="password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg">
            Update Password
          </button>
        </form>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <h3 className="text-base font-bold text-[#0F2557]">Recent Institutional Audit Logs</h3>
          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
            {logs.map((l) => (
              <div key={String(l.id)} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                <div>
                  <span className="font-mono font-semibold text-[#1D4ED8]">{String(l.action)}</span>
                  <span className="text-slate-600 ml-2">{String(l.details)}</span>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Actor: {l.actor_name ? String(l.actor_name) : 'Public Portal'} · Entity: {String(l.entity_type)} #{String(l.entity_id)}
                  </p>
                </div>
                <span className="text-slate-400 tabular-nums shrink-0">{String(l.created_at)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
