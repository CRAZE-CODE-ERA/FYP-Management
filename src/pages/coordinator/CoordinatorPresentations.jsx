import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import api from '../../api/client.js';
import DataTable from '../../components/common/DataTable.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import Modal from '../../components/common/Modal.jsx';
import { Award, Plus, CheckCircle2, AlertCircle, Unlock, UserCheck, ShieldAlert } from 'lucide-react';

export default function CoordinatorPresentations() {
  const { activeAssignment, refreshUser } = useAuth();
  const [presentations, setPresentations] = useState([]);
  const [teams, setTeams] = useState([]);
  const [settings, setSettings] = useState({ maxDefensesSem7: 1, maxDefensesSem8: 1 });
  const [assignedExaminers, setAssignedExaminers] = useState({ semester7: [], semester8: [] });
  const [modalOpen, setModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    teamId: '',
    semesterNumber: 7,
    title: '',
    panelExaminers: '',
    scheduledDate: '',
  });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const batchId = activeAssignment?.batchId;

  const fetchData = async () => {
    if (!batchId) return;
    try {
      const presRes = await api.get(`/coordinator/batch/${batchId}/presentations`);
      if (presRes.success) {
        setPresentations(presRes.presentations || []);
        if (presRes.settings) {
          setSettings({
            maxDefensesSem7: Number(presRes.settings.maxDefensesSem7) || 1,
            maxDefensesSem8: Number(presRes.settings.maxDefensesSem8) || 1,
          });
        }
        if (presRes.assignedExaminers) {
          setAssignedExaminers(presRes.assignedExaminers);
        }
      }

      const teamRes = await api.get(`/coordinator/batch/${batchId}/teams`);
      if (teamRes.success) {
        setTeams(teamRes.teams || []);
      }
    } catch (err) {
      console.warn('Presentations fetch error:', err.message);
    }
  };

  useEffect(() => {
    fetchData();
  }, [batchId]);

  const selectedTeam = teams.find((t) => (t._id || t.id) === formData.teamId);
  const semNum = Number(formData.semesterNumber) || 7;
  const semLimit = semNum === 8 ? settings.maxDefensesSem8 : settings.maxDefensesSem7;
  const existingTeamSemCount = selectedTeam
    ? presentations.filter(
        (p) => String(p.teamId) === String(selectedTeam._id || selectedTeam.id) && Number(p.semesterNumber) === semNum
      ).length
    : 0;
  const limitReached = Boolean(selectedTeam && existingTeamSemCount >= semLimit);
  const activeSemExaminers = semNum === 8 ? assignedExaminers.semester8 || [] : assignedExaminers.semester7 || [];

  const handleSchedule = async (e) => {
    e.preventDefault();
    if (!formData.teamId || !formData.scheduledDate || limitReached) return;

    try {
      setLoading(true);
      setError('');
      setMessage('');

      const res = await api.post(`/coordinator/batch/${batchId}/presentations`, formData);
      if (res.success) {
        setMessage(res.message);
        setModalOpen(false);
        setFormData({ teamId: '', semesterNumber: 7, title: '', panelExaminers: '', scheduledDate: '' });
        await fetchData();
        if (refreshUser) {
          await refreshUser();
        }
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const columns = [
    {
      header: 'Team Code',
      render: (p) => (
        <div className="space-y-0.5">
          <div className="font-mono font-bold text-gray-900">{p.teamCode}</div>
          <span className="inline-block text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">
            Def #{p.defenseNumber || 1}
          </span>
        </div>
      ),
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
    { header: 'Session Title', accessor: 'title', className: 'font-semibold text-gray-900' },
    {
      header: 'Semester',
      render: (p) => (
        <span className="font-semibold text-xs px-2 py-0.5 rounded bg-gray-100 text-gray-700">
          Sem {p.semesterNumber}
        </span>
      ),
    },
    {
      header: '3 Evaluators (20 + 40 + 40)',
      render: (p) => (
        <div className="space-y-0.5 text-[11px]">
          <div className="text-gray-800">
            <strong>Sup (20):</strong> {p.supervisorName || 'Group Supervisor'}{' '}
            {p.supervisorScore ? (
              <span className="font-mono font-bold text-emerald-700">({p.supervisorScore.marks}/20)</span>
            ) : (
              <span className="text-amber-600">(Pending)</span>
            )}
          </div>
          <div className="text-gray-700">
            <strong>Ex1 (40):</strong> {p.examiner1Name || 'Unassigned'}{' '}
            {p.examiner1Score ? (
              <span className="font-mono font-bold text-emerald-700">({p.examiner1Score.marks}/40)</span>
            ) : (
              <span className="text-amber-600">(Pending)</span>
            )}
          </div>
          <div className="text-gray-700">
            <strong>Ex2 (40):</strong> {p.examiner2Name || 'Unassigned'}{' '}
            {p.examiner2Score ? (
              <span className="font-mono font-bold text-emerald-700">({p.examiner2Score.marks}/40)</span>
            ) : (
              <span className="text-amber-600">(Pending)</span>
            )}
          </div>
        </div>
      ),
    },
    {
      header: 'Scheduled Date',
      render: (p) => (
        <span className="font-mono text-xs text-gray-600">
          {p.scheduledDate ? new Date(p.scheduledDate).toLocaleDateString() : 'TBD'}
        </span>
      ),
    },
    {
      header: 'Defense Result',
      render: (p) => (
        <div className="space-y-1">
          <StatusBadge status={p.allThreeGraded ? p.result : 'PENDING'} />
          {!p.allThreeGraded && (
            <div className="text-[10px] font-semibold text-amber-700">
              {p.gradingCount || 0}/3 Graded
            </div>
          )}
        </div>
      ),
    },
    {
      header: 'Final Marks',
      render: (p) => (
        <span className="font-mono text-xs font-bold text-gray-800">
          {p.allThreeGraded && p.marks !== undefined ? `${p.marks} / 100` : 'Pending (3/3)'}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
          <Award className="w-5 h-5 text-blue-700" />
          Defense Sessions
        </h2>

        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-700 text-white rounded-lg text-xs font-bold hover:bg-blue-800 transition-colors shadow-2xs shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Schedule Defense</span>
        </button>
      </div>

      {/* Semester Limits & Assigned Examiners Bar */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 bg-white border border-gray-200 rounded-xl shadow-2xs flex items-start gap-3">
          <ShieldAlert className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <div className="font-bold text-gray-900">Defense Limits</div>
            <div className="text-gray-600 flex flex-wrap items-center gap-3">
              <span>
                Sem 7: <strong className="text-gray-900 font-mono">{settings.maxDefensesSem7}</strong>
              </span>
              <span className="text-gray-300">|</span>
              <span>
                Sem 8: <strong className="text-gray-900 font-mono">{settings.maxDefensesSem8}</strong>
              </span>
            </div>
          </div>
        </div>

        <div className="p-4 bg-white border border-gray-200 rounded-xl shadow-2xs flex items-start gap-3">
          <UserCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <div className="font-bold text-gray-900">Examiners</div>
            <div className="text-gray-600 space-y-0.5">
              <div>
                <strong>Sem 7:</strong>{' '}
                {(assignedExaminers.semester7 || []).length > 0
                  ? assignedExaminers.semester7.map((e) => `Ex${e.slot}: ${e.userName}`).join(' · ')
                  : 'Unassigned'}
              </div>
              <div>
                <strong>Sem 8:</strong>{' '}
                {(assignedExaminers.semester8 || []).length > 0
                  ? assignedExaminers.semester8.map((e) => `Ex${e.slot}: ${e.userName}`).join(' · ')
                  : 'Unassigned'}
              </div>
            </div>
          </div>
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

      <DataTable
        columns={columns}
        data={presentations}
        searchKey={['teamCode', 'title', 'studentRegNos']}
        searchPlaceholder="Search sessions..."
        emptyMessage="No defense sessions scheduled yet."
      />

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Schedule Defense">
        <form onSubmit={handleSchedule} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-gray-700">
              Semester *
            </label>
            <select
              value={formData.semesterNumber}
              onChange={(e) => setFormData({ ...formData, semesterNumber: Number(e.target.value) })}
              className="mt-1 w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500"
            >
              <option value={7}>Semester 7 (Max {settings.maxDefensesSem7})</option>
              <option value={8}>Semester 8 (Max {settings.maxDefensesSem8})</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-gray-700">
              Project Team *
            </label>
            <select
              value={formData.teamId}
              onChange={(e) => setFormData({ ...formData, teamId: e.target.value })}
              required
              className="mt-1 w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500"
            >
              <option value="">-- Choose Team --</option>
              {teams.map((t) => {
                const tId = t._id || t.id;
                const count = presentations.filter(
                  (p) => String(p.teamId) === String(tId) && Number(p.semesterNumber) === semNum
                ).length;
                return (
                  <option key={tId} value={tId}>
                    {t.teamCode} — {t.projectTitle || 'Project Team'} [{count}/{semLimit} scheduled]
                    {t.supervisorName ? ` (Sup: ${t.supervisorName})` : ' (No Supervisor Yet)'}
                  </option>
                );
              })}
            </select>
          </div>

          {selectedTeam && (
            selectedTeam.supervisorId ? (
              <div
                className={`p-3 rounded-lg border text-xs space-y-1 ${
                  limitReached
                    ? 'bg-rose-50 border-rose-200 text-rose-900'
                    : 'bg-blue-50 border-blue-200 text-blue-950'
                }`}
              >
                <div className="font-bold flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    <Unlock className="w-3.5 h-3.5" />
                    Defense #{Math.min(existingTeamSemCount + 1, semLimit)} of {semLimit} (Sem {semNum})
                  </span>
                  <span className="font-mono text-[11px]">
                    {existingTeamSemCount}/{semLimit} Scheduled
                  </span>
                </div>
                {limitReached ? (
                  <p className="text-[11px] font-semibold">
                    This group has already reached the maximum {semLimit} scheduled defense(s) allowed for Semester {semNum}. Admin can increase the limit in System Policies if needed.
                  </p>
                ) : (
                  <div className="text-[11px] space-y-0.5 pt-1">
                    <div>
                      <strong>Supervisor (20 Marks):</strong> {selectedTeam.supervisorName || 'Assigned Supervisor'}
                    </div>
                    <div>
                      <strong>Semester Examiners (40 Marks each):</strong>{' '}
                      {activeSemExaminers.length > 0
                        ? activeSemExaminers.map((e) => `Ex${e.slot}: ${e.userName}`).join(' · ')
                        : 'Pending Admin Examiner assignment for this semester'}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  This team does not have an assigned Supervisor yet. Approve a team proposal with a Supervisor first before scheduling their defense.
                </span>
              </div>
            )
          )}

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-gray-700">
              Session Title
            </label>
            <input
              type="text"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              placeholder={`e.g. Semester ${semNum} Defense #${existingTeamSemCount + 1}`}
              className="mt-1 w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-gray-700">
              Additional Panel Notes (Optional)
            </label>
            <input
              type="text"
              value={formData.panelExaminers}
              onChange={(e) => setFormData({ ...formData, panelExaminers: e.target.value })}
              placeholder="Optional room, time slot, or observer notes..."
              className="mt-1 w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-gray-700">
              Defense Date *
            </label>
            <input
              type="date"
              value={formData.scheduledDate}
              onChange={(e) => setFormData({ ...formData, scheduledDate: e.target.value })}
              required
              className="mt-1 w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-gray-200">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-xs font-medium border border-gray-300 rounded-lg hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || limitReached || (selectedTeam && !selectedTeam.supervisorId)}
              className="px-4 py-2 text-xs font-bold bg-blue-700 text-white rounded-lg hover:bg-blue-800 disabled:opacity-50"
            >
              {loading ? 'Scheduling...' : 'Assign Date & Schedule'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
