import { useEffect, useState } from 'react';
import { Search, Eye, Download, FileSpreadsheet, UserPlus, CheckCircle2, XCircle, Clock, X, FileText } from 'lucide-react';
import { apiFetchBlob, apiRequest } from '../../lib/api.ts';
import type { Department } from '../../types.ts';
import { StatusIndicator } from '../StatusIndicator.tsx';

interface ApplicationRow {
  id: number;
  application_number: string;
  full_name: string;
  date_of_birth: string;
  gender: string;
  email: string;
  mobile_number: string;
  address: string;
  parent_name: string;
  parent_phone: string;
  sslc_percentage: number;
  hsc_percentage: number;
  school_name: string;
  board_of_education: string;
  passing_year: number;
  preferred_department_id: number;
  department_code: string;
  department_name: string;
  preferred_course: string;
  status: string;
  admin_remarks: string;
  rejection_reason: string;
  student_user_id: number | null;
  generated_reg_no: string | null;
  created_at: string;
}

interface DocRow {
  id: number;
  doc_type: string;
  original_filename: string;
  mime_type: string;
  file_size: number;
}

export function AdminAdmissionManagement({
  departments,
  onToast,
}: {
  departments: Department[];
  onToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}) {
  const [applications, setApplications] = useState<ApplicationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [detail, setDetail] = useState<{ application: ApplicationRow; documents: DocRow[] } | null>(null);
  const [remarks, setRemarks] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [docPreviewUrl, setDocPreviewUrl] = useState<{ url: string; name: string; mime: string } | null>(null);

  const [createStudentModal, setCreateStudentModal] = useState(false);
  const [studentSetup, setStudentSetup] = useState({
    yearOfStudy: '1',
    semester: '1',
    section: 'A',
    initialPassword: 'Student@2026',
  });

  const loadApplications = () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (deptFilter !== 'all') params.set('departmentId', deptFilter);
    if (statusFilter !== 'all') params.set('status', statusFilter);

    apiRequest<{ applications: ApplicationRow[] }>(`/api/admissions?${params.toString()}`)
      .then((res) => setApplications(res.applications))
      .catch((err) => onToast('error', 'Load Error', err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadApplications();
  }, [deptFilter, statusFilter]);

  const openDetail = async (id: number) => {
    try {
      const data = await apiRequest<{ application: ApplicationRow; documents: DocRow[] }>(`/api/admissions/${id}`);
      setDetail(data);
      setRemarks(data.application.admin_remarks || '');
      setRejectionReason(data.application.rejection_reason || '');
      setDocPreviewUrl(null);
    } catch (err) {
      onToast('error', 'Unable to open application', err instanceof Error ? err.message : '');
    }
  };

  const handleStatusChange = async (newStatus: string) => {
    if (!detail) return;
    if (newStatus === 'Rejected' && !rejectionReason.trim()) {
      onToast('error', 'Rejection Reason Required', 'Please specify a rejection reason before rejecting.');
      return;
    }
    try {
      const res = await apiRequest<{ message: string }>(`/api/admissions/${detail.application.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: newStatus,
          adminRemarks: remarks,
          rejectionReason,
        }),
      });
      onToast('success', 'Status Updated', res.message);
      await openDetail(detail.application.id);
      loadApplications();
    } catch (err) {
      onToast('error', 'Update Failed', err instanceof Error ? err.message : '');
    }
  };

  const handleCreateStudent = async () => {
    if (!detail) return;
    try {
      const res = await apiRequest<{ message: string; registrationNumber: string }>(
        `/api/admissions/${detail.application.id}/create-student`,
        {
          method: 'POST',
          body: JSON.stringify(studentSetup),
        }
      );
      onToast('success', 'Student Account Created', `${res.message} Login email: ${detail.application.email}`);
      setCreateStudentModal(false);
      await openDetail(detail.application.id);
      loadApplications();
    } catch (err) {
      onToast('error', 'Creation Failed', err instanceof Error ? err.message : '');
    }
  };

  const handlePreviewDocument = async (doc: DocRow) => {
    try {
      const blob = await apiFetchBlob(`/api/admissions/documents/${doc.id}`);
      if (docPreviewUrl?.url) {
        URL.revokeObjectURL(docPreviewUrl.url);
      }
      const url = URL.createObjectURL(blob);
      setDocPreviewUrl({ url, name: doc.original_filename, mime: doc.mime_type });
    } catch (err) {
      onToast('error', 'Document Error', err instanceof Error ? err.message : '');
    }
  };

  const handleExportCsv = async () => {
    try {
      const blob = await apiFetchBlob('/api/admissions/export/csv');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'smart_campus_admissions.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onToast('success', 'Export Complete', 'Admission records exported as CSV.');
    } catch (err) {
      onToast('error', 'Export Failed', err instanceof Error ? err.message : '');
    }
  };

  const handleDownloadSummary = (app: ApplicationRow) => {
    const content = [
      `SMART CAMPUS — ADMISSION APPLICATION RECORD`,
      `Application Number: ${app.application_number}`,
      `Status: ${app.status}`,
      `Generated Registration No: ${app.generated_reg_no || 'Not assigned yet'}`,
      `--------------------------------------------------`,
      `Applicant Name: ${app.full_name}`,
      `Date of Birth: ${app.date_of_birth} (${app.gender})`,
      `Email: ${app.email}`,
      `Mobile: ${app.mobile_number}`,
      `Address: ${app.address}`,
      `Parent/Guardian: ${app.parent_name} (${app.parent_phone})`,
      `--------------------------------------------------`,
      `School: ${app.school_name} (${app.board_of_education}, ${app.passing_year})`,
      `SSLC %: ${app.sslc_percentage}% | HSC %: ${app.hsc_percentage}%`,
      `Preferred Department: ${app.department_name}`,
      `Preferred Course: ${app.preferred_course}`,
      `Admin Remarks: ${app.admin_remarks || 'None'}`,
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${app.application_number}_summary.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2557]">Admission Management</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Review online applications, verify uploaded documents, approve/reject candidates, and provision student accounts.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg inline-flex items-center gap-2 self-start whitespace-nowrap"
        >
          <FileSpreadsheet className="w-4 h-4 text-[#1D4ED8]" />
          <span>Export Admissions CSV</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="Submitted">Submitted</option>
            <option value="Under Review">Under Review</option>
            <option value="Approved">Approved</option>
            <option value="Waitlisted">Waitlisted</option>
            <option value="Rejected">Rejected</option>
          </select>

          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white"
          >
            <option value="all">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadApplications();
          }}
          className="flex items-center gap-2"
        >
          <div className="relative flex-1 sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search app #, applicant name, email..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>
          <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg whitespace-nowrap">
            Search
          </button>
        </form>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Application No.</th>
                <th className="py-3 px-4">Applicant Name</th>
                <th className="py-3 px-4">Email &amp; Phone</th>
                <th className="py-3 px-4">Preferred Dept</th>
                <th className="py-3 px-4">HSC %</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    Loading admission applications...
                  </td>
                </tr>
              ) : applications.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    No applications found.
                  </td>
                </tr>
              ) : (
                applications.map((app) => (
                  <tr key={app.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#0F2557] whitespace-nowrap">
                      {app.application_number}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{app.full_name}</p>
                      {app.generated_reg_no && (
                        <p className="text-[11px] font-mono text-emerald-700">Student: {app.generated_reg_no}</p>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-xs text-slate-800">{app.email}</p>
                      <p className="text-xs text-slate-500 tabular-nums">{app.mobile_number}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">{app.department_code}</td>
                    <td className="py-3 px-4 text-xs font-semibold tabular-nums text-slate-900">{app.hsc_percentage}%</td>
                    <td className="py-3 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">{app.created_at.slice(0, 10)}</td>
                    <td className="py-3 px-4">
                      <StatusIndicator status={app.status} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openDetail(app.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] bg-blue-50 hover:bg-blue-100 rounded-lg whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Review</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Applicant Profile & Review Modal */}
      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs font-mono font-semibold text-[#1D4ED8]">{detail.application.application_number}</p>
                <h3 className="text-xl font-bold text-[#0F2557] mt-0.5">{detail.application.full_name}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {detail.application.department_name} · {detail.application.preferred_course}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <StatusIndicator status={detail.application.status} />
                <button
                  type="button"
                  onClick={() => handleDownloadSummary(detail.application)}
                  className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50 inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Details</span>
                </button>
                <button type="button" onClick={() => setDetail(null)} className="text-slate-400 hover:text-slate-700">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-500">Personal &amp; Guardian Details</h4>
                <p><span className="text-slate-500">Email:</span> {detail.application.email}</p>
                <p><span className="text-slate-500">Mobile:</span> {detail.application.mobile_number}</p>
                <p><span className="text-slate-500">DOB / Gender:</span> {detail.application.date_of_birth} · {detail.application.gender}</p>
                <p><span className="text-slate-500">Parent:</span> {detail.application.parent_name} ({detail.application.parent_phone})</p>
                <p><span className="text-slate-500">Address:</span> {detail.application.address}</p>
              </div>
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-500">Academic Record</h4>
                <p><span className="text-slate-500">School:</span> {detail.application.school_name}</p>
                <p><span className="text-slate-500">Board / Year:</span> {detail.application.board_of_education} · {detail.application.passing_year}</p>
                <p className="tabular-nums"><span className="text-slate-500">SSLC %:</span> <span className="font-bold">{detail.application.sslc_percentage}%</span></p>
                <p className="tabular-nums"><span className="text-slate-500">HSC %:</span> <span className="font-bold">{detail.application.hsc_percentage}%</span></p>
                {detail.application.generated_reg_no && (
                  <p className="font-mono text-xs text-emerald-700 font-semibold">
                    Student Account Created: {detail.application.generated_reg_no}
                  </p>
                )}
              </div>
            </div>

            {/* Uploaded Documents */}
            <div className="border-t border-slate-200 pt-4 space-y-3">
              <h4 className="text-xs font-bold text-slate-700">Uploaded Documents (Click to View Securely)</h4>
              {detail.documents.length === 0 ? (
                <p className="text-xs text-slate-500">No documents attached.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {detail.documents.map((doc) => (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => handlePreviewDocument(doc)}
                      className="text-left p-2.5 border border-slate-200 hover:border-[#1D4ED8] rounded-lg bg-slate-50 hover:bg-blue-50/40 transition-colors flex items-center gap-2"
                    >
                      <FileText className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-800 capitalize truncate">
                          {doc.doc_type.replace('_', ' ')}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">{doc.original_filename}</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {docPreviewUrl && (
                <div className="border border-slate-200 rounded-lg p-3 bg-slate-50 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-800">{docPreviewUrl.name}</span>
                    <button
                      type="button"
                      onClick={() => setDocPreviewUrl(null)}
                      className="text-xs text-slate-500 hover:text-slate-900"
                    >
                      Close Preview
                    </button>
                  </div>
                  {docPreviewUrl.mime.startsWith('image/') ? (
                    <img
                      src={docPreviewUrl.url}
                      alt={docPreviewUrl.name}
                      className="max-h-72 rounded border border-slate-200 mx-auto object-contain bg-white"
                    />
                  ) : (
                    <iframe
                      src={docPreviewUrl.url}
                      title={docPreviewUrl.name}
                      className="w-full h-72 rounded border border-slate-200 bg-white"
                    />
                  )}
                </div>
              )}
            </div>

            {/* Admin Review Actions */}
            <div className="border-t border-slate-200 pt-4 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Admin Remarks</label>
                  <textarea
                    rows={2}
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="Verification notes for admission committee..."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Rejection Reason <span className="font-normal text-slate-400">(required if rejecting)</span>
                  </label>
                  <textarea
                    rows={2}
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    placeholder="State clear reason if declining admission..."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleStatusChange('Under Review')}
                    className="px-3.5 py-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-lg inline-flex items-center gap-1.5"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>Mark Under Review</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStatusChange('Waitlisted')}
                    className="px-3.5 py-2 text-xs font-semibold text-blue-800 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg"
                  >
                    Waitlist
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStatusChange('Approved')}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approve Application</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStatusChange('Rejected')}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg inline-flex items-center gap-1.5"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Reject Application</span>
                  </button>
                </div>

                {!detail.application.student_user_id && detail.application.status === 'Approved' && (
                  <button
                    type="button"
                    onClick={() => setCreateStudentModal(true)}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0F2557] hover:bg-[#163375] rounded-lg inline-flex items-center gap-1.5"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Create Student Account</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Provision Student Account Modal */}
      {createStudentModal && detail && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-[#0F2557]">Create Student Account</h3>
            <p className="text-xs text-slate-600">
              Generates a unique registration number for <span className="font-semibold">{detail.application.full_name}</span> in {detail.application.department_name}.
            </p>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Year</label>
                <select
                  value={studentSetup.yearOfStudy}
                  onChange={(e) => setStudentSetup({ ...studentSetup, yearOfStudy: e.target.value })}
                  className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="1">1</option>
                  <option value="2">2</option>
                  <option value="3">3</option>
                  <option value="4">4</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Semester</label>
                <select
                  value={studentSetup.semester}
                  onChange={(e) => setStudentSetup({ ...studentSetup, semester: e.target.value })}
                  className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Section</label>
                <select
                  value={studentSetup.section}
                  onChange={(e) => setStudentSetup({ ...studentSetup, section: e.target.value })}
                  className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="A">A</option>
                  <option value="B">B</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Initial Portal Password</label>
              <input
                type="text"
                value={studentSetup.initialPassword}
                onChange={(e) => setStudentSetup({ ...studentSetup, initialPassword: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setCreateStudentModal(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg">
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateStudent}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
              >
                Create &amp; Activate
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
