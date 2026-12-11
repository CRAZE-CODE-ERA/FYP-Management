import React, { useState, useEffect } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  GraduationCap,
  UserCheck,
  Stamp,
  Award,
  Shield,
  Play,
  Pause,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  FileSpreadsheet,
  Lock,
  Unlock,
  MessageSquare,
  Calendar,
  FileSignature,
  Users,
  Settings,
  BookOpen,
  Megaphone,
  Layers,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';

const ROLE_GUIDES = [
  {
    id: 'student',
    label: 'Student',
    subtitle: 'Team pairing, AI proposal check, deliverables & defense progression',
    accent: 'emerald',
    icon: GraduationCap,
    capabilities: [
      { icon: UserCheck, title: 'Pair Into a Team', desc: 'Select one batch classmate before the deadline.' },
      { icon: Sparkles, title: 'AI Originality Check', desc: 'Scan your proposal against past FYP archives.' },
      { icon: MessageSquare, title: 'Private Supervisor Chat', desc: 'Chat directly once your proposal is approved.' },
      { icon: FileSignature, title: 'Track Signed PDFs', desc: 'Download supervisor-signed & coordinator-sealed records.' },
    ],
    steps: [
      {
        title: '1. Pair With Your Teammate',
        summary: 'Before portals open, your sidebar only shows Register Team. Enter your Registration No and pick one batch classmate before the deadline.',
        actions: [
          'Open Register Team from the left menu.',
          'Enter your registration number and select a teammate.',
          'Submit to generate your official TEAM code.',
        ],
        route: '/student/team-registration',
        routeLabel: 'Open Team Registration',
        scene: 'student-team',
      },
      {
        title: '2. Portal Activation & Login Credentials',
        summary: 'Your Batch Coordinator activates team portals and sends your login credentials via email. Once active, all workspace tabs unlock automatically.',
        actions: [
          'Check your email for portal activation confirmation.',
          'Sign in using your institutional email and password.',
          'Use the bell icon anytime to view your own portal updates.',
        ],
        route: '/student/dashboard',
        routeLabel: 'Open Student Dashboard',
        scene: 'student-portal',
      },
      {
        title: '3. AI Originality Check & Proposal Submission',
        summary: 'Choose an available supervisor topic or enter your own project idea, run the mandatory AI Similarity Check, and submit to your supervisor.',
        actions: [
          'Select a supervisor topic or draft a custom proposal.',
          'Click Run AI Check to verify originality score.',
          'Submit your proposal for supervisor evaluation.',
        ],
        route: '/student/proposal',
        routeLabel: 'Open Proposal Page',
        scene: 'student-ai',
      },
      {
        title: '4. Team Chat, Meetings & Dual-Signed Docs',
        summary: 'Once approved, Team Chat unlocks. Upload Semester 7 deliverables and track both your Supervisor signature and Coordinator departmental seal.',
        actions: [
          'Message your supervisor in Team-Supervisor Chat.',
          'Check scheduled consultations in Academic Meetings.',
          'Upload files in Semester 7 and download sealed certificates.',
        ],
        route: '/student/semester-7',
        routeLabel: 'Open Semester 7',
        scene: 'student-stamp',
      },
      {
        title: '5. Pass Sem 7 Defense to Unlock Semester 8',
        summary: 'Passing your Semester 7 defense locks Sem 7 permanently and opens Semester 8 so you can upload your final Thesis, Code Repo, and Defense deck.',
        actions: [
          'Attend your scheduled Semester 7 defense.',
          'Wait for the Examiner PASS verdict to unlock Sem 8.',
          'Submit your final Thesis and Source Code links in Sem 8.',
        ],
        route: '/student/semester-8',
        routeLabel: 'Open Semester 8',
        scene: 'student-sem8',
      },
    ],
  },
  {
    id: 'supervisor',
    label: 'Supervisor',
    subtitle: 'Topic publishing, proposal approvals, team mentoring & document signatures',
    accent: 'blue',
    icon: Users,
    capabilities: [
      { icon: BookOpen, title: 'Publish Project Topics', desc: 'Offer research ideas for batch teams to pick.' },
      { icon: CheckCircle2, title: 'Evaluate Proposals', desc: 'Inspect AI similarity scores and approve or guide revisions.' },
      { icon: MessageSquare, title: 'Mentor via Chat & Meetings', desc: 'Communicate privately and schedule team check-ins.' },
      { icon: FileSignature, title: 'Digitally Sign Reports', desc: 'Sign deliverables once you save your signature in Profile.' },
    ],
    steps: [
      {
        title: '1. Save Your Digital Signature Once',
        summary: 'Click your name in the top-right header to upload or generate your digital signature. It is reused automatically whenever you approve team documents.',
        actions: [
          'Click your profile button in the top-right header.',
          'Upload a signature image or click Generate Digital Signature.',
          'Save to cloud storage so signing takes one click.',
        ],
        route: '/supervisor/dashboard',
        routeLabel: 'Open Supervisor Dashboard',
        scene: 'sup-signature',
      },
      {
        title: '2. Publish Topics & Review Proposals',
        summary: 'Post project topics in My Project Topics, then inspect incoming proposals with their AI Similarity score and Approve, Request Changes, or Reject.',
        actions: [
          'Add available project ideas with technology tags.',
          'Check team registration numbers and AI scores on proposals.',
          'Approve proposals to become the team supervisor and open chat.',
        ],
        route: '/supervisor/proposals',
        routeLabel: 'Open Proposal Reviews',
        scene: 'sup-proposal',
      },
      {
        title: '3. Mentor Teams via Chat & Meetings',
        summary: 'Guide each accepted team in a dedicated Team-Supervisor Chat room and schedule structured consultation meetings with locations or video links.',
        actions: [
          'Open Student Chat to reply directly to your teams.',
          'Create scheduled meetings with date, time, and room link.',
          'Post team or group updates in Announcements.',
        ],
        route: '/supervisor/chat',
        routeLabel: 'Open Student Chat',
        scene: 'sup-chat',
      },
      {
        title: '4. Sign & Forward Team Deliverables',
        summary: 'Review Semester 7 and Semester 8 uploads in Documents & Signatures. Signing endorses the file and forwards it to the Coordinator for the final seal.',
        actions: [
          'Select your supervised team from the dropdown.',
          'Inspect the uploaded PDF or DOCX deliverable.',
          'Click Digitally Sign & Approve to forward to Coordinator.',
        ],
        route: '/supervisor/documents',
        routeLabel: 'Open Documents & Signatures',
        scene: 'sup-sign-doc',
      },
    ],
  },
  {
    id: 'coordinator',
    label: 'Coordinator',
    subtitle: 'Excel student import, portal activation, document sealing & defense scheduling',
    accent: 'indigo',
    icon: Stamp,
    capabilities: [
      { icon: FileSpreadsheet, title: 'Excel Batch Import', desc: 'Export template and onboard full classes in one click.' },
      { icon: Unlock, title: 'Activate Team Portals', desc: 'Set deadlines and turn pending teams into active portals.' },
      { icon: Stamp, title: 'Official Department Seal', desc: 'Apply final signature & stamp to lock verified documents.' },
      { icon: Award, title: 'Schedule Defenses', desc: 'Assign dates to unlock Examiner access for each group supervisor.' },
    ],
    steps: [
      {
        title: '1. Import Full Student Roster via Excel',
        summary: 'In Student Roster, download the ready-made Excel layout using Export Template, fill in students, and upload it with Import Batch.',
        actions: [
          'Click Export Template to download the Excel file.',
          'Add Reg No, Name, Email, and optional Initial Password.',
          'Click Import Batch—all accounts receive credential emails.',
        ],
        route: '/coordinator/students',
        routeLabel: 'Open Student Roster',
        scene: 'coord-excel',
      },
      {
        title: '2. Set Registration Deadline & Create Portals',
        summary: 'Configure the team registration deadline, inspect submitted student pairs in Team Requests, and click Create Portals to activate their workspaces.',
        actions: [
          'Set the batch registration closing date and time.',
          'Review paired student registration numbers.',
          'Click Create Portals to email credentials & activate Sem 7.',
        ],
        route: '/coordinator/team-requests',
        routeLabel: 'Open Team Requests',
        scene: 'coord-portals',
      },
      {
        title: '3. Approve Proposals & Apply Official Seal',
        summary: 'Review supervisor-approved proposals and deliverables in Deliverables & Stamping, then stamp documents with your signature and departmental seal.',
        actions: [
          'Ensure both Signature and Official Seal are saved in Profile.',
          'Grant final coordinator approval on reviewed proposals.',
          'Seal and lock supervisor-signed documents.',
        ],
        route: '/coordinator/proposals',
        routeLabel: 'Open Deliverables & Stamping',
        scene: 'coord-seal',
      },
      {
        title: '4. Schedule Defenses & Unlock Supervisor Examiner',
        summary: 'Upload official Word/PDF phase templates, publish announcements, and assign defense dates. Scheduling a date unlocks the Examiner Portal for that group’s Supervisor.',
        actions: [
          'Upload templates in Phase Templates for student download.',
          'Pick a team and defense date—Examiner access unlocks for its Supervisor.',
          'Send batch-wide notices via Announcements.',
        ],
        route: '/coordinator/presentations',
        routeLabel: 'Open Defense Sessions',
        scene: 'coord-defense',
      },
    ],
  },
  {
    id: 'examiner',
    label: 'Examiner',
    subtitle: 'Unlocked for each group’s Supervisor once the Coordinator assigns a defense date',
    accent: 'amber',
    icon: Award,
    capabilities: [
      { icon: Unlock, title: 'Auto-Unlocked by Date', desc: 'Unlocks for your groups when Coordinator sets a defense date.' },
      { icon: CheckCircle2, title: 'Grade After Consultation', desc: 'Enter marks & verdict after consulting panel examiners.' },
      { icon: Lock, title: 'Sem 7 Lock -> Sem 8 Open', desc: 'PASS in Sem 7 locks Sem 7 and unlocks Sem 8 automatically.' },
      { icon: Megaphone, title: 'Instant Result Alerts', desc: 'Students, supervisors & coordinators are notified on save.' },
    ],
    steps: [
      {
        title: '1. Unlock Examiner Portal via Defense Date',
        summary: 'Your Examiner Portal stays locked until the Batch Coordinator assigns a defense date for one of your supervised groups, then unlocks automatically.',
        actions: [
          'Wait for the Coordinator to schedule a defense date for your group.',
          'Open Examiner Portal (Unlocked) from your sidebar or role switcher.',
          'Click Grade Defense on your scheduled team.',
        ],
        route: '/examiner/dashboard',
        routeLabel: 'Open Defense Grading',
        scene: 'exam-queue',
      },
      {
        title: '2. Enter Marks, Verdict & Comments',
        summary: 'Award obtained marks, write actionable panel feedback, and choose PASS or FAIL_IDEA based on the presentation.',
        actions: [
          'Enter numeric marks and maximum marks.',
          'Select PASS or FAIL_IDEA verdict.',
          'Add concise remarks for the student team and supervisor.',
        ],
        route: '/examiner/dashboard',
        routeLabel: 'Open Defense Grading',
        scene: 'exam-grade',
      },
      {
        title: '3. Automatic Semester Progression',
        summary: 'Submitting PASS in Semester 7 automatically locks Semester 7 deliverables and unlocks Semester 8; PASS in Semester 8 marks the project COMPLETED.',
        actions: [
          'Sem 7 PASS locks Sem 7 files & opens Sem 8 workspace.',
          'Sem 8 PASS completes the team FYP lifecycle.',
          'FAIL_IDEA sends the team back to revise their proposal.',
        ],
        route: '/examiner/dashboard',
        routeLabel: 'Open Defense Grading',
        scene: 'exam-advance',
      },
    ],
  },
  {
    id: 'admin',
    label: 'Super Admin',
    subtitle: 'Department governance, batches, role assignments, user accounts & audits',
    accent: 'purple',
    icon: Shield,
    capabilities: [
      { icon: GraduationCap, title: 'Manage Batches', desc: 'Create cohorts and advance batches from Sem 7 to Sem 8.' },
      { icon: Users, title: 'Separate User Tables', desc: 'Manage Faculty/Admins and Student accounts cleanly.' },
      { icon: Layers, title: 'Coordinator & Supervisor Roles', desc: 'Assign faculty per batch; Examiner unlocks on defense schedule.' },
      { icon: Settings, title: 'Marks Progress & Audits', desc: 'Track semester-wise batch marks, quotas & activity logs.' },
    ],
    steps: [
      {
        title: '1. Create Academic Batches',
        summary: 'Start every cohort in Batches & Semesters (e.g., BSCS Spring 2026) and advance the batch from Semester 7 to Semester 8 when the term progresses.',
        actions: [
          'Open Batches & Semesters and click Create Batch.',
          'Monitor current semester and portal activation state.',
          'Click Advance Semester when ready for Phase 2.',
        ],
        route: '/admin/batches',
        routeLabel: 'Open Batches & Semesters',
        scene: 'admin-batch',
      },
      {
        title: '2. Manage Faculty & Student Accounts',
        summary: 'User Accounts separates Faculty & Administrators from Students (with Registration Numbers & Batch). You can provision, activate, deactivate, or delete accounts.',
        actions: [
          'View Faculty & Admins and Students in separate tables.',
          'Provision new accounts—credentials email automatically.',
          'Activate, deactivate, or delete accounts as needed.',
        ],
        route: '/admin/users',
        routeLabel: 'Open User Accounts',
        scene: 'admin-users',
      },
      {
        title: '3. Assign Coordinator & Supervisor Roles',
        summary: 'Faculty are assigned as Coordinator or Supervisor per batch and semester. Defense grading is done by each group’s Supervisor once the Coordinator schedules a defense date.',
        actions: [
          'Open Academic Assignments and choose a faculty member.',
          'Pick Batch, Semester (7 or 8), and Coordinator or Supervisor.',
          'Revoke old assignments without losing historical records.',
        ],
        route: '/admin/assignments',
        routeLabel: 'Open Academic Assignments',
        scene: 'admin-assign',
      },
      {
        title: '4. Track Batch Marks, Policies & Audit Logs',
        summary: 'Inspect semester-wise group progress and marks across every batch in Marks & Progress, configure System Policies, and review chronological Audit Trail Logs.',
        actions: [
          'Open Marks & Progress to view Sem 7 & Sem 8 marks per group.',
          'Set Max Teams Per Supervisor & AI Similarity Threshold.',
          'Inspect Audit Trail Logs for full accountability.',
        ],
        route: '/admin/progress',
        routeLabel: 'Open Marks & Progress',
        scene: 'admin-policy',
      },
    ],
  },
];

function AnimatedStepVisual({ scene }) {
  return (
    <div className="relative w-full h-64 sm:h-72 rounded-xl bg-slate-900 text-white p-5 overflow-hidden flex flex-col justify-between border border-slate-800 shadow-inner">
      {/* Subtle architectural grid */}
      <div
        className="absolute inset-0 opacity-10 pointer-events-none"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.2) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.2) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
      />

      {scene === 'student-team' && (
        <div className="relative z-10 my-auto flex flex-col items-center gap-4">
          <div className="flex items-center gap-3 sm:gap-5">
            <motion.div
              initial={{ x: -30, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ duration: 0.5 }}
              className="px-3.5 py-2.5 rounded-lg bg-slate-800 border border-emerald-500/40 text-center"
            >
              <div className="text-[11px] text-slate-400">You</div>
              <div className="font-mono text-xs font-bold text-emerald-300 tabular-nums">SP22-BCS-001</div>
            </motion.div>

            <motion.div
              animate={{ scale: [1, 1.15, 1] }}
              transition={{ repeat: Infinity, duration: 1.8 }}
              className="w-8 h-8 rounded-full bg-emerald-600/30 border border-emerald-400 flex items-center justify-center text-emerald-300 text-xs font-bold"
            >
              +
            </motion.div>

            <motion.div
              initial={{ x: 30, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ duration: 0.5, delay: 0.15 }}
              className="px-3.5 py-2.5 rounded-lg bg-slate-800 border border-emerald-500/40 text-center"
            >
              <div className="text-[11px] text-slate-400">Teammate</div>
              <div className="font-mono text-xs font-bold text-emerald-300 tabular-nums">SP22-BCS-002</div>
            </motion.div>
          </div>

          <motion.div
            initial={{ y: 12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.45, duration: 0.4 }}
            className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold flex items-center gap-2 shadow-lg"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Team Created: TEAM-001</span>
          </motion.div>
        </div>
      )}

      {scene === 'student-portal' && (
        <div className="relative z-10 my-auto max-w-sm mx-auto w-full space-y-3">
          <div className="flex items-center justify-between bg-slate-800/90 border border-slate-700 rounded-lg px-3.5 py-2">
            <span className="text-xs font-medium text-slate-200">Coordinator Action</span>
            <motion.span
              animate={{ opacity: [0.6, 1, 0.6] }}
              transition={{ repeat: Infinity, duration: 1.6 }}
              className="text-xs font-semibold text-emerald-400"
            >
              Portals Activated
            </motion.span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {['Proposal & AI', 'Templates', 'Semester 7', 'Portal Alerts'].map((item, idx) => (
              <motion.div
                key={item}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 + idx * 0.12 }}
                className="p-2.5 rounded-lg bg-slate-800 border border-emerald-500/30 flex items-center gap-2 text-xs text-slate-100"
              >
                <Unlock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="truncate">{item}</span>
              </motion.div>
            ))}
          </div>
        </div>
      )}

      {scene === 'student-ai' && (
        <div className="relative z-10 my-auto max-w-sm mx-auto w-full space-y-3 bg-slate-800/90 border border-slate-700 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300 font-medium">AI Originality Check</span>
            <span className="font-mono text-emerald-400 font-bold tabular-nums">14% Similarity · Low Risk</span>
          </div>
          <div className="h-2.5 w-full bg-slate-700 rounded-full overflow-hidden">
            <motion.div
              initial={{ width: '0%' }}
              animate={{ width: '86%' }}
              transition={{ duration: 1.1, ease: 'easeOut' }}
              className="h-full bg-emerald-500 rounded-full"
            />
          </div>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.7 }}
            className="flex items-center justify-between pt-1 text-xs text-slate-300"
          >
            <span>Ready to submit to Supervisor</span>
            <span className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold">Submitted</span>
          </motion.div>
        </div>
      )}

      {scene === 'student-stamp' && (
        <div className="relative z-10 my-auto max-w-sm mx-auto w-full space-y-3">
          <motion.div
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.4 }}
            className="p-3 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-between text-xs"
          >
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-sky-400" />
              <span>Team Chat Unlocked</span>
            </div>
            <span className="text-sky-300 font-medium">Active</span>
          </motion.div>
          <div className="grid grid-cols-2 gap-2.5">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.25 }}
              className="p-3 rounded-lg bg-slate-800 border border-blue-500/40 text-xs space-y-1"
            >
              <div className="text-blue-300 font-semibold flex items-center gap-1.5">
                <FileSignature className="w-3.5 h-3.5" /> Step 1
              </div>
              <div className="text-slate-200">Supervisor Signed</div>
            </motion.div>
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.55 }}
              className="p-3 rounded-lg bg-slate-800 border border-emerald-500/40 text-xs space-y-1"
            >
              <div className="text-emerald-300 font-semibold flex items-center gap-1.5">
                <Stamp className="w-3.5 h-3.5" /> Step 2
              </div>
              <div className="text-slate-200">Coordinator Sealed</div>
            </motion.div>
          </div>
        </div>
      )}

      {(scene === 'student-sem8' || scene === 'exam-advance') && (
        <div className="relative z-10 my-auto max-w-md mx-auto w-full flex items-center justify-between gap-2">
          <motion.div
            initial={{ opacity: 0.5 }}
            animate={{ opacity: 1 }}
            className="flex-1 p-3.5 rounded-xl bg-slate-800 border border-slate-700 text-center space-y-1"
          >
            <Lock className="w-4 h-4 text-slate-400 mx-auto" />
            <div className="text-xs font-semibold text-slate-200">Semester 7</div>
            <div className="text-[11px] text-emerald-400">PASS · Locked</div>
          </motion.div>

          <motion.div
            animate={{ x: [0, 6, 0] }}
            transition={{ repeat: Infinity, duration: 1.5 }}
          >
            <ArrowRight className="w-5 h-5 text-emerald-400" />
          </motion.div>

          <motion.div
            initial={{ scale: 0.92, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.35 }}
            className="flex-1 p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-500/50 text-center space-y-1"
          >
            <Unlock className="w-4 h-4 text-emerald-400 mx-auto" />
            <div className="text-xs font-semibold text-white">Semester 8</div>
            <div className="text-[11px] text-emerald-300">Open for Thesis</div>
          </motion.div>
        </div>
      )}

      {scene === 'sup-signature' && (
        <div className="relative z-10 my-auto max-w-sm mx-auto w-full bg-white text-slate-900 rounded-xl p-4 space-y-2 shadow-lg">
          <div className="text-[11px] font-semibold text-slate-500">Faculty Digital Signature Preview</div>
          <div className="h-16 border border-dashed border-blue-300 rounded-lg bg-blue-50/40 flex items-center justify-center relative overflow-hidden">
            <motion.svg viewBox="0 0 220 50" className="w-48 h-12">
              <motion.path
                d="M 15 35 Q 40 10, 65 32 T 115 28 T 165 30 L 200 30"
                fill="transparent"
                stroke="#1d4ed8"
                strokeWidth="3"
                strokeLinecap="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 1.4, ease: 'easeInOut' }}
              />
            </motion.svg>
          </div>
          <div className="text-[11px] text-emerald-700 font-semibold">Saved once — reused on every approval</div>
        </div>
      )}

      {scene === 'sup-proposal' && (
        <div className="relative z-10 my-auto max-w-sm mx-auto w-full bg-slate-800 border border-slate-700 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white">TEAM-001 · Smart Campus Nav</span>
            <span className="font-mono text-[11px] text-emerald-400 tabular-nums">AI: 12%</span>
          </div>
          <div className="grid grid-cols-3 gap-2 pt-1">
            <motion.div
              animate={{ scale: [1, 1.05, 1] }}
              transition={{ repeat: Infinity, duration: 1.8 }}
              className="py-1.5 rounded bg-emerald-600 text-center text-xs font-semibold text-white"
            >
              Approve
            </motion.div>
            <div className="py-1.5 rounded bg-slate-700 text-center text-xs text-slate-300">Revise</div>
            <div className="py-1.5 rounded bg-slate-700 text-center text-xs text-slate-300">Reject</div>
          </div>
        </div>
      )}

      {scene === 'sup-chat' && (
        <div className="relative z-10 my-auto max-w-sm mx-auto w-full space-y-2.5">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-slate-800 border border-slate-700 rounded-lg p-2.5 text-xs text-slate-200 w-4/5"
          >
            Student: Uploaded our revised architecture diagram.
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
            className="bg-blue-700 rounded-lg p-2.5 text-xs text-white w-4/5 ml-auto"
          >
            Supervisor: Looks good! Scheduled meeting for Thursday 2 PM.
          </motion.div>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.75 }}
            className="flex items-center gap-2 text-[11px] text-sky-300 pt-1"
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Meeting invite emailed to both teammates</span>
          </motion.div>
        </div>
      )}

      {scene === 'sup-sign-doc' && (
        <div className="relative z-10 my-auto max-w-sm mx-auto w-full bg-slate-800 border border-slate-700 rounded-xl p-4 space-y-3">
          <div className="text-xs font-semibold text-white">Semester 7 Report v2.pdf</div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">Status:</span>
            <motion.span
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.4 }}
              className="text-blue-300 font-semibold"
            >
              Supervisor Signed &rarr; Sent to Coordinator
            </motion.span>
          </div>
        </div>
      )}

      {scene === 'coord-excel' && (
        <div className="relative z-10 my-auto max-w-sm mx-auto w-full space-y-2.5">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span className="flex items-center gap-1.5 font-semibold text-emerald-300">
              <FileSpreadsheet className="w-4 h-4" /> batch_roster.xlsx
            </span>
            <span>Import Batch</span>
          </div>
          <div className="space-y-1.5">
            {['SP22-BCS-001 · Ali Raza', 'SP22-BCS-002 · Sara Khan', 'SP22-BCS-003 · Hamza Tariq'].map((row, idx) => (
              <motion.div
                key={row}
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.15 + idx * 0.2 }}
                className="px-3 py-1.5 rounded bg-slate-800 border border-slate-700 text-xs font-mono text-slate-200 flex justify-between"
              >
                <span>{row}</span>
                <span className="text-emerald-400">Imported</span>
              </motion.div>
            ))}
          </div>
        </div>
      )}

      {scene === 'coord-portals' && (
        <div className="relative z-10 my-auto max-w-sm mx-auto w-full space-y-3 text-center">
          <div className="p-3 rounded-lg bg-slate-800 border border-slate-700 text-xs text-slate-200">
            Pending Team Requests: <strong className="text-white">TEAM-001, TEAM-002</strong>
          </div>
          <motion.div
            animate={{ scale: [1, 1.04, 1] }}
            transition={{ repeat: Infinity, duration: 1.8 }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold shadow-lg"
          >
            <Unlock className="w-4 h-4" />
            <span>Create Portals & Send Credentials</span>
          </motion.div>
        </div>
      )}

      {scene === 'coord-seal' && (
        <div className="relative z-10 my-auto max-w-sm mx-auto w-full bg-white text-slate-900 rounded-xl p-4 flex items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-xs font-bold">Official Deliverable</div>
            <div className="text-[11px] text-slate-500">Supervisor Signed</div>
            <div className="text-[11px] text-emerald-700 font-semibold">Locked & Verified</div>
          </div>
          <motion.div
            initial={{ scale: 1.6, opacity: 0, rotate: -14 }}
            animate={{ scale: 1, opacity: 1, rotate: -6 }}
            transition={{ type: 'spring', stiffness: 220, damping: 14, delay: 0.25 }}
            className="px-3 py-2 border-2 border-blue-700 rounded text-center text-blue-800"
          >
            <div className="text-[10px] font-bold">CS DEPARTMENT</div>
            <div className="text-xs font-extrabold">OFFICIAL SEAL</div>
          </motion.div>
        </div>
      )}

      {scene === 'coord-defense' && (
        <div className="relative z-10 my-auto max-w-sm mx-auto w-full bg-slate-800 border border-slate-700 rounded-xl p-4 space-y-2.5 text-xs">
          <div className="font-semibold text-white">Semester 7 Defense Session</div>
          <div className="grid grid-cols-2 gap-2 text-slate-300">
            <div className="p-2 rounded bg-slate-900/80">Team: TEAM-001</div>
            <div className="p-2 rounded bg-slate-900/80">Examiner: Group Supervisor</div>
          </div>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.4 }}
            className="text-emerald-400 font-medium"
          >
            Examiner Portal unlocked for Supervisor &amp; schedule emailed
          </motion.div>
        </div>
      )}

      {scene === 'exam-queue' && (
        <div className="relative z-10 my-auto max-w-sm mx-auto w-full space-y-2">
          {['TEAM-001 · Sem 7 Midterm', 'TEAM-004 · Sem 8 Final'].map((item, idx) => (
            <motion.div
              key={item}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.2 }}
              className="p-3 rounded-lg bg-slate-800 border border-amber-500/40 flex items-center justify-between text-xs"
            >
              <span className="font-medium text-slate-100">{item}</span>
              <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold">Pending</span>
            </motion.div>
          ))}
        </div>
      )}

      {scene === 'exam-grade' && (
        <div className="relative z-10 my-auto max-w-sm mx-auto w-full bg-slate-800 border border-slate-700 rounded-xl p-4 space-y-3 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-300">Score Awarded</span>
            <span className="font-mono font-bold text-amber-300 tabular-nums">88 / 100</span>
          </div>
          <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
            <motion.div
              initial={{ width: '0%' }}
              animate={{ width: '88%' }}
              transition={{ duration: 0.9 }}
              className="h-full bg-amber-400 rounded-full"
            />
          </div>
          <div className="flex justify-between items-center pt-1">
            <span className="text-slate-400">Verdict</span>
            <span className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold">PASS</span>
          </div>
        </div>
      )}

      {scene === 'admin-batch' && (
        <div className="relative z-10 my-auto max-w-sm mx-auto w-full bg-slate-800 border border-purple-500/40 rounded-xl p-4 space-y-2.5 text-xs">
          <div className="font-semibold text-white">BSCS Spring 2026</div>
          <div className="flex items-center justify-between text-slate-300">
            <span>Semester 7</span>
            <motion.span animate={{ x: [0, 4, 0] }} transition={{ repeat: Infinity, duration: 1.4 }}>
              <ArrowRight className="w-4 h-4 text-purple-400" />
            </motion.span>
            <span className="text-emerald-300 font-semibold">Semester 8</span>
          </div>
        </div>
      )}

      {scene === 'admin-users' && (
        <div className="relative z-10 my-auto max-w-sm mx-auto w-full grid grid-cols-2 gap-2.5 text-xs">
          <motion.div
            initial={{ y: 8, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            className="p-3 rounded-lg bg-slate-800 border border-blue-500/40 space-y-1"
          >
            <div className="font-semibold text-blue-300">Faculty & Admins</div>
            <div className="text-[11px] text-slate-400">Activate · Deactivate · Delete</div>
          </motion.div>
          <motion.div
            initial={{ y: 8, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.2 }}
            className="p-3 rounded-lg bg-slate-800 border border-emerald-500/40 space-y-1"
          >
            <div className="font-semibold text-emerald-300">Student Accounts</div>
            <div className="text-[11px] text-slate-400">Reg No · Batch · Credentials</div>
          </motion.div>
        </div>
      )}

      {scene === 'admin-assign' && (
        <div className="relative z-10 my-auto max-w-sm mx-auto w-full bg-slate-800 border border-slate-700 rounded-xl p-4 space-y-2 text-xs">
          <div className="font-semibold text-white">Dr. Ahmed Khan</div>
          <div className="grid grid-cols-3 gap-1.5 text-center text-[11px]">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.15 }} className="p-1.5 rounded bg-indigo-600/30 border border-indigo-400/40 text-indigo-200">
              Coordinator
            </motion.div>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="p-1.5 rounded bg-blue-600/30 border border-blue-400/40 text-blue-200">
              Supervisor
            </motion.div>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.45 }} className="p-1.5 rounded bg-amber-600/30 border border-amber-400/40 text-amber-200">
              Examiner
            </motion.div>
          </div>
        </div>
      )}

      {scene === 'admin-policy' && (
        <div className="relative z-10 my-auto max-w-sm mx-auto w-full bg-slate-800 border border-slate-700 rounded-xl p-4 space-y-2 text-xs">
          <div className="flex justify-between text-slate-300">
            <span>Max Teams / Supervisor</span>
            <span className="font-mono font-bold text-purple-300 tabular-nums">5</span>
          </div>
          <div className="flex justify-between text-slate-300">
            <span>AI Similarity Cap</span>
            <span className="font-mono font-bold text-purple-300 tabular-nums">60%</span>
          </div>
          <div className="flex justify-between text-slate-300">
            <span>Audit Trail</span>
            <span className="text-emerald-400 font-semibold">Recorded</span>
          </div>
        </div>
      )}

      <div className="relative z-10 flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-800">
        <span>Interactive Portal Walkthrough</span>
        <span className="font-mono tabular-nums">University FYP System</span>
      </div>
    </div>
  );
}

export default function PortalGuide() {
  const { user, activeAssignment } = useAuth();
  const outletCtx = useOutletContext() || {};
  const studentData = outletCtx.studentData;
  const navigate = useNavigate();

  const getDefaultRole = () => {
    if (user?.capabilities?.includes('ADMIN')) return 'admin';
    if (user?.capabilities?.includes('STUDENT')) return 'student';
    const resp = activeAssignment?.responsibility?.toLowerCase();
    if (resp && ROLE_GUIDES.some((r) => r.id === resp)) return resp;
    return 'coordinator';
  };

  const [selectedRole, setSelectedRole] = useState(getDefaultRole);
  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);

  const currentGuide = ROLE_GUIDES.find((r) => r.id === selectedRole) || ROLE_GUIDES[0];
  const steps = currentGuide.steps;
  const activeStep = steps[stepIndex] || steps[0];

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !isPlaying) return undefined;

    const timer = setInterval(() => {
      setStepIndex((prev) => (prev + 1) % steps.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [isPlaying, selectedRole, steps.length]);

  const handleSelectRole = (roleId) => {
    setSelectedRole(roleId);
    setStepIndex(0);
  };

  const canNavigateToStepRoute = () => {
    if (!activeStep.route) return false;
    if (user?.capabilities?.includes('ADMIN')) return selectedRole === 'admin';
    if (user?.capabilities?.includes('STUDENT')) {
      if (selectedRole !== 'student') return false;
      const portalActive = Boolean(studentData?.batch?.portalsCreated && studentData?.team?.status === 'PORTAL_ACTIVE');
      const semester7Passed =
        studentData?.phases?.semester7?.status === 'LOCKED' || studentData?.team?.semesterNumber === 8;
      if (!portalActive) return activeStep.route === '/student/team-registration';
      if (activeStep.route === '/student/semester-8') return semester7Passed;
      return activeStep.route !== '/student/team-registration';
    }
    const resp = activeAssignment?.responsibility?.toLowerCase() || 'coordinator';
    if (resp === 'coordinator' && (selectedRole === 'coordinator' || selectedRole === 'supervisor')) return true;
    return resp === selectedRole;
  };

  const RoleIcon = currentGuide.icon;

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-blue-700" />
          Portal Guide
        </h2>

        {/* Role Selector Segmented Control */}
        <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
          {ROLE_GUIDES.map((role) => {
            const Icon = role.icon;
            const active = role.id === selectedRole;
            return (
              <button
                key={role.id}
                type="button"
                onClick={() => handleSelectRole(role.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-white text-blue-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{role.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Animated Walkthrough Card */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
        {/* Role Header + Playback Controls */}
        <div className="px-6 py-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/70">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center shrink-0">
              <RoleIcon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-gray-900">{currentGuide.label} Portal</h3>
              <p className="text-xs text-gray-500">{currentGuide.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 transition-colors"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>
            <button
              type="button"
              onClick={() => setStepIndex((prev) => (prev - 1 + steps.length) % steps.length)}
              className="p-1.5 rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
              title="Previous step"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-mono font-semibold text-gray-600 px-1.5 tabular-nums">
              {stepIndex + 1} / {steps.length}
            </span>
            <button
              type="button"
              onClick={() => setStepIndex((prev) => (prev + 1) % steps.length)}
              className="p-1.5 rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
              title="Next step"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Stepper Bar */}
        <div className="px-6 pt-4 flex flex-wrap gap-2">
          {steps.map((s, idx) => {
            const isCurrent = idx === stepIndex;
            return (
              <button
                key={s.title}
                type="button"
                onClick={() => setStepIndex(idx)}
                className={`flex-1 min-w-[130px] text-left px-3 py-2 rounded-lg border text-xs transition-colors ${
                  isCurrent
                    ? 'bg-blue-50 border-blue-300 text-blue-900 font-semibold'
                    : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                }`}
              >
                <div className="truncate">{s.title}</div>
                <div className="mt-1.5 h-1 w-full bg-gray-200 rounded-full overflow-hidden">
                  {isCurrent && (
                    <motion.div
                      key={`${selectedRole}-${stepIndex}-${isPlaying}`}
                      initial={{ width: '0%' }}
                      animate={{ width: isPlaying ? '100%' : '100%' }}
                      transition={{ duration: isPlaying ? 4.5 : 0.2, ease: 'linear' }}
                      className="h-full bg-blue-600 rounded-full"
                    />
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Split Animated Visual + Plain Instructions */}
        <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7">
            <AnimatePresence mode="wait">
              <motion.div
                key={`${selectedRole}-${stepIndex}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.25 }}
              >
                <AnimatedStepVisual scene={activeStep.scene} />
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <AnimatePresence mode="wait">
              <motion.div
                key={`desc-${selectedRole}-${stepIndex}`}
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                transition={{ duration: 0.25 }}
                className="space-y-4"
              >
                <div>
                  <h4 className="text-lg font-bold text-gray-900">{activeStep.title}</h4>
                  <p className="text-sm text-gray-600 mt-1.5 leading-relaxed">{activeStep.summary}</p>
                </div>

                <div className="space-y-2 pt-2 border-t border-gray-100">
                  <div className="text-xs font-bold text-gray-700">What to do:</div>
                  <ul className="space-y-2">
                    {activeStep.actions.map((act) => (
                      <li key={act} className="flex items-start gap-2 text-xs text-gray-700">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{act}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {canNavigateToStepRoute() && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => navigate(activeStep.route)}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors shadow-2xs"
                    >
                      <span>{activeStep.routeLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>

      <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-xs space-y-4">
        <h3 className="text-sm font-bold text-gray-900">
          {currentGuide.label} Overview
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {currentGuide.capabilities.map((cap) => {
            const CapIcon = cap.icon;
            return (
              <div key={cap.title} className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                <CapIcon className="w-4 h-4 text-blue-700" />
                <div className="text-xs font-bold text-gray-900">{cap.title}</div>
                <p className="text-xs text-gray-600 leading-relaxed">{cap.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
