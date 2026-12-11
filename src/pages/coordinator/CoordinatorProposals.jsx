import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import api from '../../api/client.js';
import DataTable from '../../components/common/DataTable.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import Modal from '../../components/common/Modal.jsx';
import SignaturePreview from '../../components/common/SignaturePreview.jsx';
import {
  FileText,
  CheckCircle2,
  AlertCircle,
  FileSignature,
  Stamp,
  Clock,
  Eye,
  ShieldCheck,
  Lock,
  Layers,
  Filter,
  Download,
} from 'lucide-react';

export default function CoordinatorProposals() {
  const { activeAssignment, user } = useAuth();
  const [activeTab, setActiveTab] = useState('documents'); // 'documents' | 'proposals'
  const [proposals, setProposals] = useState([]);
  const [batchDocuments, setBatchDocuments] = useState([]);
  const [selectedProposal, setSelectedProposal] = useState(null);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [decision, setDecision] = useState('APPROVE');
  const [feedback, setFeedback] = useState('');
  const [teamDocuments, setTeamDocuments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [signingDocId, setSigningDocId] = useState(null);
  const [docFilter, setDocFilter] = useState('ALL'); // 'ALL' | 'PENDING_STAMP' | 'APPROVED'
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const batchId = activeAssignment?.batchId;

  const fetchProposals = async () => {
    if (!batchId) return;
    try {
      const res = await api.get(`/coordinator/batch/${batchId}/proposals`);
      if (res.success) {
        setProposals(res.proposals || []);
      }
    } catch (err) {
      console.warn('Fetch proposals error:', err.message);
    }
  };

  const fetchBatchDocuments = async () => {
    if (!batchId) return;
    try {
      const res = await api.get(`/coordinator/batch/${batchId}/documents`);
      if (res.success) {
        setBatchDocuments(res.documents || []);
      }
    } catch (err) {
      console.warn('Fetch batch documents error:', err.message);
    }
  };

  useEffect(() => {
    fetchProposals();
    fetchBatchDocuments();
  }, [batchId]);

  const handleOpenReview = async (prop) => {
    setSelectedProposal(prop);
    setDecision('APPROVE');
    setFeedback(prop.coordinatorFeedback || '');
    setReviewModalOpen(true);

    try {
      const docsRes = await api.get(`/teams/${prop.teamId}/documents`);
      if (docsRes.success) {
        setTeamDocuments(docsRes.documents || []);
      }
    } catch {}
  };

  const handleProposalDecision = async (e) => {
    e.preventDefault();
    if (!selectedProposal) return;

    try {
      setLoading(true);
      setError('');
      setMessage('');

      const propId = selectedProposal._id || selectedProposal.id;
      const res = await api.post(`/coordinator/proposals/${propId}/review`, {
        decision,
        feedback,
      });

      if (res.success) {
        setMessage(res.message);
        setReviewModalOpen(false);
        await fetchProposals();
        await fetchBatchDocuments();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSignAndStampDocument = async (docId) => {
    try {
      setSigningDocId(docId);
      setError('');
      setMessage('');

      const res = await api.post(`/coordinator/documents/${docId}/sign`, {
        comments: 'Officially verified and stamped by Batch Coordinator.',
      });

      if (res.success) {
        setMessage(res.message);
        await fetchBatchDocuments();
        if (selectedProposal) {
          const docsRes = await api.get(`/teams/${selectedProposal.teamId}/documents`);
          if (docsRes.success) {
            setTeamDocuments(docsRes.documents || []);
          }
        }
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSigningDocId(null);
    }
  };

  const pendingCoordinatorStampCount = batchDocuments.filter(
    (d) => d.status === 'SUPERVISOR_SIGNED' && !d.coordinatorApproval
  ).length;

  const fullyDualStampedCount = batchDocuments.filter(
    (d) => d.status === 'APPROVED' || (d.supervisorApproval && d.coordinatorApproval)
  ).length;

  const filteredDocuments = batchDocuments.filter((d) => {
    if (docFilter === 'PENDING_STAMP') {
      return d.status === 'SUPERVISOR_SIGNED' && !d.coordinatorApproval;
    }
    if (docFilter === 'APPROVED') {
      return d.status === 'APPROVED' || (d.supervisorApproval && d.coordinatorApproval);
    }
    return true;
  });

  const columns = [
    {
      header: 'Team',
      accessor: 'teamCode',
      className: 'font-mono font-bold text-blue-800',
    },
    {
      header: 'Student Reg No',
      render: (p) =>
        p.studentRegNos && p.studentRegNos.length > 0 ? (
          <div className="flex flex-col gap-0.5">
            {p.studentRegNos.map((reg, idx) => (
              <span
                key={idx}
                className="font-mono text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded w-fit"
              >
                {reg}
              </span>
            ))}
          </div>
        ) : (
          <span className="text-xs text-gray-400">—</span>
        ),
    },
    {
      header: 'Project Title',
      accessor: 'title',
      className: 'font-semibold text-gray-900 max-w-xs truncate',
    },
    {
      header: 'AI Similarity',
      render: (p) => (
        <span
          className={`font-mono text-xs font-bold px-2 py-0.5 rounded ${
            p.similarityScore >= 60 ? 'bg-rose-100 text-rose-800' : 'bg-blue-100 text-blue-800'
          }`}
        >
          {p.similarityScore || 0}%
        </span>
      ),
    },
    {
      header: 'Status',
      render: (p) => <StatusBadge status={p.status} />,
    },
    {
      header: 'Actions',
      render: (p) => (
        <button
          onClick={() => handleOpenReview(p)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 shadow-2xs"
        >
          <Eye className="w-3.5 h-3.5 text-blue-600" />
          <span>Review & Endorse</span>
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
          <Stamp className="w-5 h-5 text-blue-700" />
          Deliverables &amp; Proposals
        </h2>

        {/* Tab Switcher */}
        <div className="flex items-center gap-1.5 p-1 bg-gray-100 rounded-lg border border-gray-200">
          <button
            type="button"
            onClick={() => setActiveTab('documents')}
            className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'documents'
                ? 'bg-white text-blue-700 shadow-2xs'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Documents</span>
            {pendingCoordinatorStampCount > 0 && (
              <span className="px-1.5 py-0.2 bg-amber-500 text-white rounded-full text-[10px] font-black">
                {pendingCoordinatorStampCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('proposals')}
            className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'proposals'
                ? 'bg-white text-blue-700 shadow-2xs'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Proposals ({proposals.length})</span>
          </button>
        </div>
      </div>

      {message && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>{message}</span>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* TAB 1: BATCH DELIVERABLES & DUAL-STAMPING */}
      {activeTab === 'documents' && (
        <div className="space-y-4">
          {/* Metrics summary bar */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs">
              <div className="text-[11px] font-bold text-gray-500 uppercase">Total Documents</div>
              <div className="text-xl font-black text-gray-900 mt-1">{batchDocuments.length}</div>
            </div>
            <div className={`p-4 rounded-xl border shadow-2xs ${pendingCoordinatorStampCount > 0 ? 'bg-amber-50 border-amber-300' : 'bg-white border-gray-200'}`}>
              <div className="text-[11px] font-bold text-amber-800 uppercase flex items-center justify-between">
                <span>Pending Stamp</span>
                <Clock className="w-3.5 h-3.5" />
              </div>
              <div className="text-xl font-black text-amber-900 mt-1">{pendingCoordinatorStampCount}</div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs">
              <div className="text-[11px] font-bold text-emerald-700 uppercase flex items-center justify-between">
                <span>Dual-Stamped</span>
                <ShieldCheck className="w-3.5 h-3.5" />
              </div>
              <div className="text-xl font-black text-emerald-800 mt-1">{fullyDualStampedCount}</div>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-3 rounded-xl border border-gray-200">
            <div className="flex items-center gap-1.5">
              <Filter className="w-4 h-4 text-gray-500" />
              <span className="text-xs font-bold text-gray-700">Filter</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setDocFilter('ALL')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                  docFilter === 'ALL'
                    ? 'bg-blue-700 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                All ({batchDocuments.length})
              </button>
              <button
                type="button"
                onClick={() => setDocFilter('PENDING_STAMP')}
                className={`px-3 py-1 rounded-lg text-xs font-bold ${
                  docFilter === 'PENDING_STAMP'
                    ? 'bg-amber-600 text-white'
                    : 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                }`}
              >
                Pending Stamp ({pendingCoordinatorStampCount})
              </button>
              <button
                type="button"
                onClick={() => setDocFilter('APPROVED')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                  docFilter === 'APPROVED'
                    ? 'bg-emerald-700 text-white'
                    : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                }`}
              >
                Dual-Stamped ({fullyDualStampedCount})
              </button>
            </div>
          </div>

          {filteredDocuments.length === 0 ? (
            <div className="bg-white p-10 rounded-xl border border-gray-200 text-center text-sm text-gray-500 shadow-xs">
              No documents found.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredDocuments.map((doc) => {
                const hasSupervisorSig = !!doc.supervisorApproval;
                const hasCoordinatorStamp = !!doc.coordinatorApproval;
                const isReadyForCoordinatorStamp = doc.status === 'SUPERVISOR_SIGNED' && !hasCoordinatorStamp;

                return (
                  <div
                    key={doc._id || doc.id}
                    className={`bg-white p-5 rounded-xl border shadow-xs space-y-4 transition-all ${
                      isReadyForCoordinatorStamp
                        ? 'border-amber-300 ring-1 ring-amber-200 bg-amber-50/20'
                        : hasCoordinatorStamp
                        ? 'border-emerald-200'
                        : 'border-gray-200'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold bg-blue-100 text-blue-900 px-2 py-0.5 rounded border border-blue-200">
                            {doc.teamCode || 'TEAM'}
                          </span>
                          <h4 className="text-base font-bold text-gray-900">{doc.title}</h4>
                          <span className="text-xs font-medium text-gray-500">
                            {doc.type} · Sem {doc.semesterNumber}
                          </span>
                          {doc.isLocked && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-slate-600">
                              <Lock className="w-3 h-3" /> Locked
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-gray-600">
                          <div>
                            {doc.studentNames?.join(', ') || doc.uploadedByName}
                            {doc.studentRegNos && doc.studentRegNos.length > 0 && (
                              <span className="ml-1.5 font-mono text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                                {doc.studentRegNos.join(', ')}
                              </span>
                            )}
                          </div>
                          {doc.supervisorName && (
                            <div>
                              <strong>Sup:</strong> {doc.supervisorName}
                            </div>
                          )}
                          <div className="text-gray-400">
                            {new Date(doc.createdAt).toLocaleDateString()}
                          </div>
                        </div>
                      </div>

                      {/* Action buttons */}
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={doc.status} />

                        {doc.cloudinaryUrl && (
                          <a
                            href={`/api/documents/${doc._id || doc.id}/view`}
                            target="_blank"
                            rel="noreferrer"
                            className="px-3 py-1.5 text-xs font-semibold bg-white border border-gray-300 rounded-lg text-blue-700 hover:bg-gray-50 inline-flex items-center gap-1 shadow-2xs"
                          >
                            <FileText className="w-3.5 h-3.5" /> View
                          </a>
                        )}

                        {(hasSupervisorSig || hasCoordinatorStamp) && (
                          <a
                            href={`/api/documents/${doc._id || doc.id}/view?format=certificate`}
                            target="_blank"
                            rel="noreferrer"
                            className="px-3 py-1.5 text-xs font-semibold bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 hover:bg-emerald-100 inline-flex items-center gap-1 shadow-2xs"
                          >
                            <FileSignature className="w-3.5 h-3.5" />
                            <span>{hasSupervisorSig && hasCoordinatorStamp ? 'Stamped PDF' : 'Signed PDF'}</span>
                          </a>
                        )}

                        {!hasCoordinatorStamp && (
                          <button
                            type="button"
                            onClick={() => handleSignAndStampDocument(doc._id || doc.id)}
                            disabled={signingDocId === (doc._id || doc.id)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-700 text-white rounded-lg text-xs font-bold hover:bg-blue-800 disabled:opacity-50 shadow-2xs transition-colors"
                          >
                            <Stamp className="w-3.5 h-3.5" />
                            <span>
                              {signingDocId === (doc._id || doc.id)
                                ? 'Stamping...'
                                : 'Sign & Stamp'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Signatures & Stamp Previews Container */}
                    <div className="space-y-3 pt-3 border-t border-gray-100">
                      {hasSupervisorSig && (
                        <SignaturePreview
                          signatureUrl={doc.supervisorApproval.signatureUrl}
                          stampUrl={doc.supervisorApproval.stampUrl}
                          signedBy={doc.supervisorApproval.approvedByName}
                          signedAt={doc.supervisorApproval.approvedAt}
                          roleTitle="Supervisor Signature"
                        />
                      )}

                      {!hasSupervisorSig && (
                        <div className="text-xs text-amber-700 flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>Awaiting supervisor signature</span>
                        </div>
                      )}

                      {hasCoordinatorStamp && (
                        <SignaturePreview
                          signatureUrl={doc.coordinatorApproval.signatureUrl}
                          stampUrl={doc.coordinatorApproval.stampUrl}
                          signedBy={doc.coordinatorApproval.approvedByName}
                          signedAt={doc.coordinatorApproval.approvedAt}
                          roleTitle="Coordinator Stamp"
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PROPOSALS & AI NOVELTY REVIEWS */}
      {activeTab === 'proposals' && (
        <DataTable
          columns={columns}
          data={proposals}
          searchKey={['title', 'teamCode', 'studentRegNos']}
          searchPlaceholder="Search proposals by title, team code, or reg no..."
          emptyMessage="No project proposals submitted in this batch yet."
        />
      )}

      {/* Review Modal */}
      <Modal
        isOpen={reviewModalOpen}
        onClose={() => setReviewModalOpen(false)}
        title={`Review — ${selectedProposal?.title || 'Proposal'}`}
        maxWidth="max-w-3xl"
      >
        {selectedProposal && (
          <div className="space-y-6">
            {/* Proposal Details */}
            <div className="p-4 bg-gray-50 rounded-lg border border-gray-200 text-xs space-y-2">
              <div>
                <strong>Description:</strong> <span className="text-gray-700">{selectedProposal.description}</span>
              </div>
              <div>
                <strong>Problem Statement:</strong>{' '}
                <span className="text-gray-700">{selectedProposal.problemStatement}</span>
              </div>
              <div>
                <strong>Methodology:</strong> <span className="text-gray-700">{selectedProposal.methodology}</span>
              </div>
              <div>
                <strong>Technologies:</strong>{' '}
                <span className="text-gray-700 font-mono">{selectedProposal.technologies}</span>
              </div>
            </div>

            {/* AI Analysis Summary */}
            {selectedProposal.aiAnalysis && (
              <div className="p-4 bg-blue-50/50 border border-blue-200 rounded-lg text-xs space-y-1.5">
                <div className="font-bold text-blue-950 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-blue-600" />
                  Originality Check
                </div>
                <div>
                  Similarity: <strong>{selectedProposal.aiAnalysis.similarityScore}%</strong> · Risk:{' '}
                  <strong className="uppercase">{selectedProposal.aiAnalysis.riskLevel}</strong>
                </div>
                <div className="text-gray-700">{selectedProposal.aiAnalysis.reasoning}</div>
              </div>
            )}

            {/* Submitted Documents & Signatures */}
            <div className="border-t pt-4 border-gray-200 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-700">
                Documents ({teamDocuments.length})
              </h4>

              {teamDocuments.length === 0 ? (
                <div className="text-xs text-gray-500">No documents submitted yet.</div>
              ) : (
                teamDocuments.map((doc) => {
                  const hasSupervisorSig = !!doc.supervisorApproval;
                  const hasCoordinatorStamp = !!doc.coordinatorApproval;

                  return (
                    <div key={doc._id || doc.id} className="p-4 bg-white border border-gray-200 rounded-lg space-y-3">
                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                        <div>
                          <div className="text-xs font-bold text-gray-900">{doc.title}</div>
                          <div className="text-[11px] text-gray-500">{doc.type} · v{doc.version}</div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge status={doc.status} />
                          {doc.cloudinaryUrl && (
                            <a
                              href={`/api/documents/${doc._id || doc.id}/view`}
                              target="_blank"
                              rel="noreferrer"
                              className="px-2.5 py-1 text-xs border border-gray-300 rounded bg-gray-50 hover:bg-gray-100 text-blue-700 font-semibold"
                            >
                              View
                            </a>
                          )}
                          {(hasSupervisorSig || hasCoordinatorStamp) && (
                            <a
                              href={`/api/documents/${doc._id || doc.id}/view?format=certificate`}
                              target="_blank"
                              rel="noreferrer"
                              className="px-2.5 py-1 text-xs border border-emerald-200 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold"
                            >
                              Signed PDF
                            </a>
                          )}
                        </div>
                      </div>

                      {/* Display Signatures */}
                      {hasSupervisorSig && (
                        <SignaturePreview
                          signatureUrl={doc.supervisorApproval.signatureUrl}
                          stampUrl={doc.supervisorApproval.stampUrl}
                          signedBy={doc.supervisorApproval.approvedByName}
                          signedAt={doc.supervisorApproval.approvedAt}
                          roleTitle="Supervisor Signature"
                        />
                      )}

                      {hasCoordinatorStamp && (
                        <SignaturePreview
                          signatureUrl={doc.coordinatorApproval.signatureUrl}
                          stampUrl={doc.coordinatorApproval.stampUrl}
                          signedBy={doc.coordinatorApproval.approvedByName}
                          signedAt={doc.coordinatorApproval.approvedAt}
                          roleTitle="Coordinator Stamp"
                        />
                      )}

                      {/* Apply Coordinator Signature + Stamp Button */}
                      {!hasCoordinatorStamp && (
                        <div className="pt-2 flex justify-end">
                          <button
                            type="button"
                            onClick={() => handleSignAndStampDocument(doc._id || doc.id)}
                            disabled={signingDocId === (doc._id || doc.id)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-700 text-white rounded-lg text-xs font-bold hover:bg-blue-800 disabled:opacity-50 shadow-2xs"
                          >
                            <Stamp className="w-3.5 h-3.5" />
                            <span>
                              {signingDocId === (doc._id || doc.id)
                                ? 'Stamping...'
                                : 'Sign & Stamp'}
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Coordinator Academic Decision Form */}
            <form onSubmit={handleProposalDecision} className="border-t pt-4 border-gray-200 space-y-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-700">
                Coordinator Decision
              </h4>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Decision</label>
                <select
                  value={decision}
                  onChange={(e) => setDecision(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500"
                >
                  <option value="APPROVE">Approve</option>
                  <option value="REQUEST_CHANGES">Request Changes</option>
                  <option value="REJECT">Reject</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Feedback
                </label>
                <textarea
                  rows={2}
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  placeholder="Optional feedback..."
                  className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReviewModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 text-xs font-bold bg-blue-700 text-white rounded-lg hover:bg-blue-800 disabled:opacity-50"
                >
                  {loading ? 'Submitting...' : 'Save Decision'}
                </button>
              </div>
            </form>
          </div>
        )}
      </Modal>
    </div>
  );
}
