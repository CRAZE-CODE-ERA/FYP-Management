import React from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  LayoutDashboard,
  Users,
  GraduationCap,
  Calendar,
  Layers,
  FileText,
  UserCheck,
  FolderOpen,
  MessageSquare,
  Video,
  Bell,
  Settings,
  ShieldCheck,
  Award,
  Clock,
  Sparkles,
  GitBranch,
  X,
  Stamp,
  BookOpen,
  BarChart3,
} from 'lucide-react';

export default function Sidebar({ studentData, isOpen = false, onClose }) {
  const { user, assignments, activeAssignment } = useAuth();

  const isSuperAdmin = user?.capabilities?.includes('ADMIN');
  const isStudent = user?.capabilities?.includes('STUDENT');
  const isFaculty = user?.capabilities?.includes('FACULTY');
  const hasExaminerUnlocked = Boolean(
    user?.examinerUnlocked || assignments?.some((a) => a.responsibility === 'EXAMINER')
  );

  // Determine active faculty responsibility
  const responsibility = activeAssignment?.responsibility || (isSuperAdmin ? 'ADMIN' : isStudent ? 'STUDENT' : 'COORDINATOR');

  const navClass = ({ isActive }) =>
    `flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-colors ${
      isActive
        ? 'bg-blue-700 text-white shadow-2xs'
        : 'text-slate-600 hover:text-blue-900 hover:bg-blue-50/70'
    }`;

  const wrapWithResponsiveDrawer = (asideContent) => (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-[1px] lg:hidden"
          onClick={onClose}
        />
      )}
      <aside
        onClick={(e) => {
          if (e.target.closest('a') && onClose) {
            onClose();
          }
        }}
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-gray-200 flex flex-col shrink-0 transform transition-transform duration-200 ease-in-out lg:static lg:translate-x-0 lg:min-h-[calc(100vh-4rem)] ${
          isOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
      >
        {asideContent}
        <div className="p-3 border-t border-gray-200 bg-slate-50/70 shrink-0">
          <NavLink
            to="/guide"
            className={({ isActive }) =>
              `flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-colors ${
                isActive
                  ? 'bg-blue-700 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-blue-900 hover:bg-blue-50/70'
              }`
            }
          >
            <BookOpen className="w-4 h-4" />
            <span>Portal Guide</span>
          </NavLink>
        </div>
      </aside>
    </>
  );

  // 1. STUDENT SIDEBAR (Strict phase visibility per Rules #3, #20, #30, #38)
  if (isStudent) {
    const portalActive = studentData?.batch?.portalsCreated && studentData?.team?.status === 'PORTAL_ACTIVE';
    const hasSupervisor =
      Boolean(studentData?.team?.supervisorId) ||
      (studentData?.proposal &&
        ['SUPERVISOR_APPROVED', 'COORDINATOR_REVIEW', 'APPROVED'].includes(studentData.proposal.status));
    const semester7Passed = studentData?.phases?.semester7?.status === 'LOCKED' || studentData?.team?.semesterNumber === 8;

    return wrapWithResponsiveDrawer(
      <>
        <div className="p-4 border-b border-gray-200 bg-gray-50/75 flex items-center justify-between">
          <div className="min-w-0">
            <div className="text-xs font-bold text-gray-800 truncate">
              {studentData?.batch?.name || 'Student Portal'}
            </div>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="lg:hidden p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-200/60"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {/* Rule #20: Before portal creation, student sees ONLY Team Registration! */}
          {!portalActive ? (
            <NavLink to="/student/team-registration" className={navClass}>
              <UserCheck className="w-4 h-4" />
              <span>Register Team</span>
            </NavLink>
          ) : (
            <>
              {/* Once supervisor is approved & chosen, Project Dashboard is hidden */}
              {!hasSupervisor && (
                <NavLink to="/student/dashboard" className={navClass}>
                  <LayoutDashboard className="w-4 h-4" />
                  <span>Project Dashboard</span>
                </NavLink>
              )}

              <NavLink to="/student/proposal" className={navClass}>
                <Sparkles className="w-4 h-4" />
                <span>Proposal & AI Analysis</span>
              </NavLink>

              <NavLink to="/student/templates" className={navClass}>
                <FolderOpen className="w-4 h-4" />
                <span>Document Templates</span>
              </NavLink>

              {/* Phase 1 (Semester 7), Chat & Academic Meetings only show after Supervisor is finalized */}
              {hasSupervisor && (
                <>
                  <NavLink to="/student/chat" className={navClass}>
                    <MessageSquare className="w-4 h-4" />
                    <span>Team-Supervisor Chat</span>
                  </NavLink>

                  <NavLink to="/student/semester-7" className={navClass}>
                    <Layers className="w-4 h-4" />
                    <span>Semester 7 (Phase 1)</span>
                  </NavLink>

                  {/* Rule #38: Semester 8 becomes active ONLY after Semester 7 PASS */}
                  {semester7Passed && (
                    <NavLink to="/student/semester-8" className={navClass}>
                      <GitBranch className="w-4 h-4" />
                      <span>Semester 8 (Phase 2)</span>
                    </NavLink>
                  )}

                  <NavLink to="/student/meetings" className={navClass}>
                    <Video className="w-4 h-4" />
                    <span>Academic Meetings</span>
                  </NavLink>
                </>
              )}

              <NavLink to="/student/announcements" className={navClass}>
                <Bell className="w-4 h-4" />
                <span>Announcements</span>
              </NavLink>
            </>
          )}
        </nav>
      </>
    );
  }

  // 2. SUPER ADMIN SIDEBAR
  if (isSuperAdmin) {
    return wrapWithResponsiveDrawer(
      <>
        <div className="p-4 border-b border-gray-200 bg-gray-50/75 flex items-center justify-between">
          <div className="text-xs font-bold text-purple-900">Admin</div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="lg:hidden p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-200/60"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          <NavLink to="/admin/dashboard" className={navClass}>
            <LayoutDashboard className="w-4 h-4" />
            <span>Overview & Analytics</span>
          </NavLink>
          <NavLink to="/admin/batches" className={navClass}>
            <GraduationCap className="w-4 h-4" />
            <span>Batches & Semesters</span>
          </NavLink>
          <NavLink to="/admin/progress" className={navClass}>
            <BarChart3 className="w-4 h-4" />
            <span>Marks &amp; Progress</span>
          </NavLink>
          <NavLink to="/admin/assignments" className={navClass}>
            <Layers className="w-4 h-4" />
            <span>Academic Assignments</span>
          </NavLink>
          <NavLink to="/admin/users" className={navClass}>
            <Users className="w-4 h-4" />
            <span>User Accounts</span>
          </NavLink>
          <NavLink to="/admin/settings" className={navClass}>
            <Settings className="w-4 h-4" />
            <span>System Policies</span>
          </NavLink>
          <NavLink to="/admin/audit-logs" className={navClass}>
            <ShieldCheck className="w-4 h-4" />
            <span>Audit Trail Logs</span>
          </NavLink>
        </nav>
      </>
    );
  }

  // 3. FACULTY SIDEBAR (Dynamically adapts to currently active assignment: COORDINATOR, SUPERVISOR, EXAMINER)
  return wrapWithResponsiveDrawer(
    <>
      <div className="p-4 border-b border-gray-200 bg-blue-50/50 flex items-center justify-between">
        <div className="min-w-0">
          <div className="text-xs font-bold text-gray-900">
            {responsibility}
          </div>
          {activeAssignment && (
            <div className="text-[11px] text-gray-600 truncate mt-0.5">
              {activeAssignment.batchName} · Sem {activeAssignment.semesterNumber}
            </div>
          )}
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="lg:hidden p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-200/60"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {responsibility === 'COORDINATOR' && (
          <>
            <NavLink to="/coordinator/dashboard" className={navClass}>
              <LayoutDashboard className="w-4 h-4" />
              <span>Batch Workspace</span>
            </NavLink>
            <NavLink to="/coordinator/students" className={navClass}>
              <Users className="w-4 h-4" />
              <span>Student Roster</span>
            </NavLink>
            <NavLink to="/coordinator/team-requests" className={navClass}>
              <UserCheck className="w-4 h-4" />
              <span>Team Requests & Portals</span>
            </NavLink>
            <NavLink to="/coordinator/topics" className={navClass}>
              <FolderOpen className="w-4 h-4" />
              <span>Project Topics</span>
            </NavLink>
            <NavLink to="/coordinator/proposals" className={navClass}>
              <Stamp className="w-4 h-4" />
              <span>Deliverables & Stamping</span>
            </NavLink>
            <NavLink to="/coordinator/templates" className={navClass}>
              <FolderOpen className="w-4 h-4" />
              <span>Phase Templates</span>
            </NavLink>
            <NavLink to="/coordinator/presentations" className={navClass}>
              <Award className="w-4 h-4" />
              <span>Defense Sessions</span>
            </NavLink>
            <NavLink to="/coordinator/scores" className={navClass}>
              <BarChart3 className="w-4 h-4" />
              <span>Batch Scores</span>
            </NavLink>
            <NavLink to="/coordinator/announcements" className={navClass}>
              <Bell className="w-4 h-4" />
              <span>Announcements</span>
            </NavLink>
            <NavLink to="/coordinator/meetings" className={navClass}>
              <Video className="w-4 h-4" />
              <span>Meetings</span>
            </NavLink>

            <div className="pt-3 pb-1 px-3.5 text-[11px] font-bold text-blue-700 border-t border-gray-100 mt-2">
              Supervision
            </div>
            <NavLink to="/supervisor/teams" className={navClass}>
              <Users className="w-4 h-4" />
              <span>My Supervised Teams</span>
            </NavLink>
            <NavLink to="/supervisor/proposals" className={navClass}>
              <Sparkles className="w-4 h-4" />
              <span>Supervisor Proposal Reviews</span>
            </NavLink>
            <NavLink to="/supervisor/documents" className={navClass}>
              <Layers className="w-4 h-4" />
              <span>Documents & Signatures</span>
            </NavLink>
            <NavLink to="/supervisor/chat" className={navClass}>
              <MessageSquare className="w-4 h-4" />
              <span>Team-Supervisor Chat</span>
            </NavLink>
            {hasExaminerUnlocked && (
              <NavLink to="/examiner/dashboard" className={navClass}>
                <Award className="w-4 h-4 text-amber-600" />
                <span>Examiner Grading</span>
              </NavLink>
            )}
          </>
        )}

        {responsibility === 'SUPERVISOR' && (
          <>
            <NavLink to="/supervisor/dashboard" className={navClass}>
              <LayoutDashboard className="w-4 h-4" />
              <span>Supervisor Dashboard</span>
            </NavLink>
            <NavLink to="/supervisor/teams" className={navClass}>
              <Users className="w-4 h-4" />
              <span>My Assigned Teams</span>
            </NavLink>
            <NavLink to="/supervisor/topics" className={navClass}>
              <FolderOpen className="w-4 h-4" />
              <span>My Project Topics</span>
            </NavLink>
            <NavLink to="/supervisor/proposals" className={navClass}>
              <FileText className="w-4 h-4" />
              <span>Proposal Reviews</span>
            </NavLink>
            <NavLink to="/supervisor/documents" className={navClass}>
              <Layers className="w-4 h-4" />
              <span>Documents & Signatures</span>
            </NavLink>
            <NavLink to="/supervisor/chat" className={navClass}>
              <MessageSquare className="w-4 h-4" />
              <span>Student Chat</span>
            </NavLink>
            <NavLink to="/supervisor/meetings" className={navClass}>
              <Video className="w-4 h-4" />
              <span>Meetings</span>
            </NavLink>
            <NavLink to="/supervisor/announcements" className={navClass}>
              <Bell className="w-4 h-4" />
              <span>Announcements</span>
            </NavLink>
            {hasExaminerUnlocked && (
              <div className="pt-2 mt-2 border-t border-gray-100">
                <NavLink to="/examiner/dashboard" className={navClass}>
                  <Award className="w-4 h-4 text-amber-600" />
                  <span>Examiner Portal (Unlocked)</span>
                </NavLink>
              </div>
            )}
          </>
        )}

        {responsibility === 'EXAMINER' && (
          <>
            <NavLink to="/examiner/dashboard" className={navClass}>
              <Award className="w-4 h-4 text-amber-600" />
              <span>Examiner Grading</span>
            </NavLink>
            <div className="pt-2 mt-2 border-t border-gray-100">
              <div className="px-3.5 py-1 text-[11px] font-bold text-gray-500">
                Supervision
              </div>
              <NavLink to="/supervisor/dashboard" className={navClass}>
                <LayoutDashboard className="w-4 h-4" />
                <span>Supervisor Dashboard</span>
              </NavLink>
              <NavLink to="/supervisor/teams" className={navClass}>
                <Users className="w-4 h-4" />
                <span>My Assigned Teams</span>
              </NavLink>
              <NavLink to="/supervisor/topics" className={navClass}>
                <FolderOpen className="w-4 h-4" />
                <span>My Project Topics</span>
              </NavLink>
              <NavLink to="/supervisor/proposals" className={navClass}>
                <FileText className="w-4 h-4" />
                <span>Proposal Reviews</span>
              </NavLink>
              <NavLink to="/supervisor/documents" className={navClass}>
                <Layers className="w-4 h-4" />
                <span>Documents & Signatures</span>
              </NavLink>
              <NavLink to="/supervisor/chat" className={navClass}>
                <MessageSquare className="w-4 h-4" />
                <span>Student Chat</span>
              </NavLink>
              <NavLink to="/supervisor/meetings" className={navClass}>
                <Video className="w-4 h-4" />
                <span>Meetings</span>
              </NavLink>
              <NavLink to="/supervisor/announcements" className={navClass}>
                <Bell className="w-4 h-4" />
                <span>Announcements</span>
              </NavLink>
            </div>
          </>
        )}
      </nav>
    </>
  );
}
