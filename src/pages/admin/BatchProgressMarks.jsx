import React, { useState, useEffect, useMemo } from 'react';
import * as XLSX from 'xlsx';
import api from '../../api/client.js';
import { useAuth } from '../../context/AuthContext.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import Modal from '../../components/common/Modal.jsx';
import {
  BarChart3,
  GraduationCap,
  Search,
  Download,
  FileText,
  Printer,
  Pencil,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';

function formatBreakdown(defOrSem) {
  const sup = defOrSem?.supervisorScore ? `${defOrSem.supervisorScore.marks}/20` : '—/20';
  const ex1 = defOrSem?.examiner1Score ? `${defOrSem.examiner1Score.marks}/40` : '—/40';
  const ex2 = defOrSem?.examiner2Score ? `${defOrSem.examiner2Score.marks}/40` : '—/40';
  return `Sup ${sup} · Ex1 ${ex1} · Ex2 ${ex2}`;
}

function renderSemesterCell(semData, canEdit, onEditClick) {
  const allThree = Boolean(semData?.allThreeGraded);
  const hasMarks = allThree && typeof semData?.marks === 'number';
  const defenses = semData?.defenses || [];
  const hasAnyActivity =
    defenses.length > 0 || (semData?.result && semData.result !== 'NOT_SCHEDULED');
  const docsCount = `${semData?.docsApproved || 0}/${semData?.docsUploaded || 0}`;

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2 flex-wrap">
        <span className={`font-mono text-xs font-bold ${hasMarks ? 'text-gray-900' : 'text-gray-400'}`}>
          {hasMarks
            ? `${semData.marks}/100`
            : defenses.length > 0
            ? `Pending (${semData.gradingCount || 0}/3)`
            : '—'}
        </span>
        {hasAnyActivity && <StatusBadge status={hasMarks ? semData.result : 'PENDING'} />}
        {canEdit && (
          <button
            type="button"
            onClick={() => onEditClick(null)}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded transition-colors"
            title={`Edit Sem ${semData?.semesterNumber} Score`}
          >
            <Pencil className="w-2.5 h-2.5" />
            <span>Edit</span>
          </button>
        )}
      </div>

      {hasAnyActivity && (
        <div className="text-[10px] font-mono text-gray-600">
          {formatBreakdown(semData)}
        </div>
      )}

      {defenses.length > 1 && (
        <div className="space-y-0.5 pt-0.5 border-t border-gray-100">
          {defenses.map((d) => (
            <div key={d.presentationId} className="text-[10px] text-gray-500 flex items-center gap-1.5">
              <span className="font-mono font-bold text-gray-700">D{d.defenseNumber}:</span>
              <span>{d.allThreeGraded && d.marks !== null ? `${d.marks}/100` : `${d.gradingCount}/3`}</span>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => onEditClick(d)}
                  className="text-purple-700 hover:underline font-semibold"
                >
                  Edit
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="text-[11px] text-gray-500 flex items-center gap-1.5 flex-wrap">
        <span>Docs {docsCount}</span>
        {semData?.scheduledDate && (
          <span>· {new Date(semData.scheduledDate).toLocaleDateString()}</span>
        )}
      </div>
    </div>
  );
}

export default function BatchProgressMarks({ mode = 'admin' }) {
  const { activeAssignment } = useAuth();
  const isAdminMode = mode === 'admin';
  const coordinatorBatchId = activeAssignment?.batchId;

  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedBatchId, setSelectedBatchId] = useState('ALL');
  const [semesterView, setSemesterView] = useState('ALL'); // 'ALL' | '7' | '8'
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [downloadingPdf, setDownloadingPdf] = useState('');
  const [reportModalBatch, setReportModalBatch] = useState(null);

  // Admin Score Edit Modal state
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState(null);
  const [editForm, setEditForm] = useState({
    semesterNumber: 7,
    presentationId: null,
    supervisorMarks: '',
    examiner1Marks: '',
    examiner2Marks: '',
    result: 'PENDING',
    panelExaminers: '',
    comments: '',
  });
  const [savingScore, setSavingScore] = useState(false);
  const [editError, setEditError] = useState('');

  const fetchProgress = async () => {
    if (!isAdminMode && !coordinatorBatchId) {
      setBatches([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError('');
      const endpoint = isAdminMode
        ? '/admin/batch-progress'
        : `/coordinator/batch/${coordinatorBatchId}/scores`;
      const res = await api.get(endpoint);
      if (res.success) {
        setBatches(res.batches || []);
      }
    } catch (err) {
      setError(err.message || 'Failed to load batch marks and progress.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProgress();
  }, [isAdminMode, coordinatorBatchId]);

  const populateEditFormFromDef = (semData, specificDefense) => {
    const targetDef =
      specificDefense ||
      (semData?.defenses && semData.defenses.length > 0 ? semData.defenses[semData.defenses.length - 1] : null);
    const supVal = targetDef?.supervisorScore?.marks ?? semData?.supervisorScore?.marks ?? '';
    const ex1Val = targetDef?.examiner1Score?.marks ?? semData?.examiner1Score?.marks ?? '';
    const ex2Val = targetDef?.examiner2Score?.marks ?? semData?.examiner2Score?.marks ?? '';
    const resVal = targetDef?.result || semData?.result || 'PENDING';

    setEditForm({
      semesterNumber: semData?.semesterNumber || 7,
      presentationId: targetDef?.presentationId || semData?.presentationId || null,
      supervisorMarks: supVal !== '' ? String(supVal) : '',
      examiner1Marks: ex1Val !== '' ? String(ex1Val) : '',
      examiner2Marks: ex2Val !== '' ? String(ex2Val) : '',
      result: ['PASS', 'FAIL_IDEA', 'PENDING'].includes(resVal) ? resVal : 'PENDING',
      panelExaminers: targetDef?.panelExaminers || semData?.panelExaminers || '',
      comments: targetDef?.comments || semData?.comments || '',
    });
  };

  const openEditScoreModal = (group, semNum, specificDefense = null) => {
    const semData = semNum === 8 ? group.semester8 : group.semester7;
    setEditingGroup(group);
    setEditError('');
    populateEditFormFromDef(semData, specificDefense);
    setEditModalOpen(true);
  };

  const computeLiveComponentTotal = () => {
    const hasAny =
      editForm.supervisorMarks !== '' ||
      editForm.examiner1Marks !== '' ||
      editForm.examiner2Marks !== '';
    if (!hasAny) return { total: null, allThree: false };
    const s = Number(editForm.supervisorMarks || 0);
    const e1 = Number(editForm.examiner1Marks || 0);
    const e2 = Number(editForm.examiner2Marks || 0);
    const allThree =
      editForm.supervisorMarks !== '' &&
      editForm.examiner1Marks !== '' &&
      editForm.examiner2Marks !== '';
    return { total: Math.round((s + e1 + e2) * 100) / 100, allThree };
  };

  const handleComponentChange = (field, val) => {
    const next = { ...editForm, [field]: val };
    const allFilled =
      next.supervisorMarks !== '' &&
      next.examiner1Marks !== '' &&
      next.examiner2Marks !== '';
    if (allFilled) {
      const sum =
        Number(next.supervisorMarks) + Number(next.examiner1Marks) + Number(next.examiner2Marks);
      if (Number.isFinite(sum)) {
        next.result = sum >= 50 ? 'PASS' : 'FAIL_IDEA';
      }
    }
    setEditForm(next);
  };

  const handleSaveScore = async (e) => {
    e.preventDefault();
    if (!editingGroup) return;

    try {
      setSavingScore(true);
      setEditError('');
      setMessage('');

      const res = await api.put(`/admin/teams/${editingGroup.teamId}/score`, {
        semesterNumber: Number(editForm.semesterNumber),
        presentationId: editForm.presentationId,
        supervisorMarks: editForm.supervisorMarks !== '' ? Number(editForm.supervisorMarks) : undefined,
        examiner1Marks: editForm.examiner1Marks !== '' ? Number(editForm.examiner1Marks) : undefined,
        examiner2Marks: editForm.examiner2Marks !== '' ? Number(editForm.examiner2Marks) : undefined,
        result: editForm.result,
        panelExaminers: editForm.panelExaminers,
        comments: editForm.comments,
      });

      if (res.success) {
        setMessage(res.message);
        setEditModalOpen(false);
        await fetchProgress();
      }
    } catch (err) {
      setEditError(err.message || 'Failed to update score.');
    } finally {
      setSavingScore(false);
    }
  };

  const handleDownloadPdfReport = async (batchIdToDownload, fileLabel) => {
    try {
      const key = batchIdToDownload || 'ALL';
      setDownloadingPdf(key);
      setError('');
      const token = localStorage.getItem('fyp_token');
      const url = isAdminMode
        ? `/api/admin/reports/marks-pdf?batchId=${encodeURIComponent(key)}`
        : `/api/coordinator/batch/${encodeURIComponent(coordinatorBatchId)}/report-pdf`;

      const resp = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      if (!resp.ok) {
        let msg = 'Failed to generate PDF report.';
        try {
          const j = await resp.json();
          if (j?.message) msg = j.message;
        } catch {
          // ignore JSON parse failure
        }
        throw new Error(msg);
      }

      const blob = await resp.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      const safeName = (fileLabel || 'FYP_Marks_Report').replace(/[^a-zA-Z0-9_-]+/g, '_');
      a.download = `${safeName}_FYP_Marks_Report.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(blobUrl);
    } catch (err) {
      setError(err.message || 'Failed to download PDF marks report.');
    } finally {
      setDownloadingPdf('');
    }
  };

  const visibleBatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return batches
      .filter((b) => !isAdminMode || selectedBatchId === 'ALL' || b.batchId === selectedBatchId)
      .map((b) => {
        if (!q) return b;
        const filteredGroups = (b.groups || []).filter((g) => {
          const hay = [
            g.teamCode,
            g.projectTitle,
            g.supervisorName,
            ...(g.studentNames || []),
            ...(g.studentRegNos || []),
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          return hay.includes(q);
        });
        return { ...b, groups: filteredGroups };
      });
  }, [batches, isAdminMode, selectedBatchId, searchQuery]);

  const handleExportBatchExcel = (batch) => {
    const rows = (batch.groups || []).map((g) => ({
      'Batch': batch.name,
      'Team Code': g.teamCode,
      'Project Title': g.projectTitle,
      'Student Reg Nos': (g.studentRegNos || []).join(', '),
      'Student Names': (g.studentNames || []).join(', '),
      'Supervisor': g.supervisorName,
      'Current Semester': `Semester ${g.currentSemester}`,
      'Proposal Status': g.proposalStatus,
      'Sem 7 Docs (Approved/Total)': `${g.semester7?.docsApproved || 0}/${g.semester7?.docsUploaded || 0}`,
      'Sem 7 Sup (/20)': g.semester7?.supervisorScore ? g.semester7.supervisorScore.marks : '-',
      'Sem 7 Ex1 (/40)': g.semester7?.examiner1Score ? g.semester7.examiner1Score.marks : '-',
      'Sem 7 Ex2 (/40)': g.semester7?.examiner2Score ? g.semester7.examiner2Score.marks : '-',
      'Sem 7 Final (/100)':
        g.semester7?.allThreeGraded && typeof g.semester7?.marks === 'number'
          ? `${g.semester7.marks}/100`
          : `Pending (${g.semester7?.gradingCount || 0}/3)`,
      'Sem 7 Result': g.semester7?.result || 'NOT_SCHEDULED',
      'Sem 8 Docs (Approved/Total)': `${g.semester8?.docsApproved || 0}/${g.semester8?.docsUploaded || 0}`,
      'Sem 8 Sup (/20)': g.semester8?.supervisorScore ? g.semester8.supervisorScore.marks : '-',
      'Sem 8 Ex1 (/40)': g.semester8?.examiner1Score ? g.semester8.examiner1Score.marks : '-',
      'Sem 8 Ex2 (/40)': g.semester8?.examiner2Score ? g.semester8.examiner2Score.marks : '-',
      'Sem 8 Final (/100)':
        g.semester8?.allThreeGraded && typeof g.semester8?.marks === 'number'
          ? `${g.semester8.marks}/100`
          : `Pending (${g.semester8?.gradingCount || 0}/3)`,
      'Sem 8 Result': g.semester8?.result || 'NOT_SCHEDULED',
      'Combined Marks':
        g.overallMarks?.totalObtained !== null
          ? `${g.overallMarks.totalObtained}/${g.overallMarks.totalPossible}`
          : '-',
      'Overall Progress (%)': `${g.progressPercent}%`,
    }));

    const ws = XLSX.utils.json_to_sheet(rows.length > 0 ? rows : [{ Message: 'No groups in batch' }]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Marks & Progress');
    const safeName = (batch.name || 'batch').replace(/[^a-zA-Z0-9_-]+/g, '_');
    XLSX.writeFile(wb, `${safeName}_FYP_Marks_Progress.xlsx`);
  };

  const accentText = isAdminMode ? 'text-purple-700' : 'text-blue-700';
  const accentBtn = isAdminMode ? 'bg-purple-700 text-white' : 'bg-blue-700 text-white';
  const editingSemData = editingGroup
    ? editForm.semesterNumber === 8
      ? editingGroup.semester8
      : editingGroup.semester7
    : null;
  const liveScoreInfo = computeLiveComponentTotal();

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
            <BarChart3 className={`w-5 h-5 ${accentText}`} />
            {isAdminMode ? 'Marks & Progress' : 'Batch Scores & Progress'}
          </h2>

          {isAdminMode && batches.length > 0 && (
            <button
              type="button"
              disabled={downloadingPdf === 'ALL'}
              onClick={() => handleDownloadPdfReport('ALL', 'All_Batches')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-purple-700 text-white rounded-lg text-xs font-bold hover:bg-purple-800 disabled:opacity-50 transition-colors shrink-0"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>{downloadingPdf === 'ALL' ? 'Generating PDF...' : 'All Batches PDF Report'}</span>
            </button>
          )}
        </div>

        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {isAdminMode && (
              <select
                value={selectedBatchId}
                onChange={(e) => setSelectedBatchId(e.target.value)}
                className="px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs font-semibold text-gray-800 focus:ring-2 focus:ring-purple-500"
              >
                <option value="ALL">All Batches ({batches.length})</option>
                {batches.map((b) => (
                  <option key={b.batchId} value={b.batchId}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}

            <div className="inline-flex rounded-lg border border-gray-300 bg-gray-50 p-0.5">
              {[
                { id: 'ALL', label: 'All' },
                { id: '7', label: 'Sem 7' },
                { id: '8', label: 'Sem 8' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSemesterView(tab.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors ${
                    semesterView === tab.id
                      ? `${accentBtn} shadow-2xs`
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative flex-1 md:max-w-xs">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search team, reg no, student, supervisor..."
              className="w-full pl-9 pr-3 py-2 bg-white border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-purple-500"
            />
          </div>
        </div>
      </div>

      {message && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>{message}</span>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
          {error}
        </div>
      )}

      {loading ? (
        <div className="bg-white p-10 rounded-xl border border-gray-200 text-center text-xs text-gray-500">
          Loading...
        </div>
      ) : visibleBatches.length === 0 ? (
        <div className="bg-white p-10 rounded-xl border border-gray-200 text-center text-xs text-gray-500">
          No batches found.
        </div>
      ) : (
        <div className="space-y-5">
          {visibleBatches.map((batch) => (
            <div key={batch.batchId} className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
              {/* Batch Header Bar */}
              <div className="px-5 py-3.5 border-b border-gray-200 bg-slate-50/70 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
                <div className="flex flex-wrap items-center gap-2.5 text-xs text-gray-600">
                  <GraduationCap className={`w-4 h-4 ${accentText}`} />
                  <h3 className="text-sm font-bold text-gray-900">{batch.name}</h3>
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                      isAdminMode ? 'bg-purple-100 text-purple-800' : 'bg-blue-100 text-blue-800'
                    }`}
                  >
                    Sem {batch.currentSemester}
                  </span>
                  <span className="text-gray-400">·</span>
                  <span>
                    <strong className="text-gray-900">{batch.stats?.totalGroups || 0}</strong> Groups
                  </span>
                  {batch.stats?.sem7AvgMarks !== null && (
                    <>
                      <span className="text-gray-400">·</span>
                      <span>
                        Sem 7 Avg: <strong className="text-gray-900">{batch.stats.sem7AvgMarks}/100</strong>
                      </span>
                    </>
                  )}
                  {batch.stats?.sem8AvgMarks !== null && (
                    <>
                      <span className="text-gray-400">·</span>
                      <span>
                        Sem 8 Avg: <strong className="text-gray-900">{batch.stats.sem8AvgMarks}/100</strong>
                      </span>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setReportModalBatch(batch)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-gray-300 text-gray-800 rounded-lg text-xs font-semibold hover:bg-gray-100 transition-colors"
                  >
                    <Printer className="w-3.5 h-3.5 text-gray-700" />
                    <span>Report Sheet</span>
                  </button>

                  <button
                    type="button"
                    disabled={downloadingPdf === batch.batchId}
                    onClick={() => handleDownloadPdfReport(batch.batchId, batch.name)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors disabled:opacity-50 ${
                      isAdminMode
                        ? 'bg-purple-700 text-white hover:bg-purple-800'
                        : 'bg-blue-700 text-white hover:bg-blue-800'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{downloadingPdf === batch.batchId ? 'Generating...' : 'PDF Report'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleExportBatchExcel(batch)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-gray-300 text-gray-800 rounded-lg text-xs font-semibold hover:bg-gray-100 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Export Excel</span>
                  </button>
                </div>
              </div>

              {/* Group Progress & Marks Table */}
              {batch.groups.length === 0 ? (
                <div className="p-8 text-center text-xs text-gray-500">
                  No groups found in this batch.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-gray-50 border-b border-gray-200 text-[11px] font-bold uppercase tracking-wider text-gray-500">
                        <th className="py-2.5 px-4">Group</th>
                        <th className="py-2.5 px-4">Students</th>
                        <th className="py-2.5 px-4">Supervisor</th>
                        {(semesterView === 'ALL' || semesterView === '7') && (
                          <th className="py-2.5 px-4">Sem 7 (20+40+40)</th>
                        )}
                        {(semesterView === 'ALL' || semesterView === '8') && (
                          <th className="py-2.5 px-4">Sem 8 (20+40+40)</th>
                        )}
                        <th className="py-2.5 px-4">Progress &amp; Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200 text-xs">
                      {batch.groups.map((g) => (
                        <tr key={g.teamId} className="hover:bg-slate-50/70 transition-colors align-top">
                          {/* Group */}
                          <td className="py-3 px-4 min-w-[190px]">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-blue-800 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded">
                                {g.teamCode}
                              </span>
                              <StatusBadge status={g.proposalStatus} />
                            </div>
                            <div className="font-medium text-gray-900 mt-1.5 leading-snug">
                              {g.projectTitle}
                            </div>
                          </td>

                          {/* Students */}
                          <td className="py-3 px-4 min-w-[170px]">
                            <div className="space-y-1">
                              {(g.studentNames || []).map((name, idx) => (
                                <div key={idx}>
                                  <span className="font-medium text-gray-900">{name}</span>
                                  {g.studentRegNos?.[idx] && (
                                    <span className="block font-mono text-[11px] text-gray-500">
                                      {g.studentRegNos[idx]}
                                    </span>
                                  )}
                                </div>
                              ))}
                              {(!g.studentNames || g.studentNames.length === 0) && (
                                <span className="text-gray-400">—</span>
                              )}
                            </div>
                          </td>

                          {/* Supervisor */}
                          <td className="py-3 px-4 min-w-[130px] font-medium text-gray-800">
                            {g.supervisorName}
                          </td>

                          {/* Semester 7 */}
                          {(semesterView === 'ALL' || semesterView === '7') && (
                            <td className="py-3 px-4 min-w-[205px]">
                              {renderSemesterCell(g.semester7, isAdminMode, (def) =>
                                openEditScoreModal(g, 7, def)
                              )}
                            </td>
                          )}

                          {/* Semester 8 */}
                          {(semesterView === 'ALL' || semesterView === '8') && (
                            <td className="py-3 px-4 min-w-[205px]">
                              {renderSemesterCell(g.semester8, isAdminMode, (def) =>
                                openEditScoreModal(g, 8, def)
                              )}
                            </td>
                          )}

                          {/* Overall Progress & Total */}
                          <td className="py-3 px-4 min-w-[155px]">
                            <div className="space-y-1.5">
                              <div className="flex items-center gap-2">
                                <div className="flex-1 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${
                                      g.progressPercent >= 80
                                        ? 'bg-emerald-600'
                                        : g.progressPercent >= 45
                                        ? 'bg-blue-600'
                                        : 'bg-amber-500'
                                    }`}
                                    style={{ width: `${g.progressPercent}%` }}
                                  />
                                </div>
                                <span className="font-mono text-[11px] font-bold text-gray-700 tabular-nums">
                                  {g.progressPercent}%
                                </span>
                              </div>

                              <div className="font-mono text-xs font-bold text-gray-900">
                                {g.overallMarks?.totalObtained !== null
                                  ? `${g.overallMarks.totalObtained}/${g.overallMarks.totalPossible} (${g.overallMarks.percentage}%)`
                                  : '—'}
                              </div>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Printable Official Marks Report Preview Modal */}
      <Modal
        isOpen={Boolean(reportModalBatch)}
        onClose={() => setReportModalBatch(null)}
        title={`Official Marks Report — ${reportModalBatch?.name || ''}`}
        maxWidth="max-w-4xl"
      >
        {reportModalBatch && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-gray-200">
              <div className="text-xs text-gray-600 space-y-0.5">
                <div className="text-sm font-bold text-gray-900">
                  {reportModalBatch.name} ({reportModalBatch.program || 'BS'} · {reportModalBatch.academicYear})
                </div>
                <div>
                  Evaluators: Supervisor (20) + Examiner 1 (40) + Examiner 2 (40) = 100 Total
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadPdfReport(reportModalBatch.batchId, reportModalBatch.name)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-purple-700 text-white rounded-lg text-xs font-bold hover:bg-purple-800"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-gray-300 text-gray-800 rounded-lg text-xs font-semibold hover:bg-gray-50"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto border border-gray-200 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-gray-100 border-b border-gray-200 text-[10px] font-bold uppercase text-gray-600">
                    <th className="py-2 px-3">Team</th>
                    <th className="py-2 px-3">Students</th>
                    <th className="py-2 px-3">Supervisor</th>
                    <th className="py-2 px-3">Sem 7 Breakdown &amp; Total</th>
                    <th className="py-2 px-3">Sem 8 Breakdown &amp; Total</th>
                    <th className="py-2 px-3">Overall</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {(reportModalBatch.groups || []).map((g) => (
                    <tr key={g.teamId}>
                      <td className="py-2 px-3 font-mono font-bold text-gray-900">{g.teamCode}</td>
                      <td className="py-2 px-3 text-gray-700">
                        {(g.studentNames || []).join(', ')}
                        {g.studentRegNos?.length > 0 && (
                          <div className="font-mono text-[10px] text-gray-500">{g.studentRegNos.join(', ')}</div>
                        )}
                      </td>
                      <td className="py-2 px-3 text-gray-700">{g.supervisorName}</td>
                      <td className="py-2 px-3 font-mono text-[11px]">
                        <div className="font-bold text-gray-900">
                          {g.semester7?.allThreeGraded && g.semester7?.marks !== null
                            ? `${g.semester7.marks}/100 (${g.semester7.result})`
                            : g.semester7?.defensesCount > 0
                            ? `Pending (${g.semester7.gradingCount}/3)`
                            : '—'}
                        </div>
                        <div className="text-[10px] text-gray-500">{formatBreakdown(g.semester7)}</div>
                      </td>
                      <td className="py-2 px-3 font-mono text-[11px]">
                        <div className="font-bold text-gray-900">
                          {g.semester8?.allThreeGraded && g.semester8?.marks !== null
                            ? `${g.semester8.marks}/100 (${g.semester8.result})`
                            : g.semester8?.defensesCount > 0
                            ? `Pending (${g.semester8.gradingCount}/3)`
                            : '—'}
                        </div>
                        <div className="text-[10px] text-gray-500">{formatBreakdown(g.semester8)}</div>
                      </td>
                      <td className="py-2 px-3 font-mono font-bold text-gray-900">
                        {g.overallMarks?.totalObtained !== null
                          ? `${g.overallMarks.totalObtained}/${g.overallMarks.totalPossible}`
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      {/* Super Admin Score Edit Modal */}
      {isAdminMode && (
        <Modal
          isOpen={editModalOpen}
          onClose={() => setEditModalOpen(false)}
          title={`Edit Score — ${editingGroup?.teamCode || 'Group'} (Sem ${editForm.semesterNumber})`}
        >
          {editingGroup && (
            <form onSubmit={handleSaveScore} className="space-y-4">
              <div className="p-3 bg-gray-50 border border-gray-200 rounded-lg text-xs space-y-1">
                <div className="font-bold text-gray-900">{editingGroup.projectTitle}</div>
                <div className="text-gray-600">
                  Students: {(editingGroup.studentNames || []).join(', ')} ({(editingGroup.studentRegNos || []).join(', ')})
                </div>
                <div className="text-gray-600">Supervisor: {editingGroup.supervisorName}</div>
              </div>

              {editingSemData?.defenses && editingSemData.defenses.length > 1 && (
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                    Defense Session
                  </label>
                  <select
                    value={editForm.presentationId || ''}
                    onChange={(e) => {
                      const def = editingSemData.defenses.find((d) => d.presentationId === e.target.value);
                      if (def) populateEditFormFromDef(editingSemData, def);
                    }}
                    className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs font-semibold focus:ring-2 focus:ring-purple-500"
                  >
                    {editingSemData.defenses.map((d) => (
                      <option key={d.presentationId} value={d.presentationId}>
                        Defense #{d.defenseNumber} — {d.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {editError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                  <span>{editError}</span>
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-700 mb-1">
                    Supervisor (/20)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="20"
                    step="0.5"
                    value={editForm.supervisorMarks}
                    onChange={(e) => handleComponentChange('supervisorMarks', e.target.value)}
                    placeholder="0-20"
                    className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-700 mb-1">
                    Examiner 1 (/40)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="40"
                    step="0.5"
                    value={editForm.examiner1Marks}
                    onChange={(e) => handleComponentChange('examiner1Marks', e.target.value)}
                    placeholder="0-40"
                    className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-700 mb-1">
                    Examiner 2 (/40)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="40"
                    step="0.5"
                    value={editForm.examiner2Marks}
                    onChange={(e) => handleComponentChange('examiner2Marks', e.target.value)}
                    placeholder="0-40"
                    className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-purple-50 border border-purple-200 flex items-center justify-between text-xs">
                <span className="font-semibold text-purple-900">Combined Total (20 + 40 + 40):</span>
                <span className="font-mono font-bold text-purple-950">
                  {liveScoreInfo.total !== null
                    ? `${liveScoreInfo.total} / 100 ${liveScoreInfo.allThree ? '(Complete)' : '(Partial)'}`
                    : '— / 100'}
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                  Evaluation Result *
                </label>
                <select
                  value={editForm.result}
                  onChange={(e) => setEditForm({ ...editForm, result: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs font-semibold focus:ring-2 focus:ring-purple-500"
                >
                  <option value="PASS">PASS</option>
                  <option value="FAIL_IDEA">FAIL_IDEA</option>
                  <option value="PENDING">PENDING</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                  Panel Examiners / Notes (Optional)
                </label>
                <input
                  type="text"
                  value={editForm.panelExaminers}
                  onChange={(e) => setEditForm({ ...editForm, panelExaminers: e.target.value })}
                  placeholder="Consulted panel members..."
                  className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                  Remarks (Optional)
                </label>
                <textarea
                  rows={2}
                  value={editForm.comments}
                  onChange={(e) => setEditForm({ ...editForm, comments: e.target.value })}
                  placeholder="Score adjustment or evaluation remarks..."
                  className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingScore}
                  className="px-4 py-2 text-xs font-bold bg-purple-700 text-white rounded-lg hover:bg-purple-800 disabled:opacity-50"
                >
                  {savingScore ? 'Saving...' : 'Save Score'}
                </button>
              </div>
            </form>
          )}
        </Modal>
      )}
    </div>
  );
}
