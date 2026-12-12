import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  User,
  CalendarCheck,
  Award,
  CalendarClock,
  Megaphone,
  LogOut,
  AlertTriangle,
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { apiRequest } from '../../lib/api.ts';
import type { AnnouncementItem, AuthUser } from '../../types.ts';
import { DashboardLayout, type SidebarNavItem } from '../layout/DashboardLayout.tsx';

export function StudentDashboard({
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
    metrics: {
      overallAttendancePct: number;
      totalSubjects: number;
      marksAveragePct: number;
      upcomingClassesCount: number;
    };
    upcomingClasses: Array<Record<string, unknown>>;
  } | null>(null);

  const [attendance, setAttendance] = useState<Array<Record<string, unknown>>>([]);
  const [marksData, setMarksData] = useState<{
    marks: Array<Record<string, unknown>>;
    subjectAverages: Array<Record<string, unknown>>;
  }>({ marks: [], subjectAverages: [] });
  const [timetable, setTimetable] = useState<Array<Record<string, unknown>>>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);

  const navItems: SidebarNavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'profile', label: 'My Profile', icon: User },
    { id: 'attendance', label: 'My Attendance', icon: CalendarCheck },
    { id: 'marks', label: 'Internal Marks', icon: Award },
    { id: 'timetable', label: 'My Timetable', icon: CalendarClock },
    { id: 'announcements', label: 'Announcements', icon: Megaphone },
    { id: 'logout', label: 'Logout', icon: LogOut },
  ];

  useEffect(() => {
    apiRequest<typeof dashboard>('/api/student/dashboard')
      .then(setDashboard)
      .catch((e) => onToast('error', 'Load Error', e.message));
  }, []);

  useEffect(() => {
    if (activeTab === 'attendance') {
      apiRequest<{ subjects: Array<Record<string, unknown>> }>('/api/student/attendance').then((r) => setAttendance(r.subjects));
    } else if (activeTab === 'marks') {
      apiRequest<typeof marksData>('/api/student/marks').then(setMarksData);
    } else if (activeTab === 'timetable') {
      apiRequest<{ timetable: Array<Record<string, unknown>> }>('/api/student/timetable').then((r) => setTimetable(r.timetable));
    } else if (activeTab === 'announcements') {
      apiRequest<{ announcements: AnnouncementItem[] }>('/api/announcements').then((r) => setAnnouncements(r.announcements));
    }
  }, [activeTab]);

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
            <h1 className="text-2xl font-bold text-[#0F2557]">Student Academic Dashboard</h1>
            <p className="text-sm text-slate-600 mt-0.5">
              {String(dashboard.profile.registration_number)} · {String(dashboard.profile.department_name)} · Year{' '}
              {String(dashboard.profile.year_of_study)} (Sem {String(dashboard.profile.semester)} · Sec{' '}
              {String(dashboard.profile.section)})
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Attendance Percentage</p>
              <p
                className={`text-3xl font-extrabold font-display tabular-nums mt-2 ${
                  dashboard.metrics.overallAttendancePct < 75 ? 'text-rose-600' : 'text-[#0F2557]'
                }`}
              >
                {dashboard.metrics.overallAttendancePct}%
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Total Enrolled Subjects</p>
              <p className="text-3xl font-extrabold font-display text-[#0F2557] tabular-nums mt-2">
                {dashboard.metrics.totalSubjects}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Internal Marks Average</p>
              <p className="text-3xl font-extrabold font-display text-[#1D4ED8] tabular-nums mt-2">
                {dashboard.metrics.marksAveragePct}%
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Scheduled Weekly Classes</p>
              <p className="text-3xl font-extrabold font-display text-[#0F2557] tabular-nums mt-2">
                {dashboard.metrics.upcomingClassesCount}
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0F2557]">Upcoming Timetable Classes</h3>
              <button
                type="button"
                onClick={() => setActiveTab('timetable')}
                className="text-xs font-semibold text-[#1D4ED8] hover:underline"
              >
                Full Weekly Timetable
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {dashboard.upcomingClasses.map((c) => (
                <div key={String(c.id)} className="border border-slate-200 rounded-lg p-3.5">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-semibold text-[#1D4ED8]">{String(c.day_of_week)}</span>
                    <span className="font-mono tabular-nums">{String(c.start_time)} – {String(c.end_time)}</span>
                  </div>
                  <p className="font-bold text-slate-900 text-sm mt-1">
                    {String(c.course_code)} · {String(c.course_name)}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {String(c.faculty_name)} · Room {String(c.room_number)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'profile' && dashboard && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-2xl space-y-5">
          <h2 className="text-xl font-bold text-[#0F2557]">My Academic Profile</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div><p className="text-xs text-slate-500">Full Name</p><p className="font-semibold">{String(dashboard.profile.full_name)}</p></div>
            <div><p className="text-xs text-slate-500">Registration Number</p><p className="font-mono font-bold text-[#1D4ED8]">{String(dashboard.profile.registration_number)}</p></div>
            <div><p className="text-xs text-slate-500">Email</p><p>{String(dashboard.profile.email)}</p></div>
            <div><p className="text-xs text-slate-500">Phone</p><p className="tabular-nums">{String(dashboard.profile.phone)}</p></div>
            <div><p className="text-xs text-slate-500">Department</p><p>{String(dashboard.profile.department_name)}</p></div>
            <div><p className="text-xs text-slate-500">Year / Semester / Section</p><p className="tabular-nums">Year {String(dashboard.profile.year_of_study)} · Sem {String(dashboard.profile.semester)} · Section {String(dashboard.profile.section)}</p></div>
            <div><p className="text-xs text-slate-500">Admission Date</p><p className="tabular-nums">{String(dashboard.profile.admission_date)}</p></div>
            <div><p className="text-xs text-slate-500">Guardian</p><p>{dashboard.profile.guardian_name ? String(dashboard.profile.guardian_name) : '—'}</p></div>
          </div>
        </div>
      )}

      {activeTab === 'attendance' && (
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-[#0F2557]">My Subject-Wise Attendance</h1>
            <p className="text-sm text-slate-600 mt-0.5">Minimum 75% attendance per subject is required for end-semester examinations.</p>
          </div>

          <div className="space-y-4">
            {attendance.map((sub) => {
              const pct = Number(sub.percentage ?? 100);
              const isLow = pct < 75;
              return (
                <div key={String(sub.course_id)} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-mono font-bold text-[#1D4ED8]">{String(sub.course_code)}</p>
                      <h3 className="text-base font-bold text-slate-900">{String(sub.course_name)}</h3>
                    </div>
                    <div className="text-right">
                      <p className={`text-xl font-extrabold tabular-nums ${isLow ? 'text-rose-600' : 'text-emerald-700'}`}>
                        {pct}%
                      </p>
                      {isLow && (
                        <p className="text-xs font-semibold text-rose-600 inline-flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5" /> Below 75% Requirement
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${isLow ? 'bg-rose-600' : 'bg-[#1D4ED8]'}`}
                      style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                    />
                  </div>

                  <div className="flex items-center gap-4 text-xs text-slate-600 tabular-nums">
                    <span>Classes Attended: <strong className="text-slate-900">{String(sub.attended_classes ?? 0)}</strong></span>
                    <span aria-hidden="true">·</span>
                    <span>Classes Absent: <strong className="text-slate-900">{String(sub.absent_classes ?? 0)}</strong></span>
                    <span aria-hidden="true">·</span>
                    <span>Total Conducted: <strong className="text-slate-900">{String(sub.total_classes ?? 0)}</strong></span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === 'marks' && (
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-[#0F2557]">Internal Assessment Marks</h1>
            <p className="text-sm text-slate-600 mt-0.5">Subject-wise performance across CIA-1, CIA-2, and Assignments.</p>
          </div>

          {marksData.subjectAverages.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="text-base font-bold text-[#0F2557] mb-4">Subject Percentage Comparison</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={marksData.subjectAverages}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="course_code" tick={{ fontSize: 12 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="percentage" name="Score %" fill="#1D4ED8" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Course</th>
                    <th className="py-3 px-4">Assessment</th>
                    <th className="py-3 px-4 text-right">Marks Obtained</th>
                    <th className="py-3 px-4 text-right">Maximum Marks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {marksData.marks.map((m) => (
                    <tr key={String(m.id)}>
                      <td className="py-3 px-4 text-xs">
                        <span className="font-mono font-bold text-[#0F2557]">{String(m.course_code)}</span> · {String(m.course_name)}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-slate-700">{String(m.assessment_name)}</td>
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
          <h1 className="text-2xl font-bold text-[#0F2557]">My Weekly Timetable</h1>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Day</th>
                    <th className="py-3 px-4">Class Timings</th>
                    <th className="py-3 px-4">Subject</th>
                    <th className="py-3 px-4">Faculty</th>
                    <th className="py-3 px-4">Classroom</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {timetable.map((t) => (
                    <tr key={String(t.id)}>
                      <td className="py-3 px-4 font-semibold text-slate-900">{String(t.day_of_week)}</td>
                      <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-700">{String(t.start_time)} – {String(t.end_time)}</td>
                      <td className="py-3 px-4 text-xs">
                        <span className="font-mono font-bold text-[#1D4ED8]">{String(t.course_code)}</span> · {String(t.course_name)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">{String(t.faculty_name)}</td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700">{String(t.room_number)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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
