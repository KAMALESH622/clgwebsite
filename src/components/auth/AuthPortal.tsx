import { useEffect, useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock, Mail, ArrowRight, ShieldCheck, GraduationCap, BookOpen } from 'lucide-react';
import { apiRequest, setAuthToken } from '../../lib/api.ts';
import type { AuthUser, Department } from '../../types.ts';
import { AdmissionApplicationForm, TrackApplicationPanel } from './AdmissionSection.tsx';

type AuthView =
  | 'login'
  | 'student-register'
  | 'faculty-register'
  | 'admission-apply'
  | 'admission-track'
  | 'forgot-password'
  | 'reset-password';

const CAMPUS_PHOTO = '/src/assets/images/smart_campus_architecture_1797055805559.jpg';
const CAMPUS_CREST = '/src/assets/images/smart_campus_crest_1797055805983.jpg';

export function AuthPortal({
  onLoginSuccess,
  onToast,
}: {
  onLoginSuccess: (user: AuthUser) => void;
  onToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}) {
  const [view, setView] = useState<AuthView>('login');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [imgError, setImgError] = useState(false);

  // Login state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);

  // Student Registration state
  const [studentForm, setStudentForm] = useState({
    fullName: '',
    registrationNumber: '',
    applicationNumber: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    departmentId: '1',
    yearOfStudy: '1',
    semester: '1',
    section: 'A',
  });
  const [regLoading, setRegLoading] = useState(false);

  // Faculty Registration state
  const [facultyForm, setFacultyForm] = useState({
    fullName: '',
    employeeId: '',
    email: '',
    phone: '',
    departmentId: '1',
    designation: 'Assistant Professor',
    password: '',
    confirmPassword: '',
  });

  // Forgot & Reset password state
  const [forgotEmail, setForgotEmail] = useState('');
  const [generatedTokenHint, setGeneratedTokenHint] = useState<string | null>(null);
  const [resetForm, setResetForm] = useState({
    token: '',
    newPassword: '',
    confirmPassword: '',
  });

  // Track application prefill
  const [trackPrefill, setTrackPrefill] = useState<{ appNo?: string; email?: string }>({});

  useEffect(() => {
    apiRequest<{ departments: Department[] }>('/api/public/departments')
      .then((data) => {
        setDepartments(data.departments);
        if (data.departments[0]) {
          setStudentForm((prev) => ({ ...prev, departmentId: String(data.departments[0].id) }));
          setFacultyForm((prev) => ({ ...prev, departmentId: String(data.departments[0].id) }));
        }
      })
      .catch(() => {
        // handled quietly
      });
  }, []);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoginLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password, rememberMe }),
      });
      setAuthToken(res.token);
      onToast('success', `Welcome back, ${res.user.full_name}`);
      onLoginSuccess(res.user);
    } catch (err) {
      onToast('error', 'Sign In Failed', err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleStudentRegister = async (e: FormEvent) => {
    e.preventDefault();
    setRegLoading(true);
    try {
      const res = await apiRequest<{ message: string; registrationNumber: string }>('/api/auth/register/student', {
        method: 'POST',
        body: JSON.stringify(studentForm),
      });
      onToast('success', 'Registration Complete', `${res.message} Reg No: ${res.registrationNumber}`);
      setIdentifier(studentForm.email);
      setPassword('');
      setView('login');
    } catch (err) {
      onToast('error', 'Registration Failed', err instanceof Error ? err.message : 'Could not register student.');
    } finally {
      setRegLoading(false);
    }
  };

  const handleFacultyRegister = async (e: FormEvent) => {
    e.preventDefault();
    setRegLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/register/faculty', {
        method: 'POST',
        body: JSON.stringify(facultyForm),
      });
      onToast('info', 'Approval Pending', res.message);
      setView('login');
    } catch (err) {
      onToast('error', 'Registration Failed', err instanceof Error ? err.message : 'Could not submit faculty registration.');
    } finally {
      setRegLoading(false);
    }
  };

  const handleForgotSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setRegLoading(true);
    try {
      const res = await apiRequest<{ message: string; demoResetToken?: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: forgotEmail }),
      });
      if (res.demoResetToken) {
        setGeneratedTokenHint(res.demoResetToken);
        setResetForm((prev) => ({ ...prev, token: res.demoResetToken || '' }));
      }
      onToast('info', 'Reset Request Processed', res.message);
    } catch (err) {
      onToast('error', 'Request Failed', err instanceof Error ? err.message : 'Could not process reset.');
    } finally {
      setRegLoading(false);
    }
  };

  const handleResetSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setRegLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify(resetForm),
      });
      onToast('success', 'Password Updated', res.message);
      setView('login');
    } catch (err) {
      onToast('error', 'Reset Failed', err instanceof Error ? err.message : 'Could not reset password.');
    } finally {
      setRegLoading(false);
    }
  };

  const fillDemo = (email: string, pass: string) => {
    setIdentifier(email);
    setPassword(pass);
    setView('login');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Three-Zone Top Bar Contract */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setView('login')}
            className="text-lg font-extrabold tracking-tight text-[#0F2557] whitespace-nowrap shrink-0 flex items-center gap-2.5"
          >
            <img
              src={CAMPUS_CREST}
              alt="SMART CAMPUS Institutional Crest"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded object-cover border border-slate-200"
            />
            <span>SMART CAMPUS</span>
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setView('login')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#0F2557] ${
                view === 'login' ? 'text-[#1D4ED8] font-semibold underline underline-offset-8' : ''
              }`}
            >
              Portal Login
            </button>
            <button
              type="button"
              onClick={() => setView('student-register')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#0F2557] ${
                view === 'student-register' ? 'text-[#1D4ED8] font-semibold underline underline-offset-8' : ''
              }`}
            >
              Student Registration
            </button>
            <button
              type="button"
              onClick={() => setView('faculty-register')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#0F2557] ${
                view === 'faculty-register' ? 'text-[#1D4ED8] font-semibold underline underline-offset-8' : ''
              }`}
            >
              Faculty Registration
            </button>
            <button
              type="button"
              onClick={() => setView('admission-track')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#0F2557] ${
                view === 'admission-track' ? 'text-[#1D4ED8] font-semibold underline underline-offset-8' : ''
              }`}
            >
              Track Admission
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setView('admission-apply')}
              className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Apply for Admission
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10">
        {view === 'login' && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              {/* Left Institutional Showcase */}
              <div className="lg:col-span-7 bg-[#0F2557] rounded-xl overflow-hidden border border-slate-200 flex flex-col justify-between relative min-h-[460px]">
                {!imgError ? (
                  <img
                    src={CAMPUS_PHOTO}
                    alt="SMART CAMPUS Academic Courtyard"
                    referrerPolicy="no-referrer"
                    onError={() => setImgError(true)}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                ) : null}
                <div className="absolute inset-0 bg-gradient-to-t from-[#091635]/95 via-[#0F2557]/75 to-[#0F2557]/45" />

                <div className="relative z-10 p-8 lg:p-10 flex flex-col justify-between h-full text-white">
                  <div>
                    <p className="text-xs font-semibold tracking-wider text-blue-200">
                      Institutional Academic Portal · Session 2026–2027
                    </p>
                    <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight mt-3 leading-tight max-w-xl [text-wrap:balance]">
                      Unified College Management &amp; Online Admissions
                    </h1>
                    <p className="text-sm sm:text-base text-slate-200 mt-4 max-w-lg leading-relaxed">
                      Role-protected workspace for Administrators, Faculty, and Students — alongside direct online admission applications and live status tracking.
                    </p>
                  </div>

                  <div className="pt-8 mt-8 border-t border-white/15 grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <div className="flex items-center gap-2 text-blue-200 text-xs font-semibold">
                        <ShieldCheck className="w-4 h-4" />
                        <span>Role-Based Access</span>
                      </div>
                      <p className="text-xs text-slate-300 mt-1">
                        Authenticated portals for Admin, Faculty, and Students.
                      </p>
                    </div>
                    <div>
                      <div className="flex items-center gap-2 text-blue-200 text-xs font-semibold">
                        <GraduationCap className="w-4 h-4" />
                        <span>Online Admissions</span>
                      </div>
                      <p className="text-xs text-slate-300 mt-1">
                        Apply with verified documents and track status live.
                      </p>
                    </div>
                    <div>
                      <div className="flex items-center gap-2 text-blue-200 text-xs font-semibold">
                        <BookOpen className="w-4 h-4" />
                        <span>Academic Records</span>
                      </div>
                      <p className="text-xs text-slate-300 mt-1">
                        Real-time attendance, internal marks, and timetables.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Login Card */}
              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between">
                <div>
                  <h2 className="text-2xl font-bold text-[#0F2557]">Sign In to SMART CAMPUS</h2>
                  <p className="text-sm text-slate-600 mt-1">
                    Authentication is required to access institutional dashboards.
                  </p>

                  <form onSubmit={handleLogin} className="mt-6 space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Email or Username
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          value={identifier}
                          onChange={(e) => setIdentifier(e.target.value)}
                          placeholder="admin@smartcampus.edu or username"
                          className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-semibold text-slate-700">Password</label>
                        <button
                          type="button"
                          onClick={() => setView('forgot-password')}
                          className="text-xs font-medium text-[#1D4ED8] hover:underline"
                        >
                          Forgot password?
                        </button>
                      </div>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Enter your password"
                          className="w-full pl-9 pr-10 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((s) => !s)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => setRememberMe(e.target.checked)}
                          className="rounded border-slate-300 text-[#1D4ED8] focus:ring-[#1D4ED8]"
                        />
                        <span>Remember me on this browser</span>
                      </label>
                    </div>

                    <button
                      type="submit"
                      disabled={loginLoading}
                      className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors flex items-center justify-center gap-2"
                    >
                      <span>{loginLoading ? 'Signing In...' : 'Sign In'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </form>

                  <div className="mt-5 pt-5 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setView('student-register')}
                      className="text-left px-3 py-2 rounded-lg border border-slate-200 hover:border-[#1D4ED8] hover:bg-blue-50/40 transition-colors"
                    >
                      <span className="font-semibold text-slate-900 block">Student Registration</span>
                      <span className="text-slate-500">Create or activate account</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setView('faculty-register')}
                      className="text-left px-3 py-2 rounded-lg border border-slate-200 hover:border-[#1D4ED8] hover:bg-blue-50/40 transition-colors"
                    >
                      <span className="font-semibold text-slate-900 block">Faculty Registration</span>
                      <span className="text-slate-500">Requires Admin approval</span>
                    </button>
                  </div>
                </div>

                {/* Clearly labeled Demo Accounts */}
                <div className="mt-6 pt-4 border-t border-slate-200">
                  <p className="text-xs font-semibold text-slate-700 mb-2">
                    Demo Accounts (Click to Autofill)
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => fillDemo('admin@smartcampus.edu', 'Admin@2026')}
                      className="px-2.5 py-2 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg transition-colors text-left"
                    >
                      <span className="font-bold block">Admin</span>
                      <span className="text-[11px] font-mono text-slate-500 truncate block">admin@smartcampus.edu</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => fillDemo('faculty1@smartcampus.edu', 'Faculty@2026')}
                      className="px-2.5 py-2 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg transition-colors text-left"
                    >
                      <span className="font-bold block">Faculty</span>
                      <span className="text-[11px] font-mono text-slate-500 truncate block">faculty1@smartcampus.edu</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => fillDemo('student1@smartcampus.edu', 'Student@2026')}
                      className="px-2.5 py-2 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg transition-colors text-left"
                    >
                      <span className="font-bold block">Student</span>
                      <span className="text-[11px] font-mono text-slate-500 truncate block">student1@smartcampus.edu</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Dedicated Online Admission Callout Strip */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[#1D4ED8]">New Admission Portal · 2026–2027 Academic Intake</p>
                <h3 className="text-lg font-bold text-[#0F2557] mt-0.5">
                  Applying as a prospective student? Submit an online admission application without an account.
                </h3>
                <p className="text-sm text-slate-600 mt-1">
                  Submit personal &amp; academic details, upload marksheets, receive a unique Application Number, and track verification status online.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setView('admission-track')}
                  className="px-4 py-2.5 text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                >
                  Track Application
                </button>
                <button
                  type="button"
                  onClick={() => setView('admission-apply')}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0F2557] hover:bg-[#163375] rounded-lg whitespace-nowrap"
                >
                  New Admission Form
                </button>
              </div>
            </div>
          </div>
        )}

        {view === 'student-register' && (
          <form onSubmit={handleStudentRegister} className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5">
            <div className="border-b border-slate-200 pb-4">
              <h2 className="text-2xl font-bold text-[#0F2557]">Student Registration &amp; Account Activation</h2>
              <p className="text-sm text-slate-600 mt-1">
                Create your student portal account or activate a newly approved admission by entering your Application Number.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Full Name *</label>
                <input
                  type="text"
                  required
                  value={studentForm.fullName}
                  onChange={(e) => setStudentForm({ ...studentForm, fullName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Registration Number <span className="text-slate-400 font-normal">(if assigned)</span>
                </label>
                <input
                  type="text"
                  value={studentForm.registrationNumber}
                  onChange={(e) => setStudentForm({ ...studentForm, registrationNumber: e.target.value })}
                  placeholder="SC2026CSE..."
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email Address *</label>
                <input
                  type="email"
                  required
                  value={studentForm.email}
                  onChange={(e) => setStudentForm({ ...studentForm, email: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Phone Number *</label>
                <input
                  type="tel"
                  required
                  value={studentForm.phone}
                  onChange={(e) => setStudentForm({ ...studentForm, phone: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Department *</label>
                <select
                  value={studentForm.departmentId}
                  onChange={(e) => setStudentForm({ ...studentForm, departmentId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Approved Admission No. <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <input
                  type="text"
                  value={studentForm.applicationNumber}
                  onChange={(e) => setStudentForm({ ...studentForm, applicationNumber: e.target.value })}
                  placeholder="ADM-2026-XXXX"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                />
              </div>
              <div className="grid grid-cols-3 gap-2 sm:col-span-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Year of Study *</label>
                  <select
                    value={studentForm.yearOfStudy}
                    onChange={(e) => setStudentForm({ ...studentForm, yearOfStudy: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="1">1st Year</option>
                    <option value="2">2nd Year</option>
                    <option value="3">3rd Year</option>
                    <option value="4">4th Year</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Semester *</label>
                  <select
                    value={studentForm.semester}
                    onChange={(e) => setStudentForm({ ...studentForm, semester: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                      <option key={s} value={s}>
                        Sem {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Section *</label>
                  <select
                    value={studentForm.section}
                    onChange={(e) => setStudentForm({ ...studentForm, section: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="A">Section A</option>
                    <option value="B">Section B</option>
                    <option value="C">Section C</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Password (min 8 chars) *</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={studentForm.password}
                  onChange={(e) => setStudentForm({ ...studentForm, password: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Confirm Password *</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={studentForm.confirmPassword}
                  onChange={(e) => setStudentForm({ ...studentForm, confirmPassword: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-slate-200">
              <button type="button" onClick={() => setView('login')} className="text-sm font-medium text-slate-600 hover:text-slate-900">
                Back to Login
              </button>
              <button
                type="submit"
                disabled={regLoading}
                className="px-6 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap"
              >
                {regLoading ? 'Creating Account...' : 'Register Student Account'}
              </button>
            </div>
          </form>
        )}

        {view === 'faculty-register' && (
          <form onSubmit={handleFacultyRegister} className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5">
            <div className="border-b border-slate-200 pb-4">
              <h2 className="text-2xl font-bold text-[#0F2557]">Faculty Registration</h2>
              <p className="text-sm text-slate-600 mt-1">
                Submitted faculty accounts remain pending until verified and approved by a Campus Administrator.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Faculty Name *</label>
                <input
                  type="text"
                  required
                  value={facultyForm.fullName}
                  onChange={(e) => setFacultyForm({ ...facultyForm, fullName: e.target.value })}
                  placeholder="Dr. / Prof. Full Name"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Employee ID *</label>
                <input
                  type="text"
                  required
                  value={facultyForm.employeeId}
                  onChange={(e) => setFacultyForm({ ...facultyForm, employeeId: e.target.value })}
                  placeholder="FAC-2026-205"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Institutional Email *</label>
                <input
                  type="email"
                  required
                  value={facultyForm.email}
                  onChange={(e) => setFacultyForm({ ...facultyForm, email: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Phone Number *</label>
                <input
                  type="tel"
                  required
                  value={facultyForm.phone}
                  onChange={(e) => setFacultyForm({ ...facultyForm, phone: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Department *</label>
                <select
                  value={facultyForm.departmentId}
                  onChange={(e) => setFacultyForm({ ...facultyForm, departmentId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Designation *</label>
                <select
                  value={facultyForm.designation}
                  onChange={(e) => setFacultyForm({ ...facultyForm, designation: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Professor">Professor</option>
                  <option value="Associate Professor">Associate Professor</option>
                  <option value="Assistant Professor">Assistant Professor</option>
                  <option value="Lecturer">Lecturer</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Password (min 8 chars) *</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={facultyForm.password}
                  onChange={(e) => setFacultyForm({ ...facultyForm, password: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Confirm Password *</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={facultyForm.confirmPassword}
                  onChange={(e) => setFacultyForm({ ...facultyForm, confirmPassword: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-slate-200">
              <button type="button" onClick={() => setView('login')} className="text-sm font-medium text-slate-600 hover:text-slate-900">
                Back to Login
              </button>
              <button
                type="submit"
                disabled={regLoading}
                className="px-6 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap"
              >
                {regLoading ? 'Submitting...' : 'Submit for Admin Approval'}
              </button>
            </div>
          </form>
        )}

        {view === 'admission-apply' && (
          <AdmissionApplicationForm
            departments={departments}
            onToast={onToast}
            onSwitchToTrack={(appNo, email) => {
              setTrackPrefill({ appNo, email });
              setView('admission-track');
            }}
            onSwitchToStudentReg={() => setView('student-register')}
          />
        )}

        {view === 'admission-track' && (
          <TrackApplicationPanel
            initialAppNo={trackPrefill.appNo}
            initialEmail={trackPrefill.email}
            onToast={onToast}
            onSwitchToStudentReg={() => setView('student-register')}
          />
        )}

        {view === 'forgot-password' && (
          <form onSubmit={handleForgotSubmit} className="max-w-md mx-auto bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-4">
            <h2 className="text-xl font-bold text-[#0F2557]">Forgot Password</h2>
            <p className="text-sm text-slate-600">
              Enter your registered email address to generate a secure password reset token.
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Registered Email</label>
              <input
                type="email"
                required
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            {generatedTokenHint && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3.5 text-xs">
                <p className="font-semibold text-blue-900">Reset Token Generated</p>
                <p className="font-mono text-blue-800 mt-1 break-all">{generatedTokenHint}</p>
                <button
                  type="button"
                  onClick={() => setView('reset-password')}
                  className="mt-2 font-semibold text-[#1D4ED8] hover:underline"
                >
                  Proceed to Reset Password
                </button>
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <button type="button" onClick={() => setView('login')} className="text-sm text-slate-600 hover:text-slate-900">
                Back to Login
              </button>
              <button
                type="submit"
                disabled={regLoading}
                className="px-5 py-2 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
              >
                {regLoading ? 'Generating...' : 'Send Reset Token'}
              </button>
            </div>
          </form>
        )}

        {view === 'reset-password' && (
          <form onSubmit={handleResetSubmit} className="max-w-md mx-auto bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-4">
            <h2 className="text-xl font-bold text-[#0F2557]">Reset Password</h2>
            <p className="text-sm text-slate-600">Enter your reset token and choose a new password.</p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Reset Token</label>
              <input
                type="text"
                required
                value={resetForm.token}
                onChange={(e) => setResetForm({ ...resetForm, token: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">New Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={resetForm.newPassword}
                onChange={(e) => setResetForm({ ...resetForm, newPassword: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Confirm New Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={resetForm.confirmPassword}
                onChange={(e) => setResetForm({ ...resetForm, confirmPassword: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex items-center justify-between pt-2">
              <button type="button" onClick={() => setView('login')} className="text-sm text-slate-600 hover:text-slate-900">
                Back to Login
              </button>
              <button
                type="submit"
                disabled={regLoading}
                className="px-5 py-2 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
              >
                {regLoading ? 'Resetting...' : 'Reset Password'}
              </button>
            </div>
          </form>
        )}
      </main>

      <footer className="bg-white border-t border-slate-200 py-4 px-6 text-center text-xs text-slate-500">
        SMART CAMPUS · College Management &amp; Online Admission System
      </footer>
    </div>
  );
}
