import { useState, type FormEvent } from 'react';
import { CheckCircle2, FileUp, Search, ArrowRight, FileText } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import type { Department } from '../../types.ts';
import { StatusIndicator } from '../StatusIndicator.tsx';

interface TrackedApplication {
  id: number;
  application_number: string;
  full_name: string;
  email: string;
  mobile_number: string;
  department_code: string;
  department_name: string;
  preferred_course: string;
  sslc_percentage: number;
  hsc_percentage: number;
  status: string;
  admin_remarks: string;
  rejection_reason: string;
  generated_reg_no: string | null;
  created_at: string;
  updated_at: string;
}

export function AdmissionApplicationForm({
  departments,
  onToast,
  onSwitchToTrack,
  onSwitchToStudentReg,
}: {
  departments: Department[];
  onToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
  onSwitchToTrack: (appNo?: string, email?: string) => void;
  onSwitchToStudentReg: () => void;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<{
    applicationNumber: string;
    email: string;
    department: string;
  } | null>(null);

  const [form, setForm] = useState({
    fullName: '',
    dateOfBirth: '',
    gender: 'Female',
    email: '',
    mobileNumber: '',
    address: '',
    parentName: '',
    parentPhone: '',
    sslcPercentage: '',
    hscPercentage: '',
    schoolName: '',
    boardOfEducation: 'CBSE',
    passingYear: '2026',
    preferredDepartmentId: departments[0]?.id ? String(departments[0].id) : '1',
    preferredCourse: departments[0] ? `B.Tech ${departments[0].name}` : 'B.Tech Computer Science & Engineering',
  });

  const [files, setFiles] = useState<Record<string, File | null>>({
    photo: null,
    sslc_marksheet: null,
    hsc_marksheet: null,
    transfer_certificate: null,
    other: null,
  });

  const handleDeptChange = (deptId: string) => {
    const dept = departments.find((d) => String(d.id) === deptId);
    setForm((prev) => ({
      ...prev,
      preferredDepartmentId: deptId,
      preferredCourse: dept ? `B.Tech ${dept.name}` : prev.preferredCourse,
    }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      Object.entries(files).forEach(([k, f]) => {
        if (f) fd.append(k, f);
      });

      const res = await apiRequest<{
        applicationNumber: string;
        email: string;
        department: string;
      }>('/api/admissions/apply', {
        method: 'POST',
        body: fd,
      });

      setReceipt(res);
      onToast('success', 'Application Submitted', `Application Number: ${res.applicationNumber}`);
    } catch (err) {
      onToast('error', 'Submission Failed', err instanceof Error ? err.message : 'Unable to submit application.');
    } finally {
      setSubmitting(false);
    }
  };

  if (receipt) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-2xl mx-auto">
        <div className="flex items-center gap-3 text-emerald-700 mb-4">
          <CheckCircle2 className="w-7 h-7 shrink-0" />
          <h2 className="text-2xl font-bold text-slate-900">Admission Application Submitted</h2>
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">
          Your online admission application has been recorded in the institutional registry. Save your application number below to track your verification status or activate your student account upon approval.
        </p>

        <div className="mt-6 bg-slate-50 border border-slate-200 rounded-lg p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">Application Number</p>
            <p className="text-lg font-bold font-mono text-[#0F2557] tabular-nums mt-0.5">{receipt.applicationNumber}</p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Registered Email</p>
            <p className="text-sm font-semibold text-slate-900 mt-1">{receipt.email}</p>
          </div>
          <div className="sm:col-span-2">
            <p className="text-xs font-medium text-slate-500">Preferred Department</p>
            <p className="text-sm font-semibold text-slate-900 mt-0.5">{receipt.department}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 mt-6">
          <button
            type="button"
            onClick={() => onSwitchToTrack(receipt.applicationNumber, receipt.email)}
            className="px-4 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap"
          >
            <span>Track Application Status</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setReceipt(null)}
            className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            Submit Another Application
          </button>
          <button
            type="button"
            onClick={onSwitchToStudentReg}
            className="px-4 py-2.5 text-sm font-medium text-[#1D4ED8] hover:underline whitespace-nowrap"
          >
            Activate Approved Account
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 lg:p-8 space-y-8">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="text-2xl font-bold text-[#0F2557]">Online Admission Application (2026–2027)</h2>
        <p className="text-sm text-slate-600 mt-1">
          Apply directly without an existing student account. Upload supporting documents (JPG, PNG, WebP, or PDF up to 5 MB each).
        </p>
      </div>

      {/* Section 1: Personal Details */}
      <section className="space-y-4">
        <h3 className="text-base font-bold text-slate-900">01. Personal &amp; Guardian Details</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Applicant Full Name *</label>
            <input
              type="text"
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              placeholder="e.g. Aarav Subramanian"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Date of Birth *</label>
            <input
              type="date"
              required
              value={form.dateOfBirth}
              onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Gender *</label>
            <select
              value={form.gender}
              onChange={(e) => setForm({ ...form, gender: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            >
              <option value="Female">Female</option>
              <option value="Male">Male</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email Address *</label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="applicant@example.edu"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Mobile Number *</label>
            <input
              type="tel"
              required
              value={form.mobileNumber}
              onChange={(e) => setForm({ ...form, mobileNumber: e.target.value })}
              placeholder="+91 98765 43210"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Parent / Guardian Name *</label>
            <input
              type="text"
              required
              value={form.parentName}
              onChange={(e) => setForm({ ...form, parentName: e.target.value })}
              placeholder="Parent or guardian full name"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Parent Contact Number *</label>
            <input
              type="tel"
              required
              value={form.parentPhone}
              onChange={(e) => setForm({ ...form, parentPhone: e.target.value })}
              placeholder="+91 98760 11223"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Residential Address *</label>
            <input
              type="text"
              required
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="Street, City, State, Postal Code"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>
        </div>
      </section>

      {/* Section 2: Academic Details */}
      <section className="space-y-4 pt-6 border-t border-slate-200">
        <h3 className="text-base font-bold text-slate-900">02. Academic Qualifications &amp; Program Preference</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">SSLC (10th) Percentage *</label>
            <input
              type="number"
              step="0.1"
              min="0"
              max="100"
              required
              value={form.sslcPercentage}
              onChange={(e) => setForm({ ...form, sslcPercentage: e.target.value })}
              placeholder="92.5"
              className="w-full px-3 py-2 text-sm tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">HSC (12th) Percentage *</label>
            <input
              type="number"
              step="0.1"
              min="0"
              max="100"
              required
              value={form.hscPercentage}
              onChange={(e) => setForm({ ...form, hscPercentage: e.target.value })}
              placeholder="90.0"
              className="w-full px-3 py-2 text-sm tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Passing Year *</label>
            <input
              type="number"
              min="2015"
              max="2027"
              required
              value={form.passingYear}
              onChange={(e) => setForm({ ...form, passingYear: e.target.value })}
              className="w-full px-3 py-2 text-sm tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Last Attended School Name *</label>
            <input
              type="text"
              required
              value={form.schoolName}
              onChange={(e) => setForm({ ...form, schoolName: e.target.value })}
              placeholder="School full name"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Board of Education *</label>
            <select
              value={form.boardOfEducation}
              onChange={(e) => setForm({ ...form, boardOfEducation: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            >
              <option value="CBSE">CBSE</option>
              <option value="State Board">State Board</option>
              <option value="ICSE / ISC">ICSE / ISC</option>
              <option value="IB / Cambridge">IB / Cambridge</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Preferred Department *</label>
            <select
              value={form.preferredDepartmentId}
              onChange={(e) => handleDeptChange(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            >
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2 lg:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Preferred Course / Degree *</label>
            <input
              type="text"
              required
              value={form.preferredCourse}
              onChange={(e) => setForm({ ...form, preferredCourse: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>
        </div>
      </section>

      {/* Section 3: Documents */}
      <section className="space-y-4 pt-6 border-t border-slate-200">
        <h3 className="text-base font-bold text-slate-900">03. Supporting Document Uploads</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            { key: 'photo', label: 'Applicant Photograph' },
            { key: 'sslc_marksheet', label: 'SSLC (10th) Marksheet' },
            { key: 'hsc_marksheet', label: 'HSC (12th) Marksheet' },
            { key: 'transfer_certificate', label: 'Transfer Certificate' },
            { key: 'other', label: 'Other Supporting Document' },
          ].map((doc) => (
            <label
              key={doc.key}
              className="border border-dashed border-slate-300 rounded-lg p-3.5 hover:border-[#1D4ED8] hover:bg-blue-50/30 transition-colors cursor-pointer flex items-center gap-3"
            >
              <FileUp className="w-5 h-5 text-[#1D4ED8] shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-800">{doc.label}</p>
                <p className="text-xs text-slate-500 truncate mt-0.5">
                  {files[doc.key]?.name || 'Select JPG, PNG, WebP or PDF'}
                </p>
              </div>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                className="hidden"
                onChange={(e) =>
                  setFiles((prev) => ({
                    ...prev,
                    [doc.key]: e.target.files?.[0] || null,
                  }))
                }
              />
            </label>
          ))}
        </div>
      </section>

      <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
        <button
          type="submit"
          disabled={submitting}
          className="px-6 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
        >
          {submitting ? 'Submitting Application...' : 'Submit Admission Application'}
        </button>
      </div>
    </form>
  );
}

export function TrackApplicationPanel({
  initialAppNo = '',
  initialEmail = '',
  onToast,
  onSwitchToStudentReg,
}: {
  initialAppNo?: string;
  initialEmail?: string;
  onToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
  onSwitchToStudentReg: () => void;
}) {
  const [applicationNumber, setApplicationNumber] = useState(initialAppNo);
  const [email, setEmail] = useState(initialEmail);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    application: TrackedApplication;
    documents: Array<{ id: number; doc_type: string; original_filename: string; file_size: number }>;
  } | null>(null);

  const handleTrack = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const data = await apiRequest<{
        application: TrackedApplication;
        documents: Array<{ id: number; doc_type: string; original_filename: string; file_size: number }>;
      }>('/api/admissions/track', {
        method: 'POST',
        body: JSON.stringify({ applicationNumber, email }),
      });
      setResult(data);
    } catch (err) {
      setResult(null);
      onToast('error', 'Lookup Failed', err instanceof Error ? err.message : 'Application not found.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <form onSubmit={handleTrack} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div>
          <h2 className="text-xl font-bold text-[#0F2557]">Track Online Admission Status</h2>
          <p className="text-sm text-slate-600 mt-1">
            Enter your unique Application Number (for example, ADM-2026-1001) and registered email address.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Application Number</label>
            <input
              type="text"
              required
              value={applicationNumber}
              onChange={(e) => setApplicationNumber(e.target.value)}
              placeholder="ADM-2026-1001"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Registered Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="applicant1@example.edu"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          <p className="text-xs text-slate-500">
            Sample lookup: <span className="font-mono text-slate-700">ADM-2026-1001</span> · <span className="font-mono text-slate-700">applicant1@example.edu</span>
          </p>
          <button
            type="submit"
            disabled={loading}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Search className="w-4 h-4" />
            <span>{loading ? 'Checking...' : 'Check Status'}</span>
          </button>
        </div>
      </form>

      {result && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <p className="text-xs font-mono text-slate-500">{result.application.application_number}</p>
              <h3 className="text-lg font-bold text-slate-900 mt-0.5">{result.application.full_name}</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {result.application.department_name} · {result.application.preferred_course}
              </p>
            </div>
            <StatusIndicator status={result.application.status} />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
            <div>
              <p className="text-xs text-slate-500">SSLC Score</p>
              <p className="font-semibold tabular-nums text-slate-900">{result.application.sslc_percentage}%</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">HSC Score</p>
              <p className="font-semibold tabular-nums text-slate-900">{result.application.hsc_percentage}%</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Submitted On</p>
              <p className="font-semibold tabular-nums text-slate-900">{result.application.created_at.slice(0, 10)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Uploaded Docs</p>
              <p className="font-semibold tabular-nums text-slate-900">{result.documents.length} files</p>
            </div>
          </div>

          {result.application.admin_remarks && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5">
              <p className="text-xs font-semibold text-slate-700">Admissions Committee Remarks</p>
              <p className="text-sm text-slate-700 mt-1">{result.application.admin_remarks}</p>
            </div>
          )}

          {result.application.status === 'Rejected' && result.application.rejection_reason && (
            <div className="bg-rose-50 border border-rose-200 rounded-lg p-3.5">
              <p className="text-xs font-semibold text-rose-800">Rejection Reason</p>
              <p className="text-sm text-rose-700 mt-1">{result.application.rejection_reason}</p>
            </div>
          )}

          {result.application.status === 'Approved' && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-emerald-900">Admission Approved</p>
                <p className="text-xs text-emerald-800 mt-0.5">
                  {result.application.generated_reg_no
                    ? `Assigned Registration No: ${result.application.generated_reg_no}. You can activate or reset your student portal password via Student Registration.`
                    : 'Your application is approved. Proceed to Student Registration with your Application Number to activate your portal account.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onSwitchToStudentReg}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
              >
                Activate Student Account
              </button>
            </div>
          )}

          {result.documents.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-slate-700 mb-2">Submitted Documents</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {result.documents.map((d) => (
                  <div key={d.id} className="flex items-center gap-2 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                    <FileText className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                    <span className="truncate font-medium">{d.original_filename}</span>
                    <span className="text-slate-400 ml-auto tabular-nums">{Math.round(d.file_size / 1024)} KB</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
