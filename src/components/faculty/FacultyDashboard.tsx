import { useEffect, useState, type FormEvent } from 'react';
import {
  LayoutDashboard,
  UserCheck,
  BookOpen,
  Users,
  CalendarCheck,
  Award,
  CalendarClock,
  Megaphone,
  LogOut,
  AlertTriangle,
  Save,
} from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import type { AnnouncementItem, AuthUser } from '../../types.ts';
import { DashboardLayout, type SidebarNavItem } from '../layout/DashboardLayout.tsx';

interface FacultyCourse {
  id: number;
  code: string;
  name: string;
  department_code: string;
  semester: number;
  credits: number;
  enrolled_students: number;
}

export function FacultyDashboard({
  user,
  onLogout,
  onToast,
}: {
  user: AuthUser;
  onLogout: () => void;
  onToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}) {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [dashboard, setDashboard] = useState<{
    profile: Record<string, unknown>;
    metrics: { assignedSubjects: number; totalStudents: number; todaysClassesCount: number; pendingAttendance: number };
    todaysClasses: Array<Record<string, unknown>>;
  } | null>(null);
  const [subjects, setSubjects] = useState<FacultyCourse[]>([]);
  const [students, setStudents] = useState<Array<Record<string, unknown>>>([]);
  const [timetable, setTimetable] = useState<Array<Record<string, unknown>>>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);

  // Attendance Marking State
  const [attCourseId, setAttCourseId] = useState<string>('');
  const [attDate, setAttDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [roster, setRoster] = useState<Array<{ student_id: number; registration_number: string; full_name: string; section: string; status: 'Present' | 'Absent' | 'Late'; remarks: string }>>([]);

  // Marks Entry State
  const [marksCourseId, setMarksCourseId] = useState<string>('');
  const [courseMarks, setCourseMarks] = useState<Array<Record<string, unknown>>>([]);
  const [markForm, setMarkForm] = useState({
    studentId: '',
    assessmentName: 'CIA-1',
    maxMarks: '50',
    marksObtained: '',
  });

  const navItems: SidebarNavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'profile', label: 'My Profile', icon: UserCheck },
    { id: 'subjects', label: 'My Subjects', icon: BookOpen },
    { id: 'students', label: 'Student List', icon: Users },
    { id: 'attendance', label: 'Attendance Management', icon: CalendarCheck },
    { id: 'marks', label: 'Internal Marks', icon: Award },
    { id: 'timetable', label: 'Timetable', icon: CalendarClock },
    { id: 'announcements', label: 'Announcements', icon: Megaphone },
    { id: 'logout', label: 'Logout', icon: LogOut },
  ];

  const loadSubjects = async () => {
    const res = await apiRequest<{ subjects: FacultyCourse[] }>('/api/faculty/subjects');
    setSubjects(res.subjects);
    if (res.subjects[0]) {
      setAttCourseId((prev) => prev || String(res.subjects[0].id));
      setMarksCourseId((prev) => prev || String(res.subjects[0].id));
    }
  };

  useEffect(() => {
    apiRequest<typeof dashboard>('/api/faculty/dashboard').then(setDashboard).catch(() => {});
    loadSubjects().catch(() => {});
  }, []);

  useEffect(() => {
    if (activeTab === 'students') {
      apiRequest<{ students: Array<Record<string, unknown>> }>('/api/faculty/students').then((r) => setStudents(r.students));
    } else if (activeTab === 'timetable') {
      apiRequest<{ timetable: Array<Record<string, unknown>> }>('/api/faculty/timetable').then((r) => setTimetable(r.timetable));
    } else if (activeTab === 'announcements') {
      apiRequest<{ announcements: AnnouncementItem[] }>('/api/announcements').then((r) => setAnnouncements(r.announcements));
    }
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === 'attendance' && attCourseId) {
      apiRequest<{ roster: typeof roster }>(`/api/faculty/attendance?courseId=${attCourseId}&date=${attDate}`)
        .then((r) => setRoster(r.roster))
        .catch((e) => onToast('error', 'Load Error', e.message));
    }
  }, [activeTab, attCourseId, attDate]);

  useEffect(() => {
    if (activeTab === 'marks' && marksCourseId) {
      apiRequest<{ marks: Array<Record<string, unknown>> }>(`/api/faculty/marks?courseId=${marksCourseId}`)
        .then((r) => setCourseMarks(r.marks))
        .catch((e) => onToast('error', 'Load Error', e.message));
      apiRequest<{ students: Array<Record<string, unknown>> }>(`/api/faculty/students?courseId=${marksCourseId}`)
        .then((r) => {
          setStudents(r.students);
          if (r.students[0]) setMarkForm((p) => ({ ...p, studentId: String(r.students[0].id) }));
        });
    }
  }, [activeTab, marksCourseId]);

  const handleSaveAttendance = async () => {
    try {
      const res = await apiRequest<{ message: string }>('/api/faculty/attendance', {
        method: 'POST',
        body: JSON.stringify({
          courseId: Number(attCourseId),
          attendanceDate: attDate,
          entries: roster.map((r) => ({ studentId: r.student_id, status: r.status, remarks: r.remarks })),
        }),
      });
      onToast('success', 'Attendance Saved', res.message);
    } catch (err) {
      onToast('error', 'Save Failed', err instanceof Error ? err.message : '');
    }
  };

  const handleSaveMark = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ message: string }>('/api/faculty/marks', {
        method: 'POST',
        body: JSON.stringify({
          ...markForm,
          courseId: Number(marksCourseId),
        }),
      });
      onToast('success', 'Marks Saved', res.message);
      setMarkForm((p) => ({ ...p, marksObtained: '' }));
      const refreshed = await apiRequest<{ marks: Array<Record<string, unknown>> }>(`/api/faculty/marks?courseId=${marksCourseId}`);
      setCourseMarks(refreshed.marks);
    } catch (err) {
      onToast('error', 'Failed', err instanceof Error ? err.message : '');
    }
  };

  return (
    <DashboardLayout
      user={user}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={(t) => (t === 'logout' ? onLogout() : setActiveTab(t))}
      onLogout={onLogout}
    >
      {activeTab === 'dashboard' && dashboard && (
        <div className="space-y-8">
          <div>
            <h1 className="text-2xl font-bold text-[#0F2557]">Faculty Academic Workspace</h1>
            <p className="text-sm text-slate-600 mt-0.5">
              {String(dashboard.profile.designation)} · {String(dashboard.profile.department_name)}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Assigned Subjects</p>
              <p className="text-3xl font-extrabold font-display text-[#0F2557] tabular-nums mt-2">
                {dashboard.metrics.assignedSubjects}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Total Assigned Students</p>
              <p className="text-3xl font-extrabold font-display text-[#0F2557] tabular-nums mt-2">
                {dashboard.metrics.totalStudents}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Today&apos;s Scheduled Classes</p>
              <p className="text-3xl font-extrabold font-display text-[#0F2557] tabular-nums mt-2">
                {dashboard.metrics.todaysClassesCount}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Pending Attendance Today</p>
              <p className="text-3xl font-extrabold font-display text-amber-600 tabular-nums mt-2">
                {dashboard.metrics.pendingAttendance}
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0F2557]">Assigned Subjects Quick Actions</h3>
              <button
                type="button"
                onClick={() => setActiveTab('attendance')}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
              >
                Mark Today&apos;s Attendance
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {subjects.map((sub) => (
                <div key={sub.id} className="border border-slate-200 rounded-lg p-4 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-mono font-bold text-[#1D4ED8]">{sub.code} · Sem {sub.semester}</p>
                    <p className="font-bold text-slate-900 mt-0.5">{sub.name}</p>
                    <p className="text-xs text-slate-500 mt-1 tabular-nums">{sub.enrolled_students} Enrolled Students</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAttCourseId(String(sub.id));
                      setActiveTab('attendance');
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] bg-blue-50 hover:bg-blue-100 rounded-lg"
                  >
                    Attendance
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'profile' && dashboard && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-2xl space-y-4">
          <h2 className="text-xl font-bold text-[#0F2557]">Faculty Profile</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm pt-2">
            <div><p className="text-xs text-slate-500">Full Name</p><p className="font-semibold">{String(dashboard.profile.full_name)}</p></div>
            <div><p className="text-xs text-slate-500">Employee ID</p><p className="font-mono font-semibold text-[#1D4ED8]">{String(dashboard.profile.employee_id)}</p></div>
            <div><p className="text-xs text-slate-500">Email</p><p>{String(dashboard.profile.email)}</p></div>
            <div><p className="text-xs text-slate-500">Phone</p><p className="tabular-nums">{String(dashboard.profile.phone)}</p></div>
            <div><p className="text-xs text-slate-500">Department</p><p>{String(dashboard.profile.department_name)}</p></div>
            <div><p className="text-xs text-slate-500">Designation</p><p>{String(dashboard.profile.designation)}</p></div>
            <div><p className="text-xs text-slate-500">Office Room</p><p className="font-mono">{String(dashboard.profile.office_room)}</p></div>
            <div><p className="text-xs text-slate-500">Qualification</p><p>{String(dashboard.profile.qualification)}</p></div>
          </div>
        </div>
      )}

      {activeTab === 'subjects' && (
        <div className="space-y-4">
          <h1 className="text-2xl font-bold text-[#0F2557]">My Assigned Subjects</h1>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {subjects.map((s) => (
              <div key={s.id} className="bg-white border border-slate-200 rounded-xl p-5">
                <p className="text-xs font-mono font-bold text-[#1D4ED8]">{s.code} · {s.department_code}</p>
                <h3 className="text-base font-bold text-slate-900 mt-1">{s.name}</h3>
                <p className="text-xs text-slate-500 mt-2 tabular-nums">
                  Semester {s.semester} · {s.credits} Credits · {s.enrolled_students} Students
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'students' && (
        <div className="space-y-4">
          <h1 className="text-2xl font-bold text-[#0F2557]">Assigned Student List &amp; Performance</h1>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Reg No</th>
                    <th className="py-3 px-4">Student Name</th>
                    <th className="py-3 px-4">Course</th>
                    <th className="py-3 px-4 text-right">Attendance %</th>
                    <th className="py-3 px-4 text-right">Internal Marks %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {students.map((st, idx) => (
                    <tr key={`${st.id}-${st.course_id}-${idx}`}>
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#0F2557]">{String(st.registration_number)}</td>
                      <td className="py-3 px-4 font-medium">{String(st.full_name)}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{String(st.course_code)}</td>
                      <td className="py-3 px-4 text-right text-xs font-semibold tabular-nums">
                        <span className={Number(st.attendance_pct ?? 100) < 75 ? 'text-rose-600' : 'text-emerald-700'}>
                          {String(st.attendance_pct ?? 100)}%
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right text-xs font-semibold tabular-nums">{String(st.marks_pct ?? 0)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'attendance' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-[#0F2557]">Mark &amp; Edit Student Attendance</h1>
              <p className="text-sm text-slate-600 mt-0.5">Select an assigned subject and session date to record attendance.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={attCourseId}
                onChange={(e) => setAttCourseId(e.target.value)}
                className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
                ))}
              </select>
              <input
                type="date"
                value={attDate}
                onChange={(e) => setAttDate(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              />
              <button
                type="button"
                onClick={handleSaveAttendance}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg inline-flex items-center gap-1.5"
              >
                <Save className="w-4 h-4" />
                <span>Save Attendance</span>
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Reg No</th>
                    <th className="py-3 px-4">Student Name</th>
                    <th className="py-3 px-4">Section</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {roster.map((row, idx) => (
                    <tr key={row.student_id}>
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#0F2557]">{row.registration_number}</td>
                      <td className="py-3 px-4 font-medium">{row.full_name}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{row.section}</td>
                      <td className="py-3 px-4">
                        <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg">
                          {(['Present', 'Absent', 'Late'] as const).map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() =>
                                setRoster((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, status: st } : item))
                                )
                              }
                              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                                row.status === st
                                  ? st === 'Present'
                                    ? 'bg-emerald-600 text-white'
                                    : st === 'Absent'
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-amber-600 text-white'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {st}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <input
                          type="text"
                          value={row.remarks}
                          onChange={(e) =>
                            setRoster((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, remarks: e.target.value } : item))
                            )
                          }
                          placeholder="Optional note"
                          className="w-full px-2.5 py-1 text-xs border border-slate-300 rounded"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'marks' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-[#0F2557]">Internal Assessment Marks</h1>
              <p className="text-sm text-slate-600 mt-0.5">Enter or update assessment marks for students in your assigned subjects.</p>
            </div>
            <select
              value={marksCourseId}
              onChange={(e) => setMarksCourseId(e.target.value)}
              className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white"
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
              ))}
            </select>
          </div>

          <form onSubmit={handleSaveMark} className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            <div className="lg:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Student</label>
              <select
                value={markForm.studentId}
                onChange={(e) => setMarkForm({ ...markForm, studentId: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                {students.map((st) => (
                  <option key={String(st.id)} value={String(st.id)}>
                    {String(st.registration_number)} — {String(st.full_name)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Assessment</label>
              <select
                value={markForm.assessmentName}
                onChange={(e) => setMarkForm({ ...markForm, assessmentName: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="CIA-1">CIA-1</option>
                <option value="CIA-2">CIA-2</option>
                <option value="Assignment">Assignment</option>
                <option value="Lab Practical">Lab Practical</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Obtained</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  required
                  value={markForm.marksObtained}
                  onChange={(e) => setMarkForm({ ...markForm, marksObtained: e.target.value })}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Max</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={markForm.maxMarks}
                  onChange={(e) => setMarkForm({ ...markForm, maxMarks: e.target.value })}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
            </div>
            <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg">
              Save Marks
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Reg No</th>
                    <th className="py-3 px-4">Student Name</th>
                    <th className="py-3 px-4">Assessment</th>
                    <th className="py-3 px-4 text-right">Marks Obtained</th>
                    <th className="py-3 px-4 text-right">Max Marks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {courseMarks.map((m) => (
                    <tr key={String(m.id)}>
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#0F2557]">{String(m.registration_number)}</td>
                      <td className="py-3 px-4 font-medium">{String(m.student_name)}</td>
                      <td className="py-3 px-4 text-xs text-slate-700">{String(m.assessment_name)}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-[#1D4ED8]">{String(m.marks_obtained)}</td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-500">{String(m.max_marks)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'timetable' && (
        <div className="space-y-4">
          <h1 className="text-2xl font-bold text-[#0F2557]">My Teaching Timetable</h1>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Day</th>
                  <th className="py-3 px-4">Time</th>
                  <th className="py-3 px-4">Subject</th>
                  <th className="py-3 px-4">Class</th>
                  <th className="py-3 px-4">Room</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {timetable.map((t) => (
                  <tr key={String(t.id)}>
                    <td className="py-3 px-4 font-semibold">{String(t.day_of_week)}</td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums">{String(t.start_time)} – {String(t.end_time)}</td>
                    <td className="py-3 px-4 text-xs"><span className="font-mono font-bold text-[#1D4ED8]">{String(t.course_code)}</span> · {String(t.course_name)}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">{String(t.department_code)} · Sem {String(t.semester)} · {String(t.section)}</td>
                    <td className="py-3 px-4 font-mono text-xs">{String(t.room_number)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'announcements' && (
        <div className="space-y-4">
          <h1 className="text-2xl font-bold text-[#0F2557]">College Announcements</h1>
          <div className="space-y-3">
            {announcements.map((a) => (
              <div key={a.id} className="bg-white border border-slate-200 rounded-xl p-5">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-[#1D4ED8]">{a.category}</span>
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
            ))}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
