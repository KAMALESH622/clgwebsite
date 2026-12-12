import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  GraduationCap,
  Briefcase,
  FileCheck2,
  Building2,
  BookOpen,
  CalendarCheck,
  Award,
  CalendarClock,
  Megaphone,
  BarChart3,
  Settings,
  LogOut,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { apiRequest } from '../../lib/api.ts';
import type { AuthUser, Department } from '../../types.ts';
import { DashboardLayout, type SidebarNavItem } from '../layout/DashboardLayout.tsx';
import { AdminUserManagement } from './AdminUserManagement.tsx';
import { AdminAdmissionManagement } from './AdminAdmissionManagement.tsx';
import {
  AdminAnnouncements,
  AdminAttendanceAndMarks,
  AdminCourseManagement,
  AdminDepartmentManagement,
  AdminFacultyManagement,
  AdminReports,
  AdminSettings,
  AdminStudentManagement,
  AdminTimetableManagement,
} from './AdminOperations.tsx';

interface OverviewResponse {
  metrics: {
    totalUsers: number;
    totalStudents: number;
    totalFaculty: number;
    totalAdmissions: number;
    pendingAdmissions: number;
    approvedAdmissions: number;
    rejectedAdmissions: number;
    totalDepartments: number;
  };
  charts: {
    monthlyAdmissions: Array<{ month: string; applications: number; approved: number }>;
    departmentStudents: Array<{ department: string; fullName: string; students: number }>;
    registrationTrends: Array<{ month: string; students: number; faculty: number }>;
    admissionStatusDistribution: Array<{ name: string; value: number }>;
  };
}

const PIE_COLORS = ['#1D4ED8', '#16A34A', '#D97706', '#DC2626', '#0F2557'];

export function AdminDashboard({
  user,
  onLogout,
  onToast,
}: {
  user: AuthUser;
  onLogout: () => void;
  onToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}) {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);

  const navItems: SidebarNavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'users', label: 'User Management', icon: Users },
    { id: 'students', label: 'Student Management', icon: GraduationCap },
    { id: 'faculty', label: 'Faculty Management', icon: Briefcase },
    { id: 'admissions', label: 'Admission Management', icon: FileCheck2 },
    { id: 'departments', label: 'Department Management', icon: Building2 },
    { id: 'courses', label: 'Course Management', icon: BookOpen },
    { id: 'attendance', label: 'Attendance Management', icon: CalendarCheck },
    { id: 'marks', label: 'Internal Marks', icon: Award },
    { id: 'timetable', label: 'Timetable', icon: CalendarClock },
    { id: 'announcements', label: 'Announcements', icon: Megaphone },
    { id: 'reports', label: 'Reports', icon: BarChart3 },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'logout', label: 'Logout', icon: LogOut },
  ];

  const loadDepartments = () => {
    apiRequest<{ departments: Department[] }>('/api/public/departments')
      .then((res) => setDepartments(res.departments))
      .catch(() => {});
  };

  const loadOverview = () => {
    apiRequest<OverviewResponse>('/api/admin/overview')
      .then(setOverview)
      .catch((err) => onToast('error', 'Overview Error', err.message));
  };

  useEffect(() => {
    loadDepartments();
  }, []);

  useEffect(() => {
    if (activeTab === 'dashboard') {
      loadOverview();
    }
  }, [activeTab]);

  const handleTabChange = (tab: string) => {
    if (tab === 'logout') {
      onLogout();
      return;
    }
    setActiveTab(tab);
  };

  const metricCards = overview
    ? [
        { label: 'Total Registered Users', value: overview.metrics.totalUsers, action: 'users' },
        { label: 'Total Students', value: overview.metrics.totalStudents, action: 'students' },
        { label: 'Total Faculty', value: overview.metrics.totalFaculty, action: 'faculty' },
        { label: 'Total Admission Applications', value: overview.metrics.totalAdmissions, action: 'admissions' },
        { label: 'Pending Applications', value: overview.metrics.pendingAdmissions, action: 'admissions' },
        { label: 'Approved Admissions', value: overview.metrics.approvedAdmissions, action: 'admissions' },
        { label: 'Rejected Applications', value: overview.metrics.rejectedAdmissions, action: 'admissions' },
        { label: 'Total Departments', value: overview.metrics.totalDepartments, action: 'departments' },
      ]
    : [];

  return (
    <DashboardLayout
      user={user}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={handleTabChange}
      onLogout={onLogout}
    >
      {activeTab === 'dashboard' && (
        <div className="space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-[#0F2557]">Institutional Administration Overview</h1>
              <p className="text-sm text-slate-600 mt-0.5">
                Live enrollment counts, user registrations, and online admission analytics from the campus database.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('users')}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
              >
                Manage Users
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('admissions')}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg whitespace-nowrap"
              >
                Review Admissions
              </button>
            </div>
          </div>

          {/* 8 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {metricCards.map((card) => (
              <button
                key={card.label}
                type="button"
                onClick={() => setActiveTab(card.action)}
                className="bg-white border border-slate-200 hover:border-[#1D4ED8] rounded-xl p-5 text-left transition-colors"
              >
                <p className="text-xs font-medium text-slate-500">{card.label}</p>
                <p className="text-3xl font-extrabold font-display text-[#0F2557] tabular-nums mt-2">
                  {card.value}
                </p>
              </button>
            ))}
          </div>

          {/* 4 Charts */}
          {overview && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* 1. Monthly Admission Statistics */}
              <div className="bg-white border border-slate-200 rounded-xl p-6">
                <h3 className="text-base font-bold text-[#0F2557]">Monthly Admission Statistics</h3>
                <p className="text-xs text-slate-500 mb-4">Applications received vs. approved intake by month</p>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={overview.charts.monthlyAdmissions}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="applications" name="Applications" fill="#1D4ED8" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="approved" name="Approved" fill="#16A34A" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* 2. Department-wise Student Distribution */}
              <div className="bg-white border border-slate-200 rounded-xl p-6">
                <h3 className="text-base font-bold text-[#0F2557]">Department-Wise Student Distribution</h3>
                <p className="text-xs text-slate-500 mb-4">Active enrolled students across departments</p>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={overview.charts.departmentStudents}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="department" tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="students" name="Students" fill="#0F2557" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* 3. Student & Faculty Registration Trends */}
              <div className="bg-white border border-slate-200 rounded-xl p-6">
                <h3 className="text-base font-bold text-[#0F2557]">Registration Trends</h3>
                <p className="text-xs text-slate-500 mb-4">Monthly student and faculty portal registrations</p>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={overview.charts.registrationTrends}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Line type="monotone" dataKey="students" name="Students" stroke="#1D4ED8" strokeWidth={2.5} dot={{ r: 4 }} />
                      <Line type="monotone" dataKey="faculty" name="Faculty" stroke="#0F2557" strokeWidth={2} dot={{ r: 3 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* 4. Admission Application Status Distribution */}
              <div className="bg-white border border-slate-200 rounded-xl p-6">
                <h3 className="text-base font-bold text-[#0F2557]">Admission Status Distribution</h3>
                <p className="text-xs text-slate-500 mb-4">Breakdown by review pipeline stage</p>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={overview.charts.admissionStatusDistribution}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={84}
                        paddingAngle={2}
                      >
                        {overview.charts.admissionStatusDistribution.map((_, index) => (
                          <Cell key={index} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'users' && <AdminUserManagement departments={departments} onToast={onToast} />}
      {activeTab === 'students' && <AdminStudentManagement departments={departments} onToast={onToast} />}
      {activeTab === 'faculty' && <AdminFacultyManagement onToast={onToast} />}
      {activeTab === 'admissions' && <AdminAdmissionManagement departments={departments} onToast={onToast} />}
      {activeTab === 'departments' && (
        <AdminDepartmentManagement onDepartmentsChanged={loadDepartments} onToast={onToast} />
      )}
      {activeTab === 'courses' && <AdminCourseManagement departments={departments} onToast={onToast} />}
      {activeTab === 'attendance' && <AdminAttendanceAndMarks mode="attendance" onToast={onToast} />}
      {activeTab === 'marks' && <AdminAttendanceAndMarks mode="marks" onToast={onToast} />}
      {activeTab === 'timetable' && <AdminTimetableManagement departments={departments} onToast={onToast} />}
      {activeTab === 'announcements' && <AdminAnnouncements onToast={onToast} />}
      {activeTab === 'reports' && <AdminReports onToast={onToast} />}
      {activeTab === 'settings' && <AdminSettings user={user} onToast={onToast} />}
    </DashboardLayout>
  );
}
