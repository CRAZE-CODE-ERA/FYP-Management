import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import api from '../../api/client.js';
import DataTable from '../../components/common/DataTable.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import Modal from '../../components/common/Modal.jsx';
import { Award, CheckCircle2, AlertCircle, Lock, FileText, Users } from 'lucide-react';

function getAvailableSlots(p) {
  const slots = [];
  if (p?.myRoles?.isSupervisor) {
    slots.push({
      slot: 'SUPERVISOR',
      label: 'Supervisor',
      max: 20,
      scoreObj: p.supervisorScore || null,
    });
  }
  if (p?.myRoles?.isExaminer1) {
    slots.push({
      slot: 'EXAMINER_1',
      label: 'Examiner 1',
      max: 40,
      scoreObj: p.examiner1Score || null,
    });
  }
  if (p?.myRoles?.isExaminer2) {
    slots.push({
      slot: 'EXAMINER_2',
      label: 'Examiner 2',
      max: 40,
      scoreObj: p.examiner2Score || null,
    });
  }
  return slots;
}

export default function ExaminerDashboard() {
  const { user } = useAuth();
  const [presentations, setPresentations] = useState([]);
  const [unlocked, setUnlocked] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [selectedPres, setSelectedPres] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [activeSlot, setActiveSlot] = useState('SUPERVISOR');
  const [marks, setMarks] = useState('16');
  const [comments, setComments] = useState('');
  const [panelExaminers, setPanelExaminers] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const isSuperAdmin = Boolean(user?.capabilities?.includes('ADMIN'));

  const fetchPresentations = async () => {
    try {
      setFetching(true);
      const res = await api.get('/examiner/presentations');
      if (res.success) {
        setPresentations(res.presentations || []);
        setUnlocked(Boolean(res.unlocked || isSuperAdmin || (res.presentations && res.presentations.length > 0)));
      }
    } catch (err) {
      console.warn('Fetch examiner presentations error:', err.message);
    } finally {
      setFetching(false);
    }
  };

  useEffect(() => {
    fetchPresentations();
  }, []);

  const syncFormForSlot = (pres, slotKey) => {
    setActiveSlot(slotKey);
    const existing =
      slotKey === 'SUPERVISOR'
        ? pres.supervisorScore
        : slotKey === 'EXAMINER_1'
        ? pres.examiner1Score
        : pres.examiner2Score;
    const maxVal = slotKey === 'SUPERVISOR' ? 20 : 40;
    setMarks(existing ? String(existing.marks) : String(Math.round(maxVal * 0.8)));
    setComments(existing?.comments || '');
  };

  const handleOpenGrading = (p) => {
    const available = getAvailableSlots(p);
    const firstSlot = available[0]?.slot || 'SUPERVISOR';
    setSelectedPres(p);
    setPanelExaminers(p.panelExaminers || '');
    syncFormForSlot(p, firstSlot);
    setError('');
    setModalOpen(true);
  };

  const handleGradeSubmit = async (e) => {
    e.preventDefault();
    if (!selectedPres) return;

    try {
      setLoading(true);
      setError('');
      setMessage('');

      const presId = selectedPres._id || selectedPres.id;
      const res = await api.post(`/examiner/presentations/${presId}/grade`, {
        roleSlot: activeSlot,
        marks: Number(marks),
        comments,
        panelExaminers,
      });

      if (res.success) {
        setMessage(res.message);
        setModalOpen(false);
        await fetchPresentations();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const columns = [
    {
      header: 'Team',
      render: (p) => (
        <div className="space-y-0.5">
          <div className="font-mono font-bold text-gray-900">{p.teamCode}</div>
          <span className="inline-block text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">
            Sem {p.semesterNumber} · Def #{p.defenseNumber || 1}
          </span>
        </div>
      ),
    },
    {
      header: 'Reg No',
      render: (p) =>
        p.team?.studentRegNos && p.team.studentRegNos.length > 0 ? (
          <div className="flex flex-col gap-0.5">
            {p.team.studentRegNos.map((reg, idx) => (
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
      header: 'Session',
      render: (p) => (
        <div className="space-y-0.5">
          <div className="font-semibold text-gray-900">{p.title}</div>
          <div className="text-[11px] text-gray-500">
            {p.scheduledDate ? new Date(p.scheduledDate).toLocaleDateString() : 'TBD'}
          </div>
        </div>
      ),
    },
    {
      header: 'Your Role',
      render: (p) => {
        const slots = getAvailableSlots(p);
        return (
          <div className="flex flex-col gap-1">
            {slots.map((s) => (
              <span
                key={s.slot}
                className={`text-[10px] font-bold px-2 py-0.5 rounded border w-fit ${
                  s.slot === 'SUPERVISOR'
                    ? 'bg-purple-50 text-purple-800 border-purple-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {s.label} (/{s.max}) {s.scoreObj ? `· ${s.scoreObj.marks}/${s.max}` : '· Pending'}
              </span>
            ))}
          </div>
        );
      },
    },
    {
      header: 'Scores',
      render: (p) => (
        <div className="text-[11px] space-y-0.5 font-mono">
          <div>
            Sup: <strong>{p.supervisorScore ? `${p.supervisorScore.marks}/20` : '—/20'}</strong>
          </div>
          <div>
            Ex1: <strong>{p.examiner1Score ? `${p.examiner1Score.marks}/40` : '—/40'}</strong>
          </div>
          <div>
            Ex2: <strong>{p.examiner2Score ? `${p.examiner2Score.marks}/40` : '—/40'}</strong>
          </div>
        </div>
      ),
    },
    {
      header: 'Total',
      render: (p) => (
        <div className="space-y-1">
          <StatusBadge status={p.allThreeGraded ? p.result : 'PENDING'} />
          <div className="font-mono text-xs font-bold text-gray-900">
            {p.allThreeGraded && p.marks !== undefined ? `${p.marks} / 100` : `${p.gradingCount || 0}/3 Graded`}
          </div>
        </div>
      ),
    },
    {
      header: 'Action',
      render: (p) => {
        const slots = getAvailableSlots(p);
        const alreadyGradedMine = slots.length > 0 && slots.every((s) => Boolean(s.scoreObj));
        return (
          <button
            onClick={() => handleOpenGrading(p)}
            disabled={slots.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-blue-700 text-white rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors shadow-2xs"
          >
            <Award className="w-3.5 h-3.5" />
            <span>{alreadyGradedMine ? 'Update' : 'Grade'}</span>
          </button>
        );
      },
    },
  ];

  const availableModalSlots = selectedPres ? getAvailableSlots(selectedPres) : [];
  const activeMax = activeSlot === 'SUPERVISOR' ? 20 : 40;
  const activeLabel =
    activeSlot === 'SUPERVISOR'
      ? 'Supervisor Marks (/20)'
      : activeSlot === 'EXAMINER_1'
      ? 'Examiner 1 Marks (/40)'
      : 'Examiner 2 Marks (/40)';

  return (
    <div className="space-y-6 max-w-6xl mx-auto py-2">
      <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Defense Grading</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Supervisor 20 · Examiner 1 40 · Examiner 2 40
          </p>
        </div>
      </div>

      {message && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>{message}</span>
        </div>
      )}

      {error && !modalOpen && (
        <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {!fetching && !unlocked && presentations.length === 0 ? (
        <div className="bg-white p-8 rounded-xl border border-gray-200 shadow-xs text-center space-y-2">
          <div className="w-10 h-10 rounded-full bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-bold text-gray-900">No Defenses Scheduled</h3>
          <p className="text-xs text-gray-500 max-w-sm mx-auto">
            Scheduled defense evaluations will appear here.
          </p>
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={presentations}
          searchKey="teamCode"
          searchPlaceholder="Search by team code..."
          emptyMessage="No defense presentations scheduled."
        />
      )}

      {/* Grading Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`Defense Grading — ${selectedPres?.teamCode || 'Team'} (Def #${selectedPres?.defenseNumber || 1})`}
        maxWidth="max-w-2xl"
      >
        {selectedPres && (
          <form onSubmit={handleGradeSubmit} className="space-y-4">
            {error && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Team & Proposal Context */}
            <div className="p-4 bg-gray-50 border border-gray-200 rounded-lg text-xs space-y-1.5">
              <div>
                <strong>Project Title:</strong>{' '}
                <span className="font-semibold text-gray-900">{selectedPres.team?.projectTitle || selectedPres.title}</span>
              </div>
              <div>
                <strong>Student Members:</strong>{' '}
                <span className="text-gray-700">
                  {selectedPres.team?.studentNames?.join(', ')} ({selectedPres.team?.studentRegNos?.join(', ')})
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-gray-200">
                <div className="p-2 rounded bg-white border border-gray-200">
                  <div className="text-[10px] font-bold uppercase text-purple-700">Supervisor (20)</div>
                  <div className="font-semibold text-gray-900 truncate">{selectedPres.supervisorName || 'Supervisor'}</div>
                  <div className="font-mono font-bold text-gray-800 mt-0.5">
                    {selectedPres.supervisorScore ? `${selectedPres.supervisorScore.marks} / 20` : 'Pending'}
                  </div>
                </div>
                <div className="p-2 rounded bg-white border border-gray-200">
                  <div className="text-[10px] font-bold uppercase text-amber-700">Examiner 1 (40)</div>
                  <div className="font-semibold text-gray-900 truncate">{selectedPres.examiner1Name || 'Examiner 1'}</div>
                  <div className="font-mono font-bold text-gray-800 mt-0.5">
                    {selectedPres.examiner1Score ? `${selectedPres.examiner1Score.marks} / 40` : 'Pending'}
                  </div>
                </div>
                <div className="p-2 rounded bg-white border border-gray-200">
                  <div className="text-[10px] font-bold uppercase text-amber-700">Examiner 2 (40)</div>
                  <div className="font-semibold text-gray-900 truncate">{selectedPres.examiner2Name || 'Examiner 2'}</div>
                  <div className="font-mono font-bold text-gray-800 mt-0.5">
                    {selectedPres.examiner2Score ? `${selectedPres.examiner2Score.marks} / 40` : 'Pending'}
                  </div>
                </div>
              </div>
            </div>

            {/* Documents Submitted */}
            {selectedPres.documents && selectedPres.documents.length > 0 && (
              <div className="p-3 bg-blue-50/50 border border-blue-200 rounded-lg text-xs space-y-1.5">
                <div className="font-bold text-blue-950 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-blue-700" />
                  Submitted Documents
                </div>
                <div className="space-y-1">
                  {selectedPres.documents.map((d) => (
                    <div key={d._id || d.id} className="flex justify-between items-center bg-white p-1.5 rounded border border-blue-100">
                      <span className="font-medium text-gray-800">{d.title}</span>
                      {d.cloudinaryUrl && (
                        <a
                          href={`/api/documents/${d._id || d.id}/view`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-blue-700 hover:underline font-semibold"
                        >
                          View
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Role Slot Selector if user holds multiple evaluation slots */}
            {availableModalSlots.length > 1 && (
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                  Role *
                </label>
                <div className="flex flex-wrap gap-2">
                  {availableModalSlots.map((s) => (
                    <button
                      key={s.slot}
                      type="button"
                      onClick={() => syncFormForSlot(selectedPres, s.slot)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                        activeSlot === s.slot
                          ? 'bg-blue-700 text-white border-blue-700'
                          : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                      }`}
                    >
                      {s.label} (/{s.max})
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                {activeLabel} *
              </label>
              <input
                type="number"
                min="0"
                max={activeMax}
                step="0.5"
                value={marks}
                onChange={(e) => setMarks(e.target.value)}
                required
                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-blue-700" />
                Panel Notes (Optional)
              </label>
              <input
                type="text"
                value={panelExaminers}
                onChange={(e) => setPanelExaminers(e.target.value)}
                placeholder="Optional room or panel notes..."
                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                Remarks
              </label>
              <textarea
                rows={3}
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                placeholder="Evaluation remarks..."
                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-gray-200">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-xs font-medium border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2 text-xs font-bold bg-blue-700 text-white rounded-lg hover:bg-blue-800 disabled:opacity-50"
              >
                {loading ? 'Saving...' : 'Submit Marks'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
