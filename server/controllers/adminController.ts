import { Response } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../config/db.js';
import { AuthRequest } from '../middleware/auth.js';
import { logAuditEvent } from '../services/auditService.js';
import { seedInitialData, purgeAllDummyData } from '../seed/seedData.js';
import {
  sendPortalCredentialsEmail,
  sendAcademicAssignmentEmail,
} from '../services/emailService.js';
import { buildBatchMarksReportPdfBuffer } from '../services/reportService.js';

export async function getAdminStats(req: AuthRequest, res: Response): Promise<void> {
  try {
    const totalUsers = await db.Users.countDocuments();
    const totalBatches = await db.Batches.countDocuments();
    const totalTeams = await db.Teams.countDocuments();
    const totalProposals = await db.Proposals.countDocuments();
    const activeAssignments = await db.AcademicAssignments.find({ status: 'ACTIVE' });
    const auditCount = await db.AuditLogs.countDocuments();

    res.json({
      success: true,
      stats: {
        totalUsers,
        totalBatches,
        totalTeams,
        totalProposals,
        activeAssignmentsCount: activeAssignments.length,
        auditCount,
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function getUsers(req: AuthRequest, res: Response): Promise<void> {
  try {
    const users = await db.Users.find();
    const students = await db.Students.find();
    const batches = await db.Batches.find();

    const batchById = new Map<string, any>();
    for (const b of batches) {
      batchById.set(String(b._id || b.id), b);
    }

    const studentByUserId = new Map<string, any>();
    const studentByEmail = new Map<string, any>();
    for (const s of students) {
      if (s.userId) studentByUserId.set(String(s.userId), s);
      if (s.email) studentByEmail.set(String(s.email).toLowerCase().trim(), s);
    }

    const sanitized = users.map((u: any) => {
      const uId = String(u._id || u.id || '');
      const uEmail = String(u.email || '').toLowerCase().trim();
      const matchedStudent = studentByUserId.get(uId) || studentByEmail.get(uEmail);
      const matchedBatch = matchedStudent?.batchId ? batchById.get(String(matchedStudent.batchId)) : null;

      return {
        id: u._id || u.id,
        name: u.name,
        email: u.email,
        registrationNo: matchedStudent?.registrationNo || '',
        batchId: matchedStudent?.batchId || '',
        batchName: matchedBatch?.name || '',
        capabilities: u.capabilities,
        accountStatus: u.accountStatus,
        visiblePassword:
          u.visiblePassword ||
          (u.capabilities?.includes('STUDENT')
            ? 'Student@123'
            : u.capabilities?.includes('ADMIN')
            ? 'Admin@123'
            : 'Faculty@123'),
        signatureUrl: u.signatureUrl,
        stampUrl: u.stampUrl,
        createdAt: u.createdAt,
      };
    });
    res.json({ success: true, users: sanitized });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function createUser(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { name, email, password, capabilities, registrationNo, batchId } = req.body;

    if (!name || !email || !password || !capabilities || capabilities.length === 0) {
      res.status(400).json({ success: false, message: 'All required fields must be provided.' });
      return;
    }

    const existing = await db.Users.findOne({ email: email.toLowerCase().trim() });
    if (existing) {
      res.status(400).json({ success: false, message: 'An account with this email already exists.' });
      return;
    }

    const trimmedPassword = String(password).trim();
    const passwordHash = await bcrypt.hash(trimmedPassword, 10);
    const newUser = await db.Users.create({
      name,
      email: email.toLowerCase().trim(),
      passwordHash,
      visiblePassword: trimmedPassword,
      accountStatus: 'ACTIVE',
      capabilities,
    });

    const actorId = (req.user?._id || req.user?.id)!;
    const newUserId = (newUser._id || newUser.id)!;

    // If student capability, create student record
    if (capabilities.includes('STUDENT') && registrationNo && batchId) {
      await db.Students.create({
        userId: newUserId,
        batchId,
        registrationNo: registrationNo.toUpperCase().trim(),
        name,
        email: email.toLowerCase().trim(),
        portalPassword: trimmedPassword,
        status: 'ACTIVE',
      });
    }

    await logAuditEvent({
      actorId,
      actorName: req.user?.name || 'Super Admin',
      actorRole: 'ADMIN',
      action: 'CREATE_USER',
      entityType: 'USER',
      entityId: newUserId,
      metadata: { email, capabilities },
    });

    // Send credentials notification email immediately
    let batchName: string | undefined;
    if (batchId) {
      const b = await db.Batches.findById(batchId);
      if (b) batchName = b.name;
    }

    sendPortalCredentialsEmail({
      to: email.toLowerCase().trim(),
      name,
      role: capabilities.join(', '),
      registrationNo: registrationNo ? registrationNo.toUpperCase().trim() : undefined,
      password: trimmedPassword,
      batchName,
      assignedBy: req.user?.name || 'Super Admin',
      sentBy: (req.user?._id || req.user?.id),
      sentByRole: 'ADMIN',
    }).catch((err) => console.error('[adminController] Email credentials dispatch failed:', err.message));

    res.json({
      success: true,
      message: 'Academic account created successfully.',
      user: {
        id: newUserId,
        name: newUser.name,
        email: newUser.email,
        capabilities: newUser.capabilities,
        accountStatus: newUser.accountStatus,
        visiblePassword: trimmedPassword,
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function updateUserStatus(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    const { accountStatus } = req.body;

    if (!['ACTIVE', 'INACTIVE'].includes(accountStatus)) {
      res.status(400).json({ success: false, message: 'Invalid status.' });
      return;
    }

    const updated = await db.Users.findByIdAndUpdate(id, { accountStatus }, { new: true });
    if (!updated) {
      res.status(404).json({ success: false, message: 'User not found.' });
      return;
    }

    await logAuditEvent({
      actorId: (req.user?._id || req.user?.id)!,
      actorName: req.user?.name || 'Super Admin',
      actorRole: 'ADMIN',
      action: 'UPDATE_USER_STATUS',
      entityType: 'USER',
      entityId: id,
      metadata: { newStatus: accountStatus },
    });

    res.json({ success: true, message: `User status changed to ${accountStatus}.`, user: updated });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function deleteUser(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    const actorId = String(req.user?._id || req.user?.id || '');

    if (!id) {
      res.status(400).json({ success: false, message: 'User ID is required.' });
      return;
    }

    if (String(id) === actorId) {
      res.status(400).json({ success: false, message: 'You cannot delete your own active administrator account.' });
      return;
    }

    const targetUser = await db.Users.findById(id);
    if (!targetUser) {
      res.status(404).json({ success: false, message: 'User account not found.' });
      return;
    }

    // Clean up academic assignments for this user
    await db.AcademicAssignments.deleteMany({ userId: id });

    // Clean up student profile(s) & team references if applicable
    const targetEmail = String(targetUser.email || '').toLowerCase().trim();
    const studentProfiles = await db.Students.find(
      (s: any) => String(s.userId) === String(id) || String(s.email || '').toLowerCase().trim() === targetEmail
    );

    for (const stud of studentProfiles) {
      const studId = String(stud._id || stud.id || '');
      if (stud.teamId) {
        const team = await db.Teams.findById(stud.teamId);
        if (team) {
          const remainingIds = (team.studentIds || []).filter((sid: string) => String(sid) !== studId);
          const remainingRegs = (team.studentRegNos || []).filter(
            (reg: string) => String(reg).toUpperCase() !== String(stud.registrationNo || '').toUpperCase()
          );
          const remainingNames = (team.studentNames || []).filter((n: string) => n !== stud.name);

          if (remainingIds.length === 0) {
            await db.TeamRegistrationRequests.deleteMany({ teamId: team._id || team.id });
            await db.Teams.findByIdAndDelete((team._id || team.id)!);
          } else {
            await db.Teams.findByIdAndUpdate((team._id || team.id)!, {
              studentIds: remainingIds,
              studentRegNos: remainingRegs,
              studentNames: remainingNames,
            });
          }
        }
      }
      if (studId) {
        await db.Students.findByIdAndDelete(studId);
      }
    }

    // Remove unclaimed AVAILABLE supervisor topics authored by deleted user
    await db.SupervisorTopics.deleteMany({ supervisorId: id, status: 'AVAILABLE' });

    // Delete the user account itself
    await db.Users.findByIdAndDelete(id);

    await logAuditEvent({
      actorId,
      actorName: req.user?.name || 'Super Admin',
      actorRole: 'ADMIN',
      action: 'DELETE_USER',
      entityType: 'USER',
      entityId: id,
      metadata: {
        deletedEmail: targetUser.email,
        deletedName: targetUser.name,
        capabilities: targetUser.capabilities,
      },
    });

    res.json({
      success: true,
      message: `Account for "${targetUser.name}" (${targetUser.email}) deleted permanently.`,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function getBatches(req: AuthRequest, res: Response): Promise<void> {
  try {
    const batches = await db.Batches.find();
    res.json({ success: true, batches });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function createBatch(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { name, program, academicYear, currentSemester } = req.body;

    if (!name || !program || !academicYear) {
      res.status(400).json({ success: false, message: 'Name, program, and academic year are required.' });
      return;
    }

    const newBatch = await db.Batches.create({
      name,
      program,
      academicYear,
      currentSemester: currentSemester || 7,
      status: 'ACTIVE',
      registrationOpen: false,
      portalsCreated: false,
    });

    const batchId = (newBatch._id || newBatch.id)!;

    // Create semester records
    await db.Semesters.create([
      { batchId, semesterNumber: 7, status: currentSemester === 8 ? 'LOCKED' : 'ACTIVE' },
      { batchId, semesterNumber: 8, status: currentSemester === 8 ? 'ACTIVE' : 'UPCOMING' },
    ]);

    await logAuditEvent({
      actorId: (req.user?._id || req.user?.id)!,
      actorName: req.user?.name || 'Super Admin',
      actorRole: 'ADMIN',
      action: 'CREATE_BATCH',
      entityType: 'BATCH',
      entityId: batchId,
      metadata: { name, program, academicYear },
    });

    res.json({ success: true, message: 'Batch initialized successfully.', batch: newBatch });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function updateBatch(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    const updates = req.body;

    const updated = await db.Batches.findByIdAndUpdate(id, updates, { new: true });
    if (!updated) {
      res.status(404).json({ success: false, message: 'Batch not found.' });
      return;
    }

    await logAuditEvent({
      actorId: (req.user?._id || req.user?.id)!,
      actorName: req.user?.name || 'Super Admin',
      actorRole: 'ADMIN',
      action: 'UPDATE_BATCH',
      entityType: 'BATCH',
      entityId: id,
      metadata: updates,
    });

    res.json({ success: true, message: 'Batch updated successfully.', batch: updated });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function advanceBatchSemester(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    const { targetSemester } = req.body;

    const batch = await db.Batches.findById(id);
    if (!batch) {
      res.status(404).json({ success: false, message: 'Batch not found.' });
      return;
    }

    const prevSemester = batch.currentSemester;
    await db.Batches.findByIdAndUpdate(id, { currentSemester: targetSemester });

    if (targetSemester === 8) {
      // Mark Sem 7 as LOCKED, Sem 8 as ACTIVE
      await db.Semesters.updateOne({ batchId: id, semesterNumber: 7 }, { status: 'LOCKED' });
      await db.Semesters.updateOne({ batchId: id, semesterNumber: 8 }, { status: 'ACTIVE' });
    }

    await logAuditEvent({
      actorId: (req.user?._id || req.user?.id)!,
      actorName: req.user?.name || 'Super Admin',
      actorRole: 'ADMIN',
      action: 'ADVANCE_BATCH_SEMESTER',
      entityType: 'BATCH',
      entityId: id,
      batchId: id,
      semesterNumber: targetSemester,
      metadata: { fromSemester: prevSemester, toSemester: targetSemester },
    });

    res.json({
      success: true,
      message: `Batch transitioned to Semester ${targetSemester}. Historical Semester ${prevSemester} records are strictly preserved and locked.`,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function deleteBatch(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    if (!id) {
      res.status(400).json({ success: false, message: 'Batch ID is required.' });
      return;
    }

    const batch = await db.Batches.findById(id);
    if (!batch) {
      res.status(404).json({ success: false, message: 'Batch not found.' });
      return;
    }

    const batchTeams = await db.Teams.find({ batchId: id });
    for (const team of batchTeams) {
      const teamId = String(team._id || team.id || '');
      if (!teamId) continue;
      await db.Phases.deleteMany({ teamId });
      await db.Documents.deleteMany({ teamId });
      await db.Meetings.deleteMany({ teamId });
      const rooms = await db.ChatRooms.find({ teamId });
      for (const room of rooms) {
        const roomId = String(room._id || room.id || '');
        if (roomId) {
          await db.Messages.deleteMany({ roomId });
        }
      }
      await db.ChatRooms.deleteMany({ teamId });
      await db.Announcements.deleteMany({ targetType: 'TEAM', targetId: teamId });
    }

    const batchStudents = await db.Students.find({ batchId: id });
    for (const stud of batchStudents) {
      if (stud.userId) {
        const studUser = await db.Users.findById(stud.userId);
        if (
          studUser &&
          Array.isArray(studUser.capabilities) &&
          studUser.capabilities.length === 1 &&
          studUser.capabilities[0] === 'STUDENT'
        ) {
          await db.Users.findByIdAndDelete(String(studUser._id || studUser.id));
        }
      }
    }

    await Promise.all([
      db.Semesters.deleteMany({ batchId: id }),
      db.AcademicAssignments.deleteMany({ batchId: id }),
      db.SupervisorTopics.deleteMany({ batchId: id }),
      db.TeamRegistrationRequests.deleteMany({ batchId: id }),
      db.Proposals.deleteMany({ batchId: id }),
      db.Presentations.deleteMany({ batchId: id }),
      db.Announcements.deleteMany({ targetType: 'BATCH', targetId: id }),
      db.Teams.deleteMany({ batchId: id }),
      db.Students.deleteMany({ batchId: id }),
    ]);

    await db.Batches.findByIdAndDelete(id);

    await logAuditEvent({
      actorId: (req.user?._id || req.user?.id)!,
      actorName: req.user?.name || 'Super Admin',
      actorRole: 'ADMIN',
      action: 'DELETE_BATCH',
      entityType: 'BATCH',
      entityId: id,
      metadata: {
        batchName: batch.name,
        program: batch.program,
        academicYear: batch.academicYear,
        removedTeamsCount: batchTeams.length,
        removedStudentsCount: batchStudents.length,
      },
    });

    res.json({
      success: true,
      message: `Batch "${batch.name}" and its associated testing records were deleted successfully.`,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function getAssignments(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { batchId, semester } = req.query;
    const filter: any = {};
    if (batchId) filter.batchId = batchId;
    if (semester) filter.semesterNumber = parseInt(semester as string, 10);

    const assignments = await db.AcademicAssignments.find(filter);
    res.json({ success: true, assignments });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function createAcademicAssignment(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { userId, batchId, semesterNumber, responsibility } = req.body;

    if (!userId || !batchId || !semesterNumber || !responsibility) {
      res.status(400).json({
        success: false,
        message: 'User, batch, semester number, and responsibility are required.',
      });
      return;
    }

    if (!['COORDINATOR', 'SUPERVISOR', 'EXAMINER'].includes(responsibility)) {
      res.status(400).json({
        success: false,
        message: 'Responsibility must be COORDINATOR, SUPERVISOR, or EXAMINER.',
      });
      return;
    }

    const user = await db.Users.findById(userId);
    const batch = await db.Batches.findById(batchId);

    if (!user || !batch) {
      res.status(404).json({ success: false, message: 'User or Batch not found.' });
      return;
    }

    const semNum = Number(semesterNumber);

    // Check if there is already an active coordinator for this batch + semester
    if (responsibility === 'COORDINATOR') {
      const existingCoordinator = await db.AcademicAssignments.findOne({
        batchId,
        semesterNumber: semNum,
        responsibility: 'COORDINATOR',
        status: 'ACTIVE',
      });

      if (existingCoordinator && existingCoordinator.userId !== userId) {
        const existId = (existingCoordinator._id || existingCoordinator.id)!;
        // Change coordinator without altering historical logs
        await db.AcademicAssignments.findByIdAndUpdate(existId, {
          status: 'COMPLETED',
          endDate: new Date().toISOString(),
        });

        await logAuditEvent({
          actorId: (req.user?._id || req.user?.id)!,
          actorName: req.user?.name || 'Super Admin',
          actorRole: 'ADMIN',
          action: 'COORDINATOR_REASSIGNMENT',
          entityType: 'ACADEMIC_ASSIGNMENT',
          entityId: existId,
          batchId,
          semesterNumber: semNum,
          metadata: {
            previousCoordinator: existingCoordinator.userName,
            newCoordinator: user.name,
            reason: 'Semester Coordinator Transition. Historical approvals remain attributed to original coordinator.',
          },
        });
      }
    }

    // Check if exact same assignment already active
    const duplicate = await db.AcademicAssignments.findOne({
      userId,
      batchId,
      semesterNumber: semNum,
      responsibility,
      status: 'ACTIVE',
    });

    if (duplicate) {
      res.status(400).json({
        success: false,
        message: 'This user is already actively assigned to this responsibility for this batch and semester.',
      });
      return;
    }

    let examinerSlot: 1 | 2 | undefined;
    if (responsibility === 'EXAMINER') {
      const existingExaminers = await db.AcademicAssignments.find({
        batchId,
        semesterNumber: semNum,
        responsibility: 'EXAMINER',
        status: 'ACTIVE',
      });
      if (existingExaminers.length >= 2) {
        res.status(400).json({
          success: false,
          message: `Maximum 2 Examiners can be assigned for ${batch.name} (Semester ${semNum}). Please revoke an existing Examiner assignment first.`,
        });
        return;
      }
      const slot1Taken = existingExaminers.some((e: any) => Number(e.examinerSlot) === 1);
      examinerSlot = slot1Taken ? 2 : 1;
    }

    const actorId = (req.user?._id || req.user?.id)!;
    const actorName = req.user?.name || 'Super Admin';

    const newAssignment = await db.AcademicAssignments.create({
      userId,
      userName: user.name,
      userEmail: user.email,
      batchId,
      batchName: batch.name,
      semesterNumber: semNum,
      responsibility,
      ...(examinerSlot ? { examinerSlot } : {}),
      status: 'ACTIVE',
      startDate: new Date().toISOString(),
      assignedBy: actorId,
      assignedByName: actorName,
    });

    await logAuditEvent({
      actorId,
      actorName,
      actorRole: 'ADMIN',
      action: `ASSIGN_${responsibility}`,
      entityType: 'ACADEMIC_ASSIGNMENT',
      entityId: (newAssignment._id || newAssignment.id)!,
      batchId,
      semesterNumber: semNum,
      metadata: {
        userName: user.name,
        responsibility,
        batchName: batch.name,
        ...(examinerSlot ? { examinerSlot } : {}),
      },
    });

    sendAcademicAssignmentEmail({
      userName: user.name,
      userEmail: user.email,
      responsibility: examinerSlot ? `EXAMINER (Slot ${examinerSlot} — 40 Marks)` : responsibility,
      batchName: batch.name,
      semesterNumber: semNum,
      assignedByName: actorName,
      sentBy: actorId,
    }).catch((err) => console.error('[adminController] Academic assignment email failed:', err.message));

    res.json({
      success: true,
      message: `${user.name} assigned as ${responsibility}${examinerSlot ? ` (Examiner ${examinerSlot})` : ''} for ${batch.name} (Semester ${semNum}).`,
      assignment: newAssignment,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function revokeAssignment(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    const assignment = await db.AcademicAssignments.findById(id);

    if (!assignment) {
      res.status(404).json({ success: false, message: 'Assignment record not found.' });
      return;
    }

    await db.AcademicAssignments.findByIdAndUpdate(id, {
      status: 'REVOKED',
      endDate: new Date().toISOString(),
    });

    await logAuditEvent({
      actorId: (req.user?._id || req.user?.id)!,
      actorName: req.user?.name || 'Super Admin',
      actorRole: 'ADMIN',
      action: 'REVOKE_ASSIGNMENT',
      entityType: 'ACADEMIC_ASSIGNMENT',
      entityId: id,
      batchId: assignment.batchId,
      semesterNumber: assignment.semesterNumber,
      metadata: { responsibility: assignment.responsibility, user: assignment.userName },
    });

    res.json({ success: true, message: 'Assignment successfully revoked.' });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function getSystemSettings(req: AuthRequest, res: Response): Promise<void> {
  try {
    let settings = await db.SystemSettings.findOne();
    if (!settings) {
      settings = await db.SystemSettings.create({
        maxTeamsPerSupervisor: 5,
        teamSize: 2,
        proposalSimilarityThreshold: 60,
        allowOwnTopic: true,
        maxDefensesSem7: 1,
        maxDefensesSem8: 1,
      });
    }
    res.json({
      success: true,
      settings: {
        ...settings,
        maxDefensesSem7: Number((settings as any).maxDefensesSem7) || 1,
        maxDefensesSem8: Number((settings as any).maxDefensesSem8) || 1,
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function updateSystemSettings(req: AuthRequest, res: Response): Promise<void> {
  try {
    const {
      maxTeamsPerSupervisor,
      teamSize,
      proposalSimilarityThreshold,
      allowOwnTopic,
      maxDefensesSem7,
      maxDefensesSem8,
    } = req.body;
    let settings = await db.SystemSettings.findOne();

    const clampDefenses = (val: any, fallback: number) => {
      const n = Number(val);
      if (!Number.isFinite(n) || n < 1) return fallback;
      return Math.min(10, Math.floor(n));
    };

    const updates = {
      maxTeamsPerSupervisor: Number(maxTeamsPerSupervisor) || 5,
      teamSize: Number(teamSize) || 2,
      proposalSimilarityThreshold: Number(proposalSimilarityThreshold) || 60,
      allowOwnTopic: allowOwnTopic !== undefined ? !!allowOwnTopic : true,
      maxDefensesSem7: clampDefenses(maxDefensesSem7, Number((settings as any)?.maxDefensesSem7) || 1),
      maxDefensesSem8: clampDefenses(maxDefensesSem8, Number((settings as any)?.maxDefensesSem8) || 1),
      updatedAt: new Date().toISOString(),
    };

    if (settings) {
      settings = await db.SystemSettings.findByIdAndUpdate((settings._id || settings.id)!, updates, { new: true });
    } else {
      settings = await db.SystemSettings.create(updates);
    }

    await logAuditEvent({
      actorId: (req.user?._id || req.user?.id)!,
      actorName: req.user?.name || 'Super Admin',
      actorRole: 'ADMIN',
      action: 'UPDATE_SYSTEM_SETTINGS',
      entityType: 'SYSTEM_SETTINGS',
      entityId: settings ? ((settings._id || settings.id) || 'settings') : 'settings',
      metadata: updates,
    });

    res.json({ success: true, message: 'System settings saved.', settings });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function getAuditLogs(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { batchId, entityType } = req.query;
    const filter: any = {};
    if (batchId) filter.batchId = batchId;
    if (entityType) filter.entityType = entityType;

    const logs = await db.AuditLogs.find(filter);
    // Sort descending by timestamp
    logs.sort((a: any, b: any) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    res.json({ success: true, logs });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function buildBatchSummaries(filterBatchIds?: string[]) {
  const [batches, semesters, teams, proposals, phases, documents, presentations, students, assignments, settings] =
    await Promise.all([
      db.Batches.find(),
      db.Semesters.find(),
      db.Teams.find(),
      db.Proposals.find(),
      db.Phases.find(),
      db.Documents.find(),
      db.Presentations.find(),
      db.Students.find(),
      db.AcademicAssignments.find({ status: 'ACTIVE', responsibility: 'EXAMINER' }),
      db.SystemSettings.findOne(),
    ]);

  const maxDefensesSem7 = Number((settings as any)?.maxDefensesSem7) || 1;
  const maxDefensesSem8 = Number((settings as any)?.maxDefensesSem8) || 1;

  const targetBatches =
    Array.isArray(filterBatchIds) && filterBatchIds.length > 0
      ? batches.filter((b: any) => filterBatchIds.includes(String(b._id || b.id)))
      : batches;

  const summarizeSemester = (
    team: any,
    semNum: number,
    teamPhases: any[],
    teamDocs: any[],
    teamPresentations: any[],
    semExaminers: any[]
  ) => {
    const phase = teamPhases.find((ph: any) => Number(ph.semesterNumber) === semNum);
    const semDocs = teamDocs.filter((d: any) => Number(d.semesterNumber) === semNum);
    const docsSupervisorSigned = semDocs.filter((d: any) => Boolean(d.supervisorApproval)).length;
    const docsApproved = semDocs.filter(
      (d: any) => d.status === 'APPROVED' || Boolean(d.coordinatorApproval)
    ).length;

    const sortedExaminers = [...semExaminers].sort(
      (a: any, b: any) => (Number(a.examinerSlot) || 9) - (Number(b.examinerSlot) || 9)
    );
    const defaultEx1 = sortedExaminers.find((e: any) => Number(e.examinerSlot) === 1) || sortedExaminers[0] || null;
    const defaultEx2 =
      sortedExaminers.find((e: any) => Number(e.examinerSlot) === 2) ||
      (sortedExaminers.length > 1 ? sortedExaminers[1] : null);

    const semPresList = teamPresentations
      .filter((p: any) => Number(p.semesterNumber) === semNum)
      .sort((a: any, b: any) => {
        const defDiff = (Number(a.defenseNumber) || 1) - (Number(b.defenseNumber) || 1);
        if (defDiff !== 0) return defDiff;
        return new Date(a.createdAt || a.scheduledDate || 0).getTime() - new Date(b.createdAt || b.scheduledDate || 0).getTime();
      });

    const defenses = semPresList.map((p: any, idx: number) => {
      const supScore = p.supervisorScore || null;
      const ex1Score = p.examiner1Score || null;
      const ex2Score = p.examiner2Score || null;
      const hasSplitScores = Boolean(supScore || ex1Score || ex2Score);

      let gradingCount = 0;
      if (supScore) gradingCount += 1;
      if (ex1Score) gradingCount += 1;
      if (ex2Score) gradingCount += 1;

      const allThreeFromComponents = Boolean(supScore && ex1Score && ex2Score);
      const isLegacyFullOverride = !hasSplitScores && typeof p.marks === 'number' && p.result && p.result !== 'PENDING';
      const allThreeGraded = allThreeFromComponents || isLegacyFullOverride;

      const computedMarks = allThreeFromComponents
        ? Number((Number(supScore.marks) + Number(ex1Score.marks) + Number(ex2Score.marks)).toFixed(2))
        : isLegacyFullOverride
        ? Number(p.marks)
        : null;

      return {
        presentationId: String(p._id || p.id),
        defenseNumber: Number(p.defenseNumber) || idx + 1,
        title: p.title,
        scheduledDate: p.scheduledDate || null,
        result: allThreeGraded ? p.result : p.result && p.result !== 'PENDING' && isLegacyFullOverride ? p.result : 'PENDING',
        supervisorScore: supScore,
        examiner1Score: ex1Score,
        examiner2Score: ex2Score,
        supervisorName: p.supervisorName || team.supervisorName || null,
        examiner1Name: p.examiner1Name || ex1Score?.evaluatorName || defaultEx1?.userName || null,
        examiner2Name: p.examiner2Name || ex2Score?.evaluatorName || defaultEx2?.userName || null,
        panelExaminers: p.panelExaminers || null,
        gradingCount,
        allThreeGraded,
        marks: computedMarks,
        maxMarks: Number(p.maxMarks || 100),
        gradedAt: p.gradedAt || null,
        comments: p.comments || null,
      };
    });

    // Latest defense with all 3 marks, else latest defense overall
    const primaryDef =
      [...defenses].reverse().find((d) => d.allThreeGraded) || defenses[defenses.length - 1] || null;

    const fullyGradedDefs = defenses.filter((d) => d.allThreeGraded && typeof d.marks === 'number');
    const finalSemMarks =
      fullyGradedDefs.length > 0
        ? Math.round(
            (fullyGradedDefs.reduce((acc, d) => acc + Number(d.marks || 0), 0) / fullyGradedDefs.length) * 10
          ) / 10
        : null;

    const finalSemResult =
      fullyGradedDefs.length > 0
        ? (finalSemMarks !== null && finalSemMarks >= 50 ? 'PASS' : 'FAIL_IDEA')
        : defenses.length > 0
        ? 'PENDING'
        : 'NOT_SCHEDULED';

    return {
      presentationId: primaryDef?.presentationId || null,
      semesterNumber: semNum,
      phaseStatus: phase?.status || (Number(team.semesterNumber) >= semNum ? 'OPEN' : 'NOT_STARTED'),
      docsUploaded: semDocs.length,
      docsSupervisorSigned,
      docsApproved,
      defenseScheduled: defenses.some((d) => Boolean(d.scheduledDate)),
      scheduledDate: primaryDef?.scheduledDate || null,
      defenseTitle: primaryDef?.title || null,
      defensesCount: defenses.length,
      maxDefenses: semNum === 8 ? maxDefensesSem8 : maxDefensesSem7,
      defenses,
      supervisorScore: primaryDef?.supervisorScore || null,
      examiner1Score: primaryDef?.examiner1Score || null,
      examiner2Score: primaryDef?.examiner2Score || null,
      examiner1Name: primaryDef?.examiner1Name || defaultEx1?.userName || null,
      examiner2Name: primaryDef?.examiner2Name || defaultEx2?.userName || null,
      gradingCount: primaryDef?.gradingCount || 0,
      allThreeGraded: Boolean(primaryDef?.allThreeGraded),
      marks: finalSemMarks,
      maxMarks: 100,
      result: primaryDef?.allThreeGraded ? primaryDef.result : finalSemResult,
      examinerName: primaryDef?.supervisorName || team.supervisorName || null,
      panelExaminers: primaryDef?.panelExaminers || null,
      gradedAt: primaryDef?.gradedAt || null,
      comments: primaryDef?.comments || null,
    };
  };

  return targetBatches.map((batch: any) => {
    const batchId = String(batch._id || batch.id);
    const batchSemesters = semesters.filter((s: any) => String(s.batchId) === batchId);
    const batchTeams = teams.filter((t: any) => String(t.batchId) === batchId);
    const batchStudentsCount = students.filter((st: any) => String(st.batchId) === batchId).length;
    const batchExaminersSem7 = assignments.filter(
      (a: any) => String(a.batchId) === batchId && Number(a.semesterNumber) === 7
    );
    const batchExaminersSem8 = assignments.filter(
      (a: any) => String(a.batchId) === batchId && Number(a.semesterNumber) === 8
    );

    const groups = batchTeams.map((team: any) => {
      const teamId = String(team._id || team.id);
      const proposal = proposals.find((p: any) => String(p.teamId) === teamId) || null;
      const teamPhases = phases.filter((ph: any) => String(ph.teamId) === teamId);
      const teamDocs = documents.filter((d: any) => String(d.teamId) === teamId);
      const teamPresentations = presentations.filter((p: any) => String(p.teamId) === teamId);

      const semester7 = summarizeSemester(team, 7, teamPhases, teamDocs, teamPresentations, batchExaminersSem7);
      const semester8 = summarizeSemester(team, 8, teamPhases, teamDocs, teamPresentations, batchExaminersSem8);

      // Compute overall progress percentage (0 - 100)
      let progressPercent = 0;
      if (team.status === 'PORTAL_ACTIVE' || team.status === 'COMPLETED') progressPercent += 15;
      if (
        proposal &&
        ['SUPERVISOR_APPROVED', 'COORDINATOR_REVIEW', 'APPROVED'].includes(proposal.status)
      ) {
        progressPercent += 15;
      }
      if (semester7.docsApproved > 0) progressPercent += 15;
      else if (semester7.docsSupervisorSigned > 0 || semester7.docsUploaded > 0) progressPercent += 8;

      if (semester7.result === 'PASS') progressPercent += 20;
      else if (semester7.defenseScheduled) progressPercent += 5;

      if (semester8.docsApproved > 0) progressPercent += 15;
      else if (semester8.docsSupervisorSigned > 0 || semester8.docsUploaded > 0) progressPercent += 8;

      if (semester8.result === 'PASS') progressPercent += 20;
      else if (semester8.defenseScheduled) progressPercent += 5;

      progressPercent = Math.min(100, progressPercent);

      const gradedScores = [
        semester7.marks !== null ? { m: semester7.marks, max: semester7.maxMarks } : null,
        semester8.marks !== null ? { m: semester8.marks, max: semester8.maxMarks } : null,
      ].filter(Boolean) as { m: number; max: number }[];

      const totalObtained = Math.round(gradedScores.reduce((acc, s) => acc + s.m, 0) * 10) / 10;
      const totalPossible = gradedScores.reduce((acc, s) => acc + s.max, 0);
      const overallPercentage =
        totalPossible > 0 ? Math.round((totalObtained / totalPossible) * 100) : null;

      return {
        teamId,
        teamCode: team.teamCode,
        projectTitle: team.projectTitle || proposal?.title || 'Project Title Pending',
        teamStatus: team.status,
        currentSemester: Number(team.semesterNumber) || 7,
        studentNames: team.studentNames || [],
        studentRegNos: team.studentRegNos || [],
        supervisorId: team.supervisorId || proposal?.supervisorId || '',
        supervisorName: team.supervisorName || 'Not Assigned',
        proposalStatus: proposal?.status || 'NOT_SUBMITTED',
        similarityScore: proposal?.similarityScore ?? null,
        semester7,
        semester8,
        overallMarks: {
          totalObtained: gradedScores.length > 0 ? totalObtained : null,
          totalPossible: gradedScores.length > 0 ? totalPossible : null,
          percentage: overallPercentage,
          gradedCount: gradedScores.length,
        },
        progressPercent,
      };
    });

    const sem7Marks = groups
      .map((g: any) => g.semester7.marks)
      .filter((m: any) => typeof m === 'number');
    const sem8Marks = groups
      .map((g: any) => g.semester8.marks)
      .filter((m: any) => typeof m === 'number');

    return {
      batchId,
      name: batch.name,
      program: batch.program,
      academicYear: batch.academicYear,
      currentSemester: Number(batch.currentSemester) || 7,
      portalsCreated: Boolean(batch.portalsCreated),
      status: batch.status,
      maxDefensesSem7,
      maxDefensesSem8,
      examiners: {
        semester7: batchExaminersSem7.map((e: any) => ({
          userId: e.userId,
          name: e.userName,
          slot: e.examinerSlot || 1,
        })),
        semester8: batchExaminersSem8.map((e: any) => ({
          userId: e.userId,
          name: e.userName,
          slot: e.examinerSlot || 1,
        })),
      },
      semesters: batchSemesters,
      stats: {
        totalGroups: groups.length,
        totalStudents: batchStudentsCount,
        sem7GradedCount: sem7Marks.length,
        sem7PassedCount: groups.filter((g: any) => g.semester7.result === 'PASS').length,
        sem7AvgMarks:
          sem7Marks.length > 0
            ? Math.round((sem7Marks.reduce((a: number, b: number) => a + b, 0) / sem7Marks.length) * 10) / 10
            : null,
        sem8GradedCount: sem8Marks.length,
        sem8PassedCount: groups.filter((g: any) => g.semester8.result === 'PASS').length,
        sem8AvgMarks:
          sem8Marks.length > 0
            ? Math.round((sem8Marks.reduce((a: number, b: number) => a + b, 0) / sem8Marks.length) * 10) / 10
            : null,
      },
      groups,
    };
  });
}

export async function getBatchProgressAndMarks(req: AuthRequest, res: Response): Promise<void> {
  try {
    const batchSummaries = await buildBatchSummaries();
    res.json({ success: true, batches: batchSummaries });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function downloadBatchMarksReportPdf(req: AuthRequest, res: Response): Promise<void> {
  try {
    const requestedBatchId = (req.params.batchId || req.query.batchId || 'ALL') as string;
    const isSuperAdmin = Boolean(req.user?.capabilities?.includes('ADMIN'));

    if (requestedBatchId === 'ALL' && !isSuperAdmin) {
      res.status(403).json({
        success: false,
        message: 'Only Super Admin can download an all-batches report. Coordinators may download reports for their assigned batch.',
      });
      return;
    }

    const filterIds = requestedBatchId && requestedBatchId !== 'ALL' ? [requestedBatchId] : undefined;
    const batches = await buildBatchSummaries(filterIds);

    const roleLabel = isSuperAdmin ? 'Super Admin' : 'Batch Coordinator';
    const pdfBuffer = await buildBatchMarksReportPdfBuffer(
      batches,
      req.user?.name || roleLabel,
      roleLabel
    );

    const fileBase =
      filterIds && batches[0]?.name
        ? batches[0].name.replace(/[^a-zA-Z0-9_-]+/g, '_')
        : 'All_Batches';

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileBase}_FYP_Marks_Report.pdf"`);
    res.send(pdfBuffer);
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function updateTeamScoreByAdmin(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { teamId } = req.params;
    const {
      semesterNumber,
      marks,
      maxMarks,
      supervisorMarks,
      examiner1Marks,
      examiner2Marks,
      result,
      comments,
      panelExaminers,
      presentationId,
    } = req.body;

    const semNum = Number(semesterNumber);
    if (![7, 8].includes(semNum)) {
      res.status(400).json({ success: false, message: 'Valid semesterNumber (7 or 8) is required.' });
      return;
    }

    const validResults = ['PASS', 'FAIL_IDEA', 'PENDING'];
    if (!result || !validResults.includes(result)) {
      res.status(400).json({ success: false, message: 'Valid result (PASS, FAIL_IDEA, or PENDING) is required.' });
      return;
    }

    const team = await db.Teams.findById(teamId);
    if (!team) {
      res.status(404).json({ success: false, message: 'Team not found.' });
      return;
    }

    const actorId = String((req.user?._id || req.user?.id) || '');
    const actorName = req.user?.name || 'Super Admin';
    const nowIso = new Date().toISOString();

    let targetPres: any = null;
    if (presentationId) {
      const candidate = await db.Presentations.findById(presentationId);
      if (candidate && String(candidate.teamId) === String(teamId)) {
        targetPres = candidate;
      }
    }

    if (!targetPres) {
      const existingList = await db.Presentations.find({ teamId, semesterNumber: semNum });
      if (existingList.length > 0) {
        existingList.sort(
          (a: any, b: any) =>
            new Date(b.gradedAt || b.scheduledDate || b.createdAt || 0).getTime() -
            new Date(a.gradedAt || a.scheduledDate || a.createdAt || 0).getTime()
        );
        targetPres = existingList[0];
      }
    }

    const hasComponentInputs =
      supervisorMarks !== undefined || examiner1Marks !== undefined || examiner2Marks !== undefined;

    let numericMax = maxMarks !== undefined ? Number(maxMarks) : 100;
    let numericMarks = Number(marks);
    let updatedSupScore = targetPres?.supervisorScore;
    let updatedEx1Score = targetPres?.examiner1Score;
    let updatedEx2Score = targetPres?.examiner2Score;

    if (hasComponentInputs) {
      const parseComponent = (val: any, maxVal: number, label: string) => {
        if (val === '' || val === null || val === undefined) return undefined;
        const n = Number(val);
        if (!Number.isFinite(n) || n < 0 || n > maxVal) {
          throw new Error(`${label} must be between 0 and ${maxVal}.`);
        }
        return n;
      };

      let sVal: number | undefined;
      let e1Val: number | undefined;
      let e2Val: number | undefined;
      try {
        sVal = parseComponent(supervisorMarks, 20, 'Supervisor marks');
        e1Val = parseComponent(examiner1Marks, 40, 'Examiner 1 marks');
        e2Val = parseComponent(examiner2Marks, 40, 'Examiner 2 marks');
      } catch (valErr: any) {
        res.status(400).json({ success: false, message: valErr.message });
        return;
      }

      if (sVal !== undefined) {
        updatedSupScore = {
          evaluatorId: targetPres?.supervisorScore?.evaluatorId || team.supervisorId || actorId,
          evaluatorName: targetPres?.supervisorScore?.evaluatorName || team.supervisorName || actorName,
          marks: sVal,
          maxMarks: 20,
          comments: targetPres?.supervisorScore?.comments || '',
          gradedAt: nowIso,
        };
      }
      if (e1Val !== undefined) {
        updatedEx1Score = {
          evaluatorId: targetPres?.examiner1Score?.evaluatorId || targetPres?.examiner1Id || actorId,
          evaluatorName: targetPres?.examiner1Score?.evaluatorName || targetPres?.examiner1Name || 'Examiner 1',
          marks: e1Val,
          maxMarks: 40,
          comments: targetPres?.examiner1Score?.comments || '',
          gradedAt: nowIso,
        };
      }
      if (e2Val !== undefined) {
        updatedEx2Score = {
          evaluatorId: targetPres?.examiner2Score?.evaluatorId || targetPres?.examiner2Id || actorId,
          evaluatorName: targetPres?.examiner2Score?.evaluatorName || targetPres?.examiner2Name || 'Examiner 2',
          marks: e2Val,
          maxMarks: 40,
          comments: targetPres?.examiner2Score?.comments || '',
          gradedAt: nowIso,
        };
      }

      numericMax = 100;
      const allThreeNow = Boolean(updatedSupScore && updatedEx1Score && updatedEx2Score);
      if (allThreeNow) {
        numericMarks = Number(
          (
            Number(updatedSupScore.marks) +
            Number(updatedEx1Score.marks) +
            Number(updatedEx2Score.marks)
          ).toFixed(2)
        );
      } else {
        numericMarks = Number(
          (
            (updatedSupScore ? Number(updatedSupScore.marks) : 0) +
            (updatedEx1Score ? Number(updatedEx1Score.marks) : 0) +
            (updatedEx2Score ? Number(updatedEx2Score.marks) : 0)
          ).toFixed(2)
        );
      }
    } else {
      if (!Number.isFinite(numericMax) || numericMax <= 0) {
        res.status(400).json({ success: false, message: 'Max marks must be a positive number.' });
        return;
      }
      if (!Number.isFinite(numericMarks) || numericMarks < 0 || numericMarks > numericMax) {
        res.status(400).json({
          success: false,
          message: `Marks must be a valid number between 0 and ${numericMax}.`,
        });
        return;
      }
    }

    const previousMarks = targetPres?.marks ?? null;
    const previousResult = targetPres?.result ?? 'NOT_SCHEDULED';
    const allThreeComplete = Boolean(updatedSupScore && updatedEx1Score && updatedEx2Score);
    const effectiveMarksToStore = hasComponentInputs && !allThreeComplete ? undefined : numericMarks;
    const effectiveResultToStore =
      hasComponentInputs && !allThreeComplete && result !== 'FAIL_IDEA' ? 'PENDING' : result;

    if (targetPres) {
      const targetPresId = String(targetPres._id || targetPres.id);
      targetPres = await db.Presentations.findByIdAndUpdate(
        targetPresId,
        {
          ...(effectiveMarksToStore !== undefined ? { marks: effectiveMarksToStore } : {}),
          maxMarks: numericMax,
          result: effectiveResultToStore,
          ...(updatedSupScore ? { supervisorScore: updatedSupScore } : {}),
          ...(updatedEx1Score ? { examiner1Score: updatedEx1Score } : {}),
          ...(updatedEx2Score ? { examiner2Score: updatedEx2Score } : {}),
          comments: typeof comments === 'string' ? comments.trim() : targetPres.comments || '',
          ...(panelExaminers !== undefined ? { panelExaminers: String(panelExaminers).trim() } : {}),
          examinerId: targetPres.examinerId || team.supervisorId || actorId,
          examinerName: targetPres.examinerName || team.supervisorName || actorName,
          scheduledDate: targetPres.scheduledDate || nowIso,
          gradedAt: nowIso,
        },
        { new: true }
      );
    } else {
      targetPres = await db.Presentations.create({
        teamId,
        teamCode: team.teamCode,
        batchId: team.batchId,
        semesterNumber: semNum,
        defenseNumber: 1,
        title: `Semester ${semNum} FYP Defense`,
        supervisorId: team.supervisorId,
        supervisorName: team.supervisorName,
        examinerId: team.supervisorId || actorId,
        examinerName: team.supervisorName || actorName,
        panelExaminers: typeof panelExaminers === 'string' ? panelExaminers.trim() : '',
        ...(updatedSupScore ? { supervisorScore: updatedSupScore } : {}),
        ...(updatedEx1Score ? { examiner1Score: updatedEx1Score } : {}),
        ...(updatedEx2Score ? { examiner2Score: updatedEx2Score } : {}),
        ...(effectiveMarksToStore !== undefined ? { marks: effectiveMarksToStore } : {}),
        maxMarks: numericMax,
        comments: typeof comments === 'string' ? comments.trim() : '',
        result: effectiveResultToStore,
        scheduledDate: nowIso,
        gradedAt: nowIso,
      });
    }

    // If Admin sets Sem 7 PASS, ensure Sem 7 is locked and Sem 8 is active (Rule #38)
    if (semNum === 7 && effectiveResultToStore === 'PASS') {
      await db.Phases.updateOne(
        { teamId, semesterNumber: 7 },
        { status: 'LOCKED', endDate: nowIso }
      );
      await db.Documents.updateMany(
        { teamId, semesterNumber: 7 },
        { isLocked: true }
      );
      const existingPhase2 = await db.Phases.findOne({ teamId, semesterNumber: 8 });
      if (!existingPhase2) {
        await db.Phases.create({
          teamId,
          semesterNumber: 8,
          phaseNumber: 2,
          status: 'OPEN',
          startDate: nowIso,
        });
      } else {
        await db.Phases.findByIdAndUpdate((existingPhase2._id || existingPhase2.id)!, { status: 'OPEN' });
      }
      if (Number(team.semesterNumber) < 8) {
        await db.Teams.findByIdAndUpdate(teamId, { semesterNumber: 8 });
      }
    }

    await logAuditEvent({
      actorId,
      actorName,
      actorRole: 'ADMIN',
      action: 'ADMIN_UPDATE_GROUP_SCORE',
      entityType: 'PRESENTATION',
      entityId: String(targetPres?._id || targetPres?.id || teamId),
      batchId: team.batchId,
      semesterNumber: semNum,
      metadata: {
        teamCode: team.teamCode,
        previousMarks,
        newMarks: effectiveMarksToStore ?? null,
        maxMarks: numericMax,
        previousResult,
        newResult: effectiveResultToStore,
        supervisorMarks: updatedSupScore?.marks ?? null,
        examiner1Marks: updatedEx1Score?.marks ?? null,
        examiner2Marks: updatedEx2Score?.marks ?? null,
      },
    });

    res.json({
      success: true,
      message: allThreeComplete
        ? `Updated Semester ${semNum} final score for ${team.teamCode}: ${numericMarks}/${numericMax} (${effectiveResultToStore}).`
        : `Updated partial evaluator marks for ${team.teamCode}. Final combined total will lock once all 3 evaluators have marks.`,
      presentation: targetPres,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}


export async function resetAndSeedDemoData(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { mode } = req.body || {};
    if (mode === 'seed') {
      await seedInitialData(true);
      res.json({
        success: true,
        message: 'University FYP Academic Dataset initialized.',
      });
    } else {
      await purgeAllDummyData();
      res.json({
        success: true,
        message: 'All dummy records purged. System is now in a clean state (Super Admin preserved).',
      });
    }
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

