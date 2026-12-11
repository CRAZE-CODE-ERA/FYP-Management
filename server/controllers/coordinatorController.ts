import { Response } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../config/db.js';
import { AuthRequest } from '../middleware/auth.js';
import { logAuditEvent } from '../services/auditService.js';
import { applyEmbeddedSignaturesToDocument } from '../services/documentStampService.js';
import {
  sendPortalCredentialsEmail,
  sendTeamPortalCreatedEmail,
  sendDocumentCoordinatorApprovedEmail,
  sendProposalReviewedEmail,
  sendPresentationScheduledEmail,
} from '../services/emailService.js';
import { buildBatchSummaries } from './adminController.js';

export async function getCoordinatorBatches(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = (req.user?._id || req.user?.id)!;
    const isSuperAdmin = req.user?.capabilities.includes('ADMIN');

    let batchIds: string[] = [];

    if (isSuperAdmin) {
      const allBatches = await db.Batches.find();
      res.json({ success: true, batches: allBatches });
      return;
    }

    const assignments = await db.AcademicAssignments.find({
      userId,
      responsibility: 'COORDINATOR',
      status: 'ACTIVE',
    });

    batchIds = [...new Set(assignments.map((a: any) => a.batchId))];
    const batches = await db.Batches.find((b: any) => batchIds.includes(b._id || b.id));

    res.json({ success: true, batches, assignments });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function getBatchStudents(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { batchId } = req.params;
    const students = await db.Students.find({ batchId });
    const enrichedStudents = [];
    for (const s of students) {
      const u = s.userId ? await db.Users.findById(s.userId) : null;
      enrichedStudents.push({
        ...s,
        portalPassword: (u as any)?.visiblePassword || (s as any).portalPassword || 'Student@123',
      });
    }
    res.json({ success: true, students: enrichedStudents });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function registerBatchStudent(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { batchId } = req.params;
    const { registrationNo, name, email, password } = req.body;

    if (!registrationNo || !name || !email) {
      res.status(400).json({ success: false, message: 'Registration number, name, and email are required.' });
      return;
    }

    const regNoUpper = registrationNo.toUpperCase().trim();
    const existingStudent = await db.Students.findOne({ registrationNo: regNoUpper });

    if (existingStudent) {
      res.status(400).json({
        success: false,
        message: `Student with registration number ${regNoUpper} is already registered.`,
      });
      return;
    }

    const initialPassword = password && String(password).trim() ? String(password).trim() : 'Student@123';

    // Check if user account exists or create one
    let user = await db.Users.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      const defaultPasswordHash = await bcrypt.hash(initialPassword, 10);
      user = await db.Users.create({
        name,
        email: email.toLowerCase().trim(),
        passwordHash: defaultPasswordHash,
        visiblePassword: initialPassword,
        accountStatus: 'ACTIVE',
        capabilities: ['STUDENT'],
      });
    }

    const userId = user ? ((user._id || user.id) || '') : '';
    const newStudent = await db.Students.create({
      userId,
      batchId,
      registrationNo: regNoUpper,
      name,
      email: email.toLowerCase().trim(),
      portalPassword: (user as any)?.visiblePassword || initialPassword,
      status: 'ACTIVE',
    });

    await logAuditEvent({
      actorId: (req.user?._id || req.user?.id)!,
      actorName: req.user?.name || 'Coordinator',
      actorRole: 'COORDINATOR',
      action: 'REGISTER_STUDENT',
      entityType: 'STUDENT',
      entityId: (newStudent._id || newStudent.id)!,
      batchId,
      metadata: { registrationNo: regNoUpper, name },
    });

    const batch = await db.Batches.findById(batchId);
    sendPortalCredentialsEmail({
      to: email.toLowerCase().trim(),
      name,
      role: 'Student',
      registrationNo: regNoUpper,
      password: initialPassword,
      batchName: batch?.name,
      assignedBy: req.user?.name || 'Batch Coordinator',
      sentBy: (req.user?._id || req.user?.id),
      sentByRole: 'COORDINATOR',
    }).catch((err) => console.error('[coordinatorController] Register student email failed:', err.message));

    res.json({
      success: true,
      message: `Student ${name} (${regNoUpper}) registered successfully. Initial password: ${initialPassword}`,
      student: newStudent,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function importBatchStudents(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { batchId } = req.params;
    const { students } = req.body;

    if (!Array.isArray(students) || students.length === 0) {
      res.status(400).json({ success: false, message: 'No student records provided for batch import.' });
      return;
    }

    const batch = await db.Batches.findById(batchId);
    if (!batch) {
      res.status(404).json({ success: false, message: 'Specified batch not found.' });
      return;
    }

    let importedCount = 0;
    let skippedCount = 0;
    let updatedCount = 0;

    for (const item of students) {
      const regNo = (item.registrationNo || item.regNo || item.rollNo || '').toString().trim().toUpperCase();
      const name = (item.name || item.studentName || item.fullName || '').toString().trim();
      const email = (item.email || item.institutionalEmail || '').toString().trim().toLowerCase();
      const password = (item.password || item.portalPassword || '').toString().trim() || 'Student@123';

      if (!regNo || !name || !email) {
        skippedCount++;
        continue;
      }

      const existingStudent = await db.Students.findOne({ registrationNo: regNo });
      if (existingStudent) {
        if (existingStudent.batchId === batchId) {
          skippedCount++;
          continue;
        } else {
          await db.Students.findByIdAndUpdate((existingStudent._id || existingStudent.id)!, {
            batchId,
            name,
            email,
          });
          updatedCount++;
          continue;
        }
      }

      let user = await db.Users.findOne({ email });
      if (!user) {
        const passwordHash = await bcrypt.hash(password, 10);
        user = await db.Users.create({
          name,
          email,
          passwordHash,
          visiblePassword: password,
          accountStatus: 'ACTIVE',
          capabilities: ['STUDENT'],
        });
      } else {
        if (!user.capabilities.includes('STUDENT')) {
          await db.Users.findByIdAndUpdate((user._id || user.id)!, {
            capabilities: [...user.capabilities, 'STUDENT'],
          });
        }
      }

      const userId = user ? (user._id || user.id || '') : '';
      await db.Students.create({
        userId,
        batchId,
        registrationNo: regNo,
        name,
        email,
        portalPassword: (user as any)?.visiblePassword || password,
        status: 'ACTIVE',
      });

      sendPortalCredentialsEmail({
        to: email,
        name,
        role: 'Student',
        registrationNo: regNo,
        password,
        batchName: batch.name,
        assignedBy: req.user?.name || 'Batch Coordinator',
        sentBy: (req.user?._id || req.user?.id),
        sentByRole: 'COORDINATOR',
      }).catch((err) => console.error('[coordinatorController] Batch import email failed:', err.message));

      importedCount++;
    }

    await logAuditEvent({
      actorId: (req.user?._id || req.user?.id)!,
      actorName: req.user?.name || 'Coordinator',
      actorRole: 'COORDINATOR',
      action: 'BATCH_IMPORT_STUDENTS',
      entityType: 'STUDENT',
      entityId: batchId,
      batchId,
      metadata: { importedCount, skippedCount, updatedCount, totalProcessed: students.length },
    });

    res.json({
      success: true,
      message: `Batch import completed: ${importedCount} student(s) imported${skippedCount > 0 ? `, ${skippedCount} skipped (already registered or incomplete)` : ''}${updatedCount > 0 ? `, ${updatedCount} updated` : ''}.`,
      importedCount,
      skippedCount,
      updatedCount,
      total: students.length,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function setTeamRegistrationDeadline(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { batchId } = req.params;
    const { registrationDeadline, registrationOpen } = req.body;

    if (!registrationDeadline) {
      res.status(400).json({ success: false, message: 'Deadline timestamp is required.' });
      return;
    }

    const updated = await db.Batches.findByIdAndUpdate(
      batchId,
      {
        registrationDeadline,
        registrationOpen: registrationOpen !== undefined ? !!registrationOpen : true,
      },
      { new: true }
    );

    if (!updated) {
      res.status(404).json({ success: false, message: 'Batch not found.' });
      return;
    }

    await logAuditEvent({
      actorId: (req.user?._id || req.user?.id)!,
      actorName: req.user?.name || 'Coordinator',
      actorRole: 'COORDINATOR',
      action: 'SET_TEAM_REGISTRATION_DEADLINE',
      entityType: 'BATCH',
      entityId: batchId,
      batchId,
      metadata: { registrationDeadline, registrationOpen },
    });

    res.json({
      success: true,
      message: 'Team registration deadline configured successfully.',
      batch: updated,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function getTeamRegistrationRequests(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { batchId } = req.params;
    const requests = await db.TeamRegistrationRequests.find({ batchId });
    res.json({ success: true, requests });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function createPortals(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { batchId } = req.params;
    const batch = await db.Batches.findById(batchId);

    if (!batch) {
      res.status(404).json({ success: false, message: 'Batch not found.' });
      return;
    }

    // Find all pending team registration requests
    const requests = await db.TeamRegistrationRequests.find({ batchId, status: 'PENDING' });

    for (const reqDoc of requests) {
      // Find the team
      const team = await db.Teams.findById(reqDoc.teamId);
      if (team) {
        await db.Teams.findByIdAndUpdate(reqDoc.teamId, { status: 'PORTAL_ACTIVE' });

        // Initialize Semester 7 Phase
        await db.Phases.create({
          teamId: reqDoc.teamId,
          semesterNumber: 7,
          phaseNumber: 1,
          status: 'OPEN',
          startDate: new Date().toISOString(),
        });

        // Collect students and dispatch individual credentials emails
        const studentEmails: string[] = [];
        const studentNames: string[] = [];
        const studentsList: any[] = [];

        if (team.studentIds && team.studentIds.length > 0) {
          for (const sId of team.studentIds) {
            const s = await db.Students.findById(sId);
            if (s && s.email) {
              studentEmails.push(s.email);
              studentNames.push(s.name);
              studentsList.push(s);
            }
          }
        }
        if (studentsList.length === 0) {
          const s1 = await db.Students.findOne({ registrationNo: reqDoc.student1RegNo });
          const s2 = await db.Students.findOne({ registrationNo: reqDoc.student2RegNo });
          if (s1?.email) {
            studentEmails.push(s1.email);
            studentNames.push(s1.name);
            studentsList.push(s1);
          }
          if (s2?.email) {
            studentEmails.push(s2.email);
            studentNames.push(s2.name);
            studentsList.push(s2);
          }
        }

        // Send individual portal credentials notification to EVERY student
        for (const student of studentsList) {
          sendPortalCredentialsEmail({
            to: student.email,
            name: student.name,
            role: 'Student',
            registrationNo: student.registrationNo,
            password: student.portalPassword || 'Student@123',
            batchName: batch.name,
            teamCode: team.teamCode,
            assignedBy: req.user?.name || 'Batch Coordinator',
            sentBy: (req.user?._id || req.user?.id),
            sentByRole: 'COORDINATOR',
          }).catch((err) =>
            console.error(`[coordinatorController] Student credentials email error (${student.email}):`, err.message)
          );
        }

        let supervisorEmail: string | undefined;
        let supervisorName: string | undefined;
        if (team.supervisorId) {
          const sup = await db.Users.findById(team.supervisorId);
          if (sup) {
            supervisorEmail = sup.email;
            supervisorName = sup.name;
          }
        }

        sendTeamPortalCreatedEmail({
          teamCode: team.teamCode,
          batchName: batch.name,
          studentEmails,
          studentNames,
          supervisorEmail,
          supervisorName,
          sentBy: (req.user?._id || req.user?.id),
          sentByRole: 'COORDINATOR',
        }).catch((err) => console.error('[coordinatorController] Team portal email error:', err.message));
      }

      await db.TeamRegistrationRequests.findByIdAndUpdate((reqDoc._id || reqDoc.id)!, {
        status: 'PORTAL_CREATED',
      });
    }

    await db.Batches.findByIdAndUpdate(batchId, {
      portalsCreated: true,
      registrationOpen: false, // Close team registration once portals are activated
    });

    await logAuditEvent({
      actorId: (req.user?._id || req.user?.id)!,
      actorName: req.user?.name || 'Coordinator',
      actorRole: 'COORDINATOR',
      action: 'CREATE_PORTALS',
      entityType: 'BATCH',
      entityId: batchId,
      batchId,
      metadata: { activatedRequestsCount: requests.length },
    });

    res.json({
      success: true,
      message: `Successfully created and activated portals for ${requests.length} team(s). Student dashboards are now unlocked.`,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function getBatchTeams(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { batchId } = req.params;
    const teams = await db.Teams.find({ batchId });
    res.json({ success: true, teams });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function getBatchProposals(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { batchId } = req.params;
    const proposals = await db.Proposals.find({ batchId });
    const teams = await db.Teams.find({ batchId });
    const teamMap = new Map<string, any>();
    teams.forEach((t: any) => {
      teamMap.set(String(t._id || t.id), t);
    });

    const enrichedProposals = proposals.map((p: any) => {
      const team = teamMap.get(String(p.teamId));
      return {
        ...p,
        teamCode: team?.teamCode || p.teamCode || 'TEAM',
        studentNames: team?.studentNames || [],
        studentRegNos: team?.studentRegNos || [],
      };
    });

    res.json({ success: true, proposals: enrichedProposals });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function reviewProposalByCoordinator(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { proposalId } = req.params;
    const { decision, feedback } = req.body; // 'APPROVE' | 'REQUEST_CHANGES' | 'REJECT'

    const proposal = await db.Proposals.findById(proposalId);
    if (!proposal) {
      res.status(404).json({ success: false, message: 'Proposal not found.' });
      return;
    }

    const actorId = (req.user?._id || req.user?.id)!;
    const actorName = req.user?.name || 'Coordinator';

    let newStatus = proposal.status;
    if (decision === 'APPROVE') {
      newStatus = 'APPROVED';

      // Ensure team has supervisorId, supervisorName, and projectTitle set
      const targetSupervisorId = proposal.supervisorId || actorId;
      let targetSupervisorName = actorName;
      if (proposal.supervisorId) {
        const supUser = await db.Users.findById(proposal.supervisorId);
        if (supUser) targetSupervisorName = supUser.name;
      }

      await db.Teams.findByIdAndUpdate(proposal.teamId, {
        supervisorId: targetSupervisorId,
        supervisorName: targetSupervisorName,
        projectTitle: proposal.title,
      });

      if (proposal.selectedTopicId) {
        await db.SupervisorTopics.findByIdAndUpdate(proposal.selectedTopicId, {
          status: 'OCCUPIED',
          occupiedByTeamId: proposal.teamId,
        });
      }

      // Activate ChatRoom if not already created
      const existingRoom = await db.ChatRooms.findOne({ teamId: proposal.teamId });
      const team = await db.Teams.findById(proposal.teamId);
      const studentUsers: string[] = [];
      if (team && team.studentIds) {
        for (const sId of team.studentIds) {
          const s = await db.Students.findById(sId);
          if (s) studentUsers.push(s.userId);
        }
      }

      if (!existingRoom) {
        await db.ChatRooms.create({
          teamId: proposal.teamId,
          teamCode: team?.teamCode || 'TEAM',
          supervisorId: targetSupervisorId,
          participants: [targetSupervisorId, ...studentUsers].filter(Boolean),
          isActive: true,
        });
      }
    } else if (decision === 'REQUEST_CHANGES') {
      newStatus = 'CHANGES_REQUIRED';
    } else if (decision === 'REJECT') {
      newStatus = 'REJECTED';
    }

    await db.Proposals.findByIdAndUpdate(proposalId, {
      status: newStatus,
      coordinatorFeedback: feedback || '',
      approvedByCoordinatorId: decision === 'APPROVE' ? actorId : undefined,
      approvedByCoordinatorAt: decision === 'APPROVE' ? new Date().toISOString() : undefined,
    });

    await logAuditEvent({
      actorId,
      actorName,
      actorRole: 'COORDINATOR',
      action: `COORDINATOR_PROPOSAL_${decision}`,
      entityType: 'PROPOSAL',
      entityId: proposalId,
      batchId: proposal.batchId,
      semesterNumber: proposal.semesterNumber,
      metadata: { decision, feedback },
    });

    // Notify students and supervisor via email
    const team = await db.Teams.findById(proposal.teamId);
    const studentEmails: string[] = [];
    const studentNames: string[] = [];
    if (team && team.studentIds) {
      for (const sId of team.studentIds) {
        const s = await db.Students.findById(sId);
        if (s && s.email) {
          studentEmails.push(s.email);
          studentNames.push(s.name);
        }
      }
    }
    let supervisorEmail: string | undefined;
    let supervisorName: string | undefined;
    if (proposal.supervisorId) {
      const sup = await db.Users.findById(proposal.supervisorId);
      if (sup) {
        supervisorEmail = sup.email;
        supervisorName = sup.name;
      }
    }

    sendProposalReviewedEmail({
      reviewerName: actorName,
      reviewerRole: 'Batch Coordinator',
      studentEmails,
      studentNames,
      supervisorEmail,
      supervisorName,
      teamCode: team?.teamCode || 'TEAM',
      projectTitle: proposal.title,
      decision,
      feedback,
      sentBy: actorId,
      sentByRole: 'COORDINATOR',
    }).catch((err) => console.error('[coordinatorController] Proposal review email failed:', err.message));

    res.json({
      success: true,
      message: `Proposal review status updated to: ${newStatus}.${decision === 'APPROVE' ? ' Team-Supervisor Chat is now active.' : ''}`,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function getBatchDocuments(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { batchId } = req.params;
    const teams = await db.Teams.find({ batchId });
    const teamMap = new Map<string, any>();
    const teamIds: string[] = [];
    teams.forEach((t: any) => {
      const id = (t._id || t.id)!;
      teamMap.set(id, t);
      teamIds.push(id);
    });

    const allDocs = await db.Documents.find();
    const batchDocs = allDocs.filter((d: any) => teamIds.includes(d.teamId));

    const enrichedDocs = batchDocs.map((doc: any) => {
      const team = teamMap.get(doc.teamId);
      return {
        ...doc,
        teamCode: team?.teamCode || 'TEAM',
        projectTitle: team?.projectTitle || doc.title,
        studentNames: team?.studentNames || [],
        studentRegNos: team?.studentRegNos || [],
        supervisorName: team?.supervisorName || '',
      };
    });

    // Sort: documents awaiting coordinator stamping (SUPERVISOR_SIGNED) first, then newest
    enrichedDocs.sort((a: any, b: any) => {
      if (a.status === 'SUPERVISOR_SIGNED' && b.status !== 'SUPERVISOR_SIGNED') return -1;
      if (b.status === 'SUPERVISOR_SIGNED' && a.status !== 'SUPERVISOR_SIGNED') return 1;
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });

    res.json({ success: true, documents: enrichedDocs });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function signDocumentByCoordinator(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { documentId } = req.params;
    const { comments } = req.body;

    const document = await db.Documents.findById(documentId);
    if (!document) {
      res.status(404).json({ success: false, message: 'Document not found.' });
      return;
    }

    const coordinator = req.user;
    const actorId = (coordinator?._id || coordinator?.id)!;
    const approvedAt = new Date().toISOString();

    let sigUrl = coordinator?.signatureUrl || (coordinator as any)?.signatureDataUrl;
    let stampUrl = coordinator?.stampUrl || (coordinator as any)?.stampDataUrl;
    if (!sigUrl) {
      sigUrl = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(coordinator?.name || 'Coordinator')}`;
    }

    const coordinatorApproval = {
      approvedBy: actorId,
      approvedByName: coordinator?.name || 'Batch Coordinator',
      approvedAt,
      signatureUrl: sigUrl,
      signatureDataUrl: (coordinator as any)?.signatureDataUrl || '',
      stampUrl: stampUrl || '',
      stampDataUrl: (coordinator as any)?.stampDataUrl || '',
      comments: comments || 'Officially verified and stamped by Batch Coordinator.',
    };

    const stampedResult = await applyEmbeddedSignaturesToDocument({
      ...document,
      supervisorApproval: document.supervisorApproval,
      coordinatorApproval,
    });

    await db.Documents.findByIdAndUpdate(documentId, {
      status: 'APPROVED',
      isLocked: true, // Approved documents are permanently locked as official records!
      coordinatorApproval,
      ...(stampedResult.fileDataUrl ? { fileDataUrl: stampedResult.fileDataUrl } : {}),
      updatedAt: approvedAt,
    });

    await logAuditEvent({
      actorId,
      actorName: coordinator?.name || 'Coordinator',
      actorRole: 'COORDINATOR',
      action: 'SIGN_AND_STAMP_DOCUMENT',
      entityType: 'DOCUMENT',
      entityId: documentId,
      semesterNumber: document.semesterNumber,
      metadata: {
        documentType: document.type,
        signedBy: coordinator?.name || 'Coordinator',
        approvedAt,
      },
    });

    // Notify student team and supervisor via official email
    const team = await db.Teams.findById(document.teamId);
    const studentEmails: string[] = [];
    const studentNames: string[] = [];
    if (team && team.studentIds) {
      for (const sId of team.studentIds) {
        const s = await db.Students.findById(sId);
        if (s && s.email) {
          studentEmails.push(s.email);
          studentNames.push(s.name);
        }
      }
    }
    let supervisorEmail: string | undefined;
    let supervisorName: string | undefined;
    if (team && team.supervisorId) {
      const sup = await db.Users.findById(team.supervisorId);
      if (sup) {
        supervisorEmail = sup.email;
        supervisorName = sup.name;
      }
    }

    sendDocumentCoordinatorApprovedEmail({
      coordinatorName: coordinator?.name || 'Batch Coordinator',
      studentEmails,
      studentNames,
      supervisorEmail,
      supervisorName,
      teamCode: team?.teamCode || 'TEAM',
      documentTitle: document.title,
      documentType: document.type,
      comments,
      sentBy: actorId,
    }).catch((err) => console.error('[coordinatorController] Coordinator document approval email failed:', err.message));

    res.json({
      success: true,
      message: 'Official signature and departmental seal attached directly inside the document. The document is now permanently locked and recorded in the student profile.',
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function getPresentations(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { batchId } = req.params;
    const [presentations, teams, settings, examinerAssignments] = await Promise.all([
      db.Presentations.find({ batchId }),
      db.Teams.find({ batchId }),
      db.SystemSettings.findOne(),
      db.AcademicAssignments.find({ batchId, responsibility: 'EXAMINER', status: 'ACTIVE' }),
    ]);

    const teamMap = new Map<string, any>();
    teams.forEach((t: any) => {
      teamMap.set(String(t._id || t.id), t);
    });

    const getExaminersForSem = (semNum: number) => {
      const list = examinerAssignments
        .filter((a: any) => Number(a.semesterNumber) === semNum)
        .sort((a: any, b: any) => (Number(a.examinerSlot) || 9) - (Number(b.examinerSlot) || 9));
      const slot1 = list.find((e: any) => Number(e.examinerSlot) === 1) || list[0] || null;
      const slot2 = list.find((e: any) => Number(e.examinerSlot) === 2) || (list.length > 1 ? list[1] : null);
      return { slot1, slot2 };
    };

    const sem7Ex = getExaminersForSem(7);
    const sem8Ex = getExaminersForSem(8);

    const enriched = presentations.map((p: any) => {
      const team = teamMap.get(String(p.teamId));
      const semEx = Number(p.semesterNumber) === 8 ? sem8Ex : sem7Ex;
      const supScore = p.supervisorScore || null;
      const ex1Score = p.examiner1Score || null;
      const ex2Score = p.examiner2Score || null;
      const hasSplit = Boolean(supScore || ex1Score || ex2Score);
      const isLegacy = !hasSplit && typeof p.marks === 'number' && p.result && p.result !== 'PENDING';
      const allThreeGraded = Boolean(supScore && ex1Score && ex2Score) || isLegacy;
      const gradingCount = (supScore ? 1 : 0) + (ex1Score ? 1 : 0) + (ex2Score ? 1 : 0);

      return {
        ...p,
        defenseNumber: Number(p.defenseNumber) || 1,
        supervisorId: team?.supervisorId || p.supervisorId || p.examinerId || '',
        supervisorName: team?.supervisorName || p.supervisorName || p.examinerName || '',
        examiner1Id: p.examiner1Id || semEx.slot1?.userId || '',
        examiner1Name: p.examiner1Name || ex1Score?.evaluatorName || semEx.slot1?.userName || '',
        examiner2Id: p.examiner2Id || semEx.slot2?.userId || '',
        examiner2Name: p.examiner2Name || ex2Score?.evaluatorName || semEx.slot2?.userName || '',
        supervisorScore: supScore,
        examiner1Score: ex1Score,
        examiner2Score: ex2Score,
        gradingCount,
        allThreeGraded,
        marks: allThreeGraded ? p.marks : undefined,
        result: allThreeGraded ? p.result : 'PENDING',
        studentNames: team?.studentNames || [],
        studentRegNos: team?.studentRegNos || [],
      };
    });

    const maxDefensesSem7 = Number((settings as any)?.maxDefensesSem7) || 1;
    const maxDefensesSem8 = Number((settings as any)?.maxDefensesSem8) || 1;

    res.json({
      success: true,
      presentations: enriched,
      settings: { maxDefensesSem7, maxDefensesSem8 },
      assignedExaminers: {
        semester7: [sem7Ex.slot1, sem7Ex.slot2].filter(Boolean).map((e: any, idx: number) => ({
          userId: e.userId,
          userName: e.userName,
          slot: Number(e.examinerSlot) || idx + 1,
        })),
        semester8: [sem8Ex.slot1, sem8Ex.slot2].filter(Boolean).map((e: any, idx: number) => ({
          userId: e.userId,
          userName: e.userName,
          slot: Number(e.examinerSlot) || idx + 1,
        })),
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function schedulePresentation(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { batchId } = req.params;
    const { teamId, semesterNumber, title, scheduledDate, panelExaminers } = req.body;

    if (!teamId || !scheduledDate) {
      res.status(400).json({ success: false, message: 'Project team and defense date are required.' });
      return;
    }

    const team = await db.Teams.findById(teamId);
    if (!team) {
      res.status(404).json({ success: false, message: 'Team not found.' });
      return;
    }

    const semNum = Number(semesterNumber) || 7;
    if (![7, 8].includes(semNum)) {
      res.status(400).json({ success: false, message: 'Valid semesterNumber (7 or 8) is required.' });
      return;
    }

    // Enforce Admin defense count limit per semester
    const [settings, existingTeamSemPres, examinerAssignments] = await Promise.all([
      db.SystemSettings.findOne(),
      db.Presentations.find({ teamId, semesterNumber: semNum }),
      db.AcademicAssignments.find({
        batchId,
        semesterNumber: semNum,
        responsibility: 'EXAMINER',
        status: 'ACTIVE',
      }),
    ]);

    const maxDefenses =
      semNum === 8
        ? Number((settings as any)?.maxDefensesSem8) || 1
        : Number((settings as any)?.maxDefensesSem7) || 1;

    if (existingTeamSemPres.length >= maxDefenses) {
      res.status(400).json({
        success: false,
        message: `Defense limit reached for ${team.teamCode} in Semester ${semNum} (Max ${maxDefenses} defense${maxDefenses > 1 ? 's' : ''} allowed by Admin settings).`,
      });
      return;
    }

    const defenseNumber = existingTeamSemPres.length + 1;

    // Resolve team Supervisor (20 marks)
    let supervisorId = team.supervisorId;
    let supervisorName = team.supervisorName || '';

    if (!supervisorId) {
      const proposal = await db.Proposals.findOne({ teamId });
      if (proposal && proposal.supervisorId) {
        supervisorId = proposal.supervisorId;
      }
    }

    if (!supervisorId) {
      res.status(400).json({
        success: false,
        message: 'This team does not have an assigned Supervisor yet. Please approve a supervisor before scheduling a defense date.',
      });
      return;
    }

    const supervisorUser = await db.Users.findById(supervisorId);
    if (supervisorUser) {
      supervisorName = supervisorUser.name;
    }

    // Resolve Semester Examiners (Slot 1 & Slot 2, 40 marks each)
    const sortedExaminers = [...examinerAssignments].sort(
      (a: any, b: any) => (Number(a.examinerSlot) || 9) - (Number(b.examinerSlot) || 9)
    );
    const ex1 = sortedExaminers.find((e: any) => Number(e.examinerSlot) === 1) || sortedExaminers[0] || null;
    const ex2 =
      sortedExaminers.find((e: any) => Number(e.examinerSlot) === 2) ||
      (sortedExaminers.length > 1 ? sortedExaminers[1] : null);

    const trimmedPanel = typeof panelExaminers === 'string' ? panelExaminers.trim() : '';
    const defaultTitle = `Semester ${semNum} Defense #${defenseNumber}`;

    const presentation = await db.Presentations.create({
      teamId,
      teamCode: team.teamCode,
      batchId,
      semesterNumber: semNum,
      defenseNumber,
      title: title || defaultTitle,
      supervisorId,
      supervisorName: supervisorName || 'Group Supervisor',
      examiner1Id: ex1?.userId || '',
      examiner1Name: ex1?.userName || '',
      examiner2Id: ex2?.userId || '',
      examiner2Name: ex2?.userName || '',
      examinerId: supervisorId,
      examinerName: supervisorName || 'Group Supervisor',
      panelExaminers: trimmedPanel,
      scheduledDate,
      maxMarks: 100,
      result: 'PENDING',
    });

    await logAuditEvent({
      actorId: (req.user?._id || req.user?.id)!,
      actorName: req.user?.name || 'Coordinator',
      actorRole: 'COORDINATOR',
      action: 'SCHEDULE_PRESENTATION',
      entityType: 'PRESENTATION',
      entityId: (presentation._id || presentation.id)!,
      batchId,
      semesterNumber: semNum,
      metadata: {
        teamCode: team.teamCode,
        defenseNumber,
        maxDefenses,
        supervisorId,
        supervisorName,
        examiner1Id: ex1?.userId || null,
        examiner1Name: ex1?.userName || null,
        examiner2Id: ex2?.userId || null,
        examiner2Name: ex2?.userName || null,
        panelExaminers: trimmedPanel,
        examinerPortalUnlocked: true,
      },
    });

    // Notify students, supervisor, and assigned semester examiners
    const attendeeEmails: string[] = [];
    const attendeeNames: string[] = [];
    if (team.studentIds) {
      for (const sId of team.studentIds) {
        const s = await db.Students.findById(sId);
        if (s && s.email) {
          attendeeEmails.push(s.email);
          attendeeNames.push(s.name);
        }
      }
    }
    if (supervisorUser?.email && !attendeeEmails.includes(supervisorUser.email)) {
      attendeeEmails.push(supervisorUser.email);
      attendeeNames.push(supervisorUser.name);
    }
    if (ex1?.userEmail && !attendeeEmails.includes(ex1.userEmail)) {
      attendeeEmails.push(ex1.userEmail);
      attendeeNames.push(ex1.userName || 'Examiner 1');
    }
    if (ex2?.userEmail && !attendeeEmails.includes(ex2.userEmail)) {
      attendeeEmails.push(ex2.userEmail);
      attendeeNames.push(ex2.userName || 'Examiner 2');
    }

    sendPresentationScheduledEmail({
      coordinatorName: req.user?.name || 'Batch Coordinator',
      teamCode: team.teamCode,
      title: title || defaultTitle,
      scheduledDate,
      examinerName: supervisorName,
      examiner1Name: ex1?.userName,
      examiner2Name: ex2?.userName,
      defenseNumber,
      panelExaminers: trimmedPanel,
      attendeeEmails,
      attendeeNames,
      sentBy: (req.user?._id || req.user?.id),
    }).catch((err) => console.error('[coordinatorController] Defense presentation email failed:', err.message));

    res.json({
      success: true,
      message: `Defense #${defenseNumber} (of ${maxDefenses}) scheduled for ${team.teamCode}. Evaluators can now record marks (Sup /20, Ex1 /40, Ex2 /40).`,
      presentation,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function getBatchTopics(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { batchId } = req.params;
    const topics = await db.SupervisorTopics.find({ batchId });
    res.json({ success: true, topics });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function getBatchScores(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { batchId } = req.params;
    const batches = await buildBatchSummaries([batchId]);
    res.json({ success: true, batches });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function getFacultyList(req: AuthRequest, res: Response): Promise<void> {
  try {
    const users = await db.Users.find();
    const faculty = users
      .filter((u: any) => u.capabilities?.includes('FACULTY') && u.accountStatus === 'ACTIVE')
      .map((u: any) => ({
        id: u._id || u.id,
        name: u.name,
        email: u.email,
        capabilities: u.capabilities,
      }));
    res.json({ success: true, faculty });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

