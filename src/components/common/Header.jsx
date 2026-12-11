import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  GraduationCap,
  LogOut,
  User,
  Shield,
  Layers,
  FileSignature,
  ChevronDown,
  KeyRound,
  Eye,
  EyeOff,
  Menu,
  Stamp,
  ShieldCheck,
  FileText,
  CheckCircle2,
  Clock,
  Lock,
  Mail,
  Bell,
} from 'lucide-react';
import Modal from './Modal.jsx';
import EmailNotificationModal from './EmailNotificationModal.jsx';
import StudentNotificationModal from './StudentNotificationModal.jsx';
import api from '../../api/client.js';

export default function Header({ onToggleSidebar }) {
  const { user, assignments, activeAssignment, switchAssignment, logout, studentProfile, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [signatureBase64, setSignatureBase64] = useState('');
  const [stampBase64, setStampBase64] = useState('');
  const [savingCredentials, setSavingCredentials] = useState(false);
  const [credentialMessage, setCredentialMessage] = useState('');

  // Password Change State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState('');
  const [passwordError, setPasswordError] = useState('');

  const isSuperAdmin = user?.capabilities?.includes('ADMIN');
  const isStudent = user?.capabilities?.includes('STUDENT');
  const isFaculty = user?.capabilities?.includes('FACULTY') || (!isStudent && (assignments?.length > 0 || !isSuperAdmin));
  const [studentRecords, setStudentRecords] = useState([]);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [studentNotifModalOpen, setStudentNotifModalOpen] = useState(false);
  const [emailCount, setEmailCount] = useState(0);
  const [studentNotifCount, setStudentNotifCount] = useState(0);

  useEffect(() => {
    let isMounted = true;
    const activeRole = isSuperAdmin
      ? 'ADMIN'
      : activeAssignment?.responsibility || 'FACULTY';

    const fetchNotificationCount = async () => {
      try {
        if (isStudent) {
          const res = await api.get('/student/notifications');
          if (res.success && isMounted) {
            setStudentNotifCount(res.count || (res.notifications ? res.notifications.length : 0));
          }
        } else if (user) {
          const res = await api.get(`/emails?role=${encodeURIComponent(activeRole)}`);
          if (res.success && isMounted) {
            setEmailCount(res.count || (res.emails ? res.emails.length : 0));
          }
        }
      } catch (err) {
        // Silent background fallback
      }
    };
    fetchNotificationCount();
    const interval = setInterval(fetchNotificationCount, 15000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [user, isStudent, isSuperAdmin, activeAssignment]);

  useEffect(() => {
    if (profileModalOpen && isStudent) {
      const fetchStudentRecords = async () => {
        try {
          setLoadingRecords(true);
          const statusRes = await api.get('/student/status');
          if (statusRes.success && statusRes.team) {
            const teamId = statusRes.team._id || statusRes.team.id;
            const docRes = await api.get(`/teams/${teamId}/documents`);
            if (docRes.success) {
              setStudentRecords(docRes.documents || []);
            }
          }
        } catch (err) {
          console.warn('Error fetching student records:', err);
        } finally {
          setLoadingRecords(false);
        }
      };
      fetchStudentRecords();
    }
  }, [profileModalOpen, isStudent]);

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordError('');
    setPasswordMessage('');

    if (!currentPassword || !newPassword) {
      setPasswordError('Please enter your current password and a new password.');
      return;
    }

    if (newPassword.trim().length < 6) {
      setPasswordError('New password must be at least 6 characters long.');
      return;
    }

    if (newPassword !== confirmNewPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }

    try {
      setChangingPassword(true);
      const res = await api.post('/auth/change-password', {
        currentPassword,
        newPassword: newPassword.trim(),
      });
      if (res.success) {
        setPasswordMessage(res.message || 'Portal password updated successfully.');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmNewPassword('');
      }
    } catch (err) {
      setPasswordError(err.message || 'Failed to update password.');
    } finally {
      setChangingPassword(false);
    }
  };

  const handleFileUpload = (e, type) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      if (type === 'sig') setSignatureBase64(reader.result);
      if (type === 'stamp') setStampBase64(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateSignature = () => {
    const nameText = user?.name || 'Faculty Signature';
    const canvas = document.createElement('canvas');
    canvas.width = 360;
    canvas.height = 100;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.font = 'italic bold 28px Georgia, serif';
      ctx.fillStyle = '#1e3a8a';
      ctx.fillText(nameText, 16, 56);
      ctx.beginPath();
      ctx.moveTo(14, 68);
      ctx.lineTo(320, 68);
      ctx.strokeStyle = '#1e3a8a';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.font = '11px sans-serif';
      ctx.fillStyle = '#475569';
      ctx.fillText('Digitally Verified Faculty Signature', 16, 86);
      setSignatureBase64(canvas.toDataURL('image/png'));
    }
  };

  const handleGenerateStamp = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 280;
    canvas.height = 110;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = '#1d4ed8';
      ctx.lineWidth = 4;
      ctx.strokeRect(8, 8, 264, 94);
      ctx.strokeStyle = '#1d4ed8';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(14, 14, 252, 82);
      ctx.fillStyle = '#1d4ed8';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CS & SE DEPARTMENT', 140, 38);
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText('OFFICIAL FYP SEAL', 140, 60);
      ctx.font = '10px monospace';
      ctx.fillText('APPROVED & VERIFIED', 140, 80);
      setStampBase64(canvas.toDataURL('image/png'));
    }
  };

  const handleSaveCredentials = async () => {
    try {
      setSavingCredentials(true);
      setCredentialMessage('');

      if (signatureBase64) {
        await api.post('/auth/upload-credential', {
          type: 'signature',
          imageBase64: signatureBase64,
          fileName: `signature_${user?.id}.png`,
        });
      }

      if (stampBase64) {
        await api.post('/auth/upload-credential', {
          type: 'stamp',
          imageBase64: stampBase64,
          fileName: `stamp_${user?.id}.png`,
        });
      }

      await refreshUser();
      setCredentialMessage('Signature & stamp saved.');
      setSignatureBase64('');
      setStampBase64('');
      setTimeout(() => setProfileModalOpen(false), 1200);
    } catch (err) {
      setCredentialMessage(err.message);
    } finally {
      setSavingCredentials(false);
    }
  };

  return (
    <>
      <header className="min-h-16 py-2 bg-white border-b border-gray-200 px-3 sm:px-6 flex flex-wrap items-center justify-between gap-2 sticky top-0 z-30 shadow-2xs">
        {/* Left: Mobile Menu Button + Branding */}
        <div className="flex items-center gap-2.5 min-w-0">
          {onToggleSidebar && (
            <button
              type="button"
              onClick={onToggleSidebar}
              className="lg:hidden p-2 rounded-lg text-gray-600 hover:text-blue-700 hover:bg-blue-50 border border-gray-200 transition-colors shrink-0"
              title="Open Navigation Menu"
            >
              <Menu className="w-5 h-5" />
            </button>
          )}
          <div className="w-9 h-9 rounded-lg bg-blue-700 flex items-center justify-center text-white shrink-0">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-bold text-gray-900 leading-tight truncate">
              FYP Management System
            </h1>
          </div>
        </div>

        {/* Right: Active Assignment Selector & User Menu */}
        <div className="flex items-center gap-2 sm:gap-3 ml-auto">
          {/* Dynamic Responsibility Switcher for Faculty with Multiple Assignments */}
          {isFaculty && assignments && assignments.length > 0 && (
            <div className="relative flex items-center bg-blue-50 border border-blue-200 rounded-lg px-2 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs text-blue-900 max-w-[180px] sm:max-w-none">
              <Layers className="w-3.5 h-3.5 text-blue-600 mr-1.5 shrink-0 hidden sm:inline" />
              <select
                value={activeAssignment ? activeAssignment._id || activeAssignment.id : ''}
                onChange={(e) => {
                  const selected = assignments.find((a) => (a._id || a.id) === e.target.value);
                  if (selected) {
                    switchAssignment(selected);
                    if (selected.responsibility === 'COORDINATOR') navigate('/coordinator/dashboard');
                    else if (selected.responsibility === 'SUPERVISOR') navigate('/supervisor/dashboard');
                    else if (selected.responsibility === 'EXAMINER') navigate('/examiner/dashboard');
                  }
                }}
                className="bg-transparent font-medium text-blue-950 focus:outline-none cursor-pointer pr-2 sm:pr-4 truncate w-full"
              >
                {assignments.map((a) => (
                  <option key={a._id || a.id} value={a._id || a.id}>
                    {a.responsibility === 'EXAMINER' && a.examinerSlot
                      ? `EXAMINER ${a.examinerSlot}`
                      : a.responsibility}{' '}
                    — {a.batchName} (Sem {a.semesterNumber})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Super Admin Label */}
          {isSuperAdmin && (
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-purple-700">
              <Shield className="w-3.5 h-3.5" />
              Admin
            </span>
          )}

          {/* Student ID + Password Button */}
          {isStudent && studentProfile && (
            <div className="flex items-center gap-2">
              <span className="hidden md:inline-block font-mono text-xs font-semibold text-gray-600">
                {studentProfile.registrationNo}
              </span>
              <button
                type="button"
                onClick={() => setProfileModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 transition-colors"
                title="Change password"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Password</span>
              </button>
            </div>
          )}

          {/* Notifications Trigger: Students see own-portal updates only; Staff/Admin see email dispatches */}
          {isStudent ? (
            <button
              type="button"
              onClick={() => setStudentNotifModalOpen(true)}
              className="relative p-2 text-gray-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors border border-gray-200 shadow-2xs"
              title="Portal Notifications"
            >
              <Bell className="w-4 h-4" />
              {studentNotifCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 px-1.5 py-0.2 bg-blue-600 text-white font-extrabold text-[10px] rounded-full shadow-xs border-2 border-white">
                  {studentNotifCount > 99 ? '99+' : studentNotifCount}
                </span>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setEmailModalOpen(true)}
              className="relative p-2 text-gray-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors border border-gray-200 shadow-2xs"
              title="Email Notifications & Portal Dispatches"
            >
              <Mail className="w-4 h-4" />
              {emailCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 px-1.5 py-0.2 bg-blue-600 text-white font-extrabold text-[10px] rounded-full shadow-xs border-2 border-white">
                  {emailCount > 99 ? '99+' : emailCount}
                </span>
              )}
            </button>
          )}

          {/* User Details & Profile Trigger */}
          <div className="flex items-center gap-1 sm:gap-2 border-l border-gray-200 pl-2 sm:pl-4">
            <button
              onClick={() => setProfileModalOpen(true)}
              className="flex items-center gap-2 text-left hover:bg-gray-50 p-1.5 rounded-lg transition-colors"
              title="Academic profile, password & digital signature"
            >
              <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-xs border border-blue-200 shrink-0">
                {user?.name?.charAt(0) || 'U'}
              </div>
              <div className="hidden md:block">
                <div className="text-xs font-bold text-gray-900">{user?.name}</div>
                <div className="text-[11px] text-gray-500">{user?.email}</div>
              </div>
            </button>

            <button
              onClick={logout}
              className="p-2 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
              title="Logout of Academic Portal"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Profile, Password & Signature Modal */}
      <Modal
        isOpen={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        title={isStudent ? 'Profile & Password' : 'Profile, Password & Signature'}
      >
        <div className="space-y-5">
          <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
            <div className="text-sm font-semibold text-gray-900">{user?.name}</div>
            <div className="text-xs text-gray-600">{user?.email}</div>
          </div>

          {/* Portal Password Change Section */}
          <form onSubmit={handleChangePassword} className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-blue-700" />
                Change Password
              </h4>
              <button
                type="button"
                onClick={() => setShowPasswords(!showPasswords)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-600 hover:text-blue-700"
              >
                {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{showPasswords ? 'Hide' : 'Show'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-gray-700 mb-1">Current Password</label>
                <input
                  type={showPasswords ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current"
                  className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-gray-700 mb-1">New Password</label>
                <input
                  type={showPasswords ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min 6 chars"
                  className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-gray-700 mb-1">Confirm New</label>
                <input
                  type={showPasswords ? 'text' : 'password'}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Confirm"
                  className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {passwordError && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                {passwordError}
              </div>
            )}
            {passwordMessage && (
              <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium">
                {passwordMessage}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={changingPassword}
                className="px-3.5 py-1.5 bg-blue-700 text-white rounded-lg text-xs font-bold hover:bg-blue-800 disabled:opacity-50"
              >
                {changingPassword ? 'Updating...' : 'Update Password'}
              </button>
            </div>
          </form>

          {/* STUDENT VIEW: Official Dual-Stamped FYP Documents */}
          {isStudent && (
            <div className="border-t pt-4 border-gray-200 space-y-3">
              <h4 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                Signed Documents
              </h4>

              {loadingRecords ? (
                <div className="text-center py-6 text-xs text-gray-500">Loading...</div>
              ) : studentRecords.length === 0 ? (
                <div className="p-4 bg-gray-50 border border-gray-200 rounded-xl text-center text-xs text-gray-500">
                  No documents uploaded yet.
                </div>
              ) : (
                <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                  {studentRecords.map((doc) => {
                    const hasSup = !!doc.supervisorApproval;
                    const hasCoord = !!doc.coordinatorApproval;
                    const isDualStamped = hasSup && hasCoord;

                    return (
                      <div
                        key={doc._id || doc.id}
                        className={`p-3.5 rounded-xl border transition-all space-y-2.5 ${
                          isDualStamped
                            ? 'bg-emerald-50/40 border-emerald-300'
                            : hasSup
                            ? 'bg-amber-50/30 border-amber-300'
                            : 'bg-white border-gray-200'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-gray-900">{doc.title}</span>
                              <span className="text-[11px] text-gray-500">
                                {doc.type} · v{doc.version}
                              </span>
                            </div>
                            <div className="text-[11px] text-gray-500 mt-0.5">
                              Sem {doc.semesterNumber} · {new Date(doc.createdAt).toLocaleDateString()}
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            {doc.cloudinaryUrl && (
                              <a
                                href={`/api/documents/${doc._id || doc.id}/view`}
                                target="_blank"
                                rel="noreferrer"
                                className="px-2.5 py-1 text-xs font-semibold bg-white border border-gray-300 rounded-lg text-blue-700 hover:bg-gray-50 inline-flex items-center gap-1"
                              >
                                <FileText className="w-3.5 h-3.5" /> Original
                              </a>
                            )}
                            {(hasSup || hasCoord) && (
                              <a
                                href={`/api/documents/${doc._id || doc.id}/view?format=certificate`}
                                target="_blank"
                                rel="noreferrer"
                                className="px-2.5 py-1 text-xs font-bold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 inline-flex items-center gap-1"
                              >
                                <FileSignature className="w-3.5 h-3.5" />
                                <span>{isDualStamped ? 'Sealed PDF' : 'Signed PDF'}</span>
                              </a>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-gray-100 text-[11px]">
                          <div className={`p-2 rounded-lg border ${hasSup ? 'bg-white border-blue-200 text-blue-950' : 'bg-gray-50 border-gray-200 text-gray-500'}`}>
                            <div className="font-bold flex items-center gap-1">
                              <CheckCircle2 className={`w-3 h-3 ${hasSup ? 'text-blue-600' : 'text-gray-400'}`} />
                              Supervisor
                            </div>
                            {hasSup ? (
                              <div className="text-[10px] text-gray-600 mt-0.5">
                                {doc.supervisorApproval.approvedByName} · {new Date(doc.supervisorApproval.approvedAt).toLocaleDateString()}
                              </div>
                            ) : (
                              <div className="text-[10px] text-amber-700 mt-0.5">Pending</div>
                            )}
                          </div>

                          <div className={`p-2 rounded-lg border ${hasCoord ? 'bg-white border-emerald-200 text-emerald-950' : 'bg-gray-50 border-gray-200 text-gray-500'}`}>
                            <div className="font-bold flex items-center gap-1">
                              <Stamp className={`w-3 h-3 ${hasCoord ? 'text-emerald-600' : 'text-gray-400'}`} />
                              Coordinator Seal
                            </div>
                            {hasCoord ? (
                              <div className="text-[10px] text-gray-600 mt-0.5">
                                {doc.coordinatorApproval.approvedByName} · {new Date(doc.coordinatorApproval.approvedAt).toLocaleDateString()}
                              </div>
                            ) : (
                              <div className="text-[10px] text-gray-500 mt-0.5">Pending</div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* FACULTY / ADMIN VIEW: Signature & Departmental Stamp Management */}
          {!isStudent && (
            <>
              <div>
                <h4 className="text-sm font-bold text-gray-900 mb-3 flex items-center gap-2">
                  <FileSignature className="w-4 h-4 text-blue-600" />
                  Digital Signature
                </h4>

                <div className="flex items-center gap-4">
                  {user?.signatureUrl ? (
                    <div className="p-2 bg-white border border-gray-300 rounded">
                      <img src={user.signatureUrl} alt="Signature" className="h-12 max-w-44 object-contain" />
                    </div>
                  ) : (
                    <div className="h-14 w-44 bg-gray-100 border border-dashed border-gray-300 rounded flex items-center justify-center text-xs text-gray-500">
                      No signature
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-block px-3 py-1.5 bg-white border border-gray-300 rounded-lg text-xs font-medium text-gray-700 hover:bg-gray-50 cursor-pointer">
                        Upload
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleFileUpload(e, 'sig')}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={handleGenerateSignature}
                        className="px-3 py-1.5 bg-blue-50 border border-blue-200 rounded-lg text-xs font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        Auto-Generate
                      </button>
                    </div>
                    {signatureBase64 && (
                      <div className="flex items-center gap-2">
                        <img src={signatureBase64} alt="Preview" className="h-8 border border-blue-200 rounded bg-white px-1" />
                        <span className="text-[11px] text-blue-600 font-medium">Ready</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Departmental Stamp */}
              <div className="border-t pt-4 border-gray-200">
                <h4 className="text-sm font-bold text-gray-900 mb-3">
                  Official Stamp
                </h4>

                <div className="flex items-center gap-4">
                  {user?.stampUrl ? (
                    <div className="p-2 bg-white border border-blue-200 rounded">
                      <img src={user.stampUrl} alt="Stamp" className="h-12 max-w-28 object-contain" />
                    </div>
                  ) : (
                    <div className="h-14 w-28 bg-gray-100 border border-dashed border-gray-300 rounded flex items-center justify-center text-xs text-gray-500">
                      No stamp
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-block px-3 py-1.5 bg-white border border-gray-300 rounded-lg text-xs font-medium text-gray-700 hover:bg-gray-50 cursor-pointer">
                        Upload
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleFileUpload(e, 'stamp')}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={handleGenerateStamp}
                        className="px-3 py-1.5 bg-blue-50 border border-blue-200 rounded-lg text-xs font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        Auto-Generate
                      </button>
                    </div>
                    {stampBase64 && (
                      <div className="flex items-center gap-2">
                        <img src={stampBase64} alt="Stamp Preview" className="h-8 border border-blue-200 rounded bg-white px-1" />
                        <span className="text-[11px] text-blue-600 font-medium">Ready</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}

          {credentialMessage && (
            <div
              className={`p-3 rounded-lg text-xs font-medium ${
                credentialMessage.includes('saved') || credentialMessage.includes('success')
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border border-rose-200'
              }`}
            >
              {credentialMessage}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t pt-4 border-gray-200">
            <button
              onClick={() => setProfileModalOpen(false)}
              className="px-4 py-2 text-xs font-medium border border-gray-300 rounded-lg hover:bg-gray-50"
            >
              Close
            </button>
            {!isStudent && (
              <button
                onClick={handleSaveCredentials}
                disabled={savingCredentials || (!signatureBase64 && !stampBase64)}
                className="px-4 py-2 text-xs font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                {savingCredentials ? 'Saving...' : 'Save'}
              </button>
            )}
          </div>
        </div>
      </Modal>

      {/* Staff/Admin Email Notifications Modal vs Student Own-Portal Notifications Modal */}
      {isStudent ? (
        <StudentNotificationModal
          isOpen={studentNotifModalOpen}
          onClose={() => setStudentNotifModalOpen(false)}
          studentProfile={studentProfile}
        />
      ) : (
        <EmailNotificationModal
          isOpen={emailModalOpen}
          onClose={() => setEmailModalOpen(false)}
          currentUser={user}
          activeAssignment={activeAssignment}
        />
      )}
    </>
  );
}
