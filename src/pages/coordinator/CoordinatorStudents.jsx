import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import api from '../../api/client.js';
import DataTable from '../../components/common/DataTable.jsx';
import Modal from '../../components/common/Modal.jsx';
import { Users, UserPlus, CheckCircle2, AlertCircle, KeyRound, Download, Upload } from 'lucide-react';
import * as XLSX from 'xlsx';

export default function CoordinatorStudents() {
  const { activeAssignment } = useAuth();
  const [students, setStudents] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [formData, setFormData] = useState({ registrationNo: '', name: '', email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [availableBatches, setAvailableBatches] = useState([]);
  const [selectedBatchId, setSelectedBatchId] = useState(activeAssignment?.batchId || '');

  const fileInputRef = useRef(null);
  const batchId = selectedBatchId || activeAssignment?.batchId;

  const fetchBatches = async () => {
    try {
      const res = await api.get('/coordinator/batches');
      if (res.success && res.batches?.length > 0) {
        setAvailableBatches(res.batches);
        if (!selectedBatchId && !activeAssignment?.batchId) {
          setSelectedBatchId(res.batches[0]._id || res.batches[0].id);
        }
      }
    } catch (err) {
      console.warn('Fetch coordinator batches error:', err.message);
    }
  };

  const fetchStudents = async (targetId = batchId) => {
    if (!targetId) return;
    try {
      const res = await api.get(`/coordinator/batch/${targetId}/students`);
      if (res.success) {
        setStudents(res.students || []);
      }
    } catch (err) {
      console.warn('Fetch students error:', err.message);
    }
  };

  useEffect(() => {
    fetchBatches();
  }, []);

  useEffect(() => {
    if (activeAssignment?.batchId) {
      setSelectedBatchId(activeAssignment.batchId);
    }
  }, [activeAssignment?.batchId]);

  useEffect(() => {
    if (batchId) {
      fetchStudents(batchId);
    }
  }, [batchId]);

  const handleRegister = async (e) => {
    e.preventDefault();
    if (!formData.registrationNo || !formData.name || !formData.email || !batchId) return;

    try {
      setLoading(true);
      setError('');
      setSuccess('');

      const res = await api.post(`/coordinator/batch/${batchId}/students`, formData);
      if (res.success) {
        setSuccess(res.message);
        setModalOpen(false);
        setFormData({ registrationNo: '', name: '', email: '', password: '' });
        await fetchStudents(batchId);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleExportTemplate = () => {
    try {
      const templateData = [
        {
          'Registration No': 'SP22-BCS-001',
          'Student Name': 'Muhammad Bilal',
          'Institutional Email': 'sp22-bcs-001@university.edu',
          'Portal Password': 'Student@123',
        },
        {
          'Registration No': 'SP22-BCS-002',
          'Student Name': 'Ayesha Fatima',
          'Institutional Email': 'sp22-bcs-002@university.edu',
          'Portal Password': 'Student@123',
        },
        {
          'Registration No': 'SP22-BCS-003',
          'Student Name': 'Daniyal Aslam',
          'Institutional Email': 'sp22-bcs-003@university.edu',
          'Portal Password': 'Student@123',
        },
        {
          'Registration No': 'SP22-BCS-004',
          'Student Name': 'Zainab Noor',
          'Institutional Email': 'sp22-bcs-004@university.edu',
          'Portal Password': 'Student@123',
        },
      ];

      const ws = XLSX.utils.json_to_sheet(templateData);

      ws['!cols'] = [
        { wch: 22 },
        { wch: 26 },
        { wch: 34 },
        { wch: 20 },
      ];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Student_Batch_Template');

      XLSX.writeFile(wb, 'Student_Roster_Batch_Template.xlsx');
    } catch (err) {
      setError('Failed to export template: ' + (err.message || String(err)));
    }
  };

  const handleImportBatch = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!batchId) {
      setError('No active batch selected for student import.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    try {
      setImporting(true);
      setError('');
      setSuccess('');

      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const firstSheetName = wb.SheetNames[0];
      if (!firstSheetName) {
        throw new Error('The uploaded Excel workbook contains no sheets.');
      }

      const ws = wb.Sheets[firstSheetName];
      const rawRows = XLSX.utils.sheet_to_json(ws, { defval: '' });

      if (!rawRows || rawRows.length === 0) {
        throw new Error('The uploaded file contains no data rows.');
      }

      const studentsToImport = rawRows
        .map((row) => {
          const findVal = (possibleKeys) => {
            for (const key of Object.keys(row)) {
              const cleanKey = key.toLowerCase().replace(/[^a-z0-9]/g, '');
              for (const target of possibleKeys) {
                if (cleanKey === target.toLowerCase().replace(/[^a-z0-9]/g, '')) {
                  return String(row[key]).trim();
                }
              }
            }
            return '';
          };

          const registrationNo = findVal(['registrationno', 'registration no', 'reg no', 'roll no', 'registration_no', 'regno', 'rollnumber']);
          const name = findVal(['name', 'student name', 'fullname', 'full name', 'student_name']);
          const email = findVal(['email', 'institutional email', 'email address', 'institutional_email', 'student email']);
          const password = findVal(['password', 'portal password', 'initial password', 'portal_password']) || 'Student@123';

          return { registrationNo, name, email, password };
        })
        .filter((s) => s.registrationNo && s.name && s.email);

      if (studentsToImport.length === 0) {
        throw new Error(
          'No valid student records found in file. Please ensure columns include Registration No, Student Name, and Institutional Email.'
        );
      }

      const res = await api.post(`/coordinator/batch/${batchId}/students/import-batch`, {
        students: studentsToImport,
      });

      if (res.success) {
        setSuccess(res.message);
        await fetchStudents(batchId);
      }
    } catch (err) {
      setError(err.message || 'Failed to import batch from Excel.');
    } finally {
      setImporting(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const columns = [
    {
      header: 'Registration No',
      accessor: 'registrationNo',
      className: 'font-mono font-bold text-gray-900',
    },
    { header: 'Student Name', accessor: 'name', className: 'font-semibold text-gray-900' },
    { header: 'Institutional Email', accessor: 'email', className: 'text-gray-600' },
    {
      header: 'Portal Password',
      render: (s) => (
        <span
          className="inline-flex items-center gap-1.5 font-mono text-xs font-bold px-2.5 py-1 rounded bg-amber-50 text-amber-900 border border-amber-200"
          title="Visible to Student Account Creator / Coordinator"
        >
          <KeyRound className="w-3 h-3 text-amber-700" />
          {s.portalPassword || 'Student@123'}
        </span>
      ),
    },
    {
      header: 'Team Assigned',
      render: (s) =>
        s.teamId ? (
          <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-blue-100 text-blue-800">
            Assigned
          </span>
        ) : (
          <span className="text-xs text-gray-400 italic">Unassigned</span>
        ),
    },
    {
      header: 'Status',
      render: (s) => (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-50 text-emerald-700 border border-emerald-200">
          {s.status}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
          <Users className="w-5 h-5 text-blue-700" />
          Student Roster
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          {availableBatches.length > 1 && (
            <select
              value={selectedBatchId}
              onChange={(e) => setSelectedBatchId(e.target.value)}
              className="px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs font-semibold text-gray-700 focus:ring-2 focus:ring-blue-500"
            >
              {availableBatches.map((b) => (
                <option key={b._id || b.id} value={b._id || b.id}>
                  {b.name} (Sem {b.currentSemester})
                </option>
              ))}
            </select>
          )}

          <input
            type="file"
            ref={fileInputRef}
            onChange={handleImportBatch}
            accept=".xlsx, .xls, .csv"
            className="hidden"
          />

          <button
            type="button"
            onClick={handleExportTemplate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white text-gray-700 border border-gray-300 rounded-lg text-xs font-bold hover:bg-gray-50 hover:text-gray-900 transition-colors shadow-2xs"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            <span>Template</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 text-white rounded-lg text-xs font-bold hover:bg-emerald-700 transition-colors shadow-2xs disabled:opacity-50"
          >
            <Upload className="w-4 h-4" />
            <span>{importing ? 'Importing...' : 'Import Excel'}</span>
          </button>

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-700 text-white rounded-lg text-xs font-bold hover:bg-blue-800 transition-colors shadow-2xs"
          >
            <UserPlus className="w-4 h-4" />
            <span>Add Student</span>
          </button>
        </div>
      </div>

      {success && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>{success}</span>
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
        data={students}
        searchKey="registrationNo"
        searchPlaceholder="Search students..."
        emptyMessage="No students in this batch."
      />

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Add Student">
        <form onSubmit={handleRegister} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-gray-700">
              Registration Number *
            </label>
            <input
              type="text"
              value={formData.registrationNo}
              onChange={(e) => setFormData({ ...formData, registrationNo: e.target.value })}
              required
              placeholder="e.g. SP22-BCS-099"
              className="mt-1 w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-gray-700">
              Full Name *
            </label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
              placeholder="e.g. Daniyal Aslam"
              className="mt-1 w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-gray-700">
              Institutional Email *
            </label>
            <input
              type="email"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              required
              placeholder="e.g. sp22-bcs-099@university.edu"
              className="mt-1 w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-gray-700">
              Initial Portal Password (Optional)
            </label>
            <input
              type="text"
              value={formData.password}
              onChange={(e) => setFormData({ ...formData, password: e.target.value })}
              placeholder="Defaults to Student@123 if left blank"
              className="mt-1 w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-blue-500"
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
              disabled={loading}
              className="px-4 py-2 text-xs font-bold bg-blue-700 text-white rounded-lg hover:bg-blue-800 disabled:opacity-50"
            >
              {loading ? 'Enrolling...' : 'Register Student'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
