import { Response } from 'express';
import { db } from '../config/db.js';
import { AuthRequest } from '../middleware/auth.js';
import { logAuditEvent } from '../services/auditService.js';
import { sendPresentationGradedEmail } from '../services/emailService.js';

function resolveExaminersForPresentation(p: any, team: any, batchExaminers: any[]) {
  const supervisorId = String(team?.supervisorId || p.supervisorId || p.examinerId || '');
  const supervisorName = String(team?.supervisorName || p.supervisorName || p.examinerName || 'Group Supervisor');

  const semExaminers = batchExaminers
    .filter(
      (a: any) =>
        String(a.batchId) === String(p.batchId) &&
        Number(a.semesterNumber) === Number(p.semesterNumber) &&
        a.responsibility === 'EXAMINER' &&
        a.status === 'ACTIVE'
    )
    .sort((a: any, b: any) => (Number(a.examinerSlot) || 9) - (Number(b.examinerSlot) || 9));

  const slot1Assign = semExaminers.find((e: any) => Number(e.examinerSlot) === 1) || semExaminers[0] || null;
  const slot2Assign =
    semExaminers.find((e: any) => Number(e.examinerSlot) === 2) ||
    (semExaminers.length > 1 ? semExaminers[1] : null);

  const examiner1Id = String(p.examiner1Id || slot1Assign?.userId || '');
  const examiner1Name = String(
    p.examiner1Name || p.examiner1Score?.evaluatorName || slot1Assign?.userName || 'Examiner 1'
  );
  const examiner2Id = String(p.examiner2Id || slot2Assign?.userId || '');
  const examiner2Name = String(
    p.examiner2Name || p.examiner2Score?.evaluatorName || slot2Assign?.userName || 'Examiner 2'
  );

  return {
    supervisorId,
    supervisorName,
    examiner1Id,
    examiner1Name,
    examiner2Id,
    examiner2Name,
  };
}

export async function getExaminerPresentations(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = String((req.user?._id || req.user?.id) || '');
    const isSuperAdmin = Boolean(req.user?.capabilities.includes('ADMIN'));

    const [allPresentations, allTeams, allExaminerAssignments] = await Promise.all([
      db.Presentations.find(),
      db.Teams.find(),
      db.AcademicAssignments.find({ responsibility: 'EXAMINER', status: 'ACTIVE' }),
    ]);

    const teamMap = new Map<string, any>();
    allTeams.forEach((t: any) => teamMap.set(String(t._id || t.id), t));

    const myExaminerAssignments = allExaminerAssignments.filter((a: any) => String(a.userId) === userId);
    const myExaminerBatchSemSet = new Set(
      myExaminerAssignments.map((a: any) => `${a.batchId}:${Number(a.semesterNumber)}`)
    );

    const enhanced = [];
    for (const p of allPresentations) {
      if (!isSuperAdmin && !p.scheduledDate) continue;

      const team = teamMap.get(String(p.teamId)) || null;
      const evalInfo = resolveExaminersForPresentation(p, team, allExaminerAssignments);

      const isSupervisor = evalInfo.supervisorId === userId;
      const isExaminer1 = evalInfo.examiner1Id === userId;
      const isExaminer2 = evalInfo.examiner2Id === userId;
      const hasSemExaminerAssign = myExaminerBatchSemSet.has(`${p.batchId}:${Number(p.semesterNumber)}`);

      if (!isSuperAdmin && !isSupervisor && !isExaminer1 && !isExaminer2 && !hasSemExaminerAssign) {
        continue;
      }

      const [proposal, documents] = await Promise.all([
        db.Proposals.findOne({ teamId: p.teamId }),
        db.Documents.find({ teamId: p.teamId, semesterNumber: p.semesterNumber }),
      ]);

      const supScore = p.supervisorScore || null;
      const ex1Score = p.examiner1Score || null;
      const ex2Score = p.examiner2Score || null;
      const hasSplit = Boolean(supScore || ex1Score || ex2Score);
      const isLegacy = !hasSplit && typeof p.marks === 'number' && p.result && p.result !== 'PENDING';
      const allThreeGraded = Boolean(supScore && ex1Score && ex2Score) || isLegacy;
      const gradingCount = (supScore ? 1 : 0) + (ex1Score ? 1 : 0) + (ex2Score ? 1 : 0);

      enhanced.push({
        ...p,
        defenseNumber: Number(p.defenseNumber) || 1,
        supervisorId: evalInfo.supervisorId,
        supervisorName: evalInfo.supervisorName,
        examiner1Id: evalInfo.examiner1Id,
        examiner1Name: evalInfo.examiner1Name,
        examiner2Id: evalInfo.examiner2Id,
        examiner2Name: evalInfo.examiner2Name,
        supervisorScore: supScore,
        examiner1Score: ex1Score,
        examiner2Score: ex2Score,
        gradingCount,
        allThreeGraded,
        marks: allThreeGraded ? p.marks : undefined,
        result: allThreeGraded ? p.result : 'PENDING',
        myRoles: {
          isSupervisor: isSuperAdmin || isSupervisor,
          isExaminer1: isSuperAdmin || isExaminer1,
          isExaminer2: isSuperAdmin || isExaminer2,
          supervisorMax: 20,
          examiner1Max: 40,
          examiner2Max: 40,
        },
        team,
        proposal,
        documents,
      });
    }

    res.json({
      success: true,
      unlocked: isSuperAdmin || enhanced.length > 0 || myExaminerAssignments.length > 0,
      presentations: enhanced,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function gradePresentation(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { presentationId } = req.params;
    const { roleSlot, marks, comments, panelExaminers } = req.body;
    const examiner = req.user;
    const isSuperAdmin = Boolean(examiner?.capabilities.includes('ADMIN'));
    const actorId = String((examiner?._id || examiner?.id) || '');

    const presentation = await db.Presentations.findById(presentationId);
    if (!presentation) {
      res.status(404).json({ success: false, message: 'Defense presentation session not found.' });
      return;
    }

    if (!isSuperAdmin && !presentation.scheduledDate) {
      res.status(400).json({
        success: false,
        message: 'Defense date must be scheduled by the Batch Coordinator before grading can be submitted.',
      });
      return;
    }

    const [team, batchExaminers, settings] = await Promise.all([
      db.Teams.findById(presentation.teamId),
      db.AcademicAssignments.find({
        batchId: presentation.batchId,
        semesterNumber: Number(presentation.semesterNumber),
        responsibility: 'EXAMINER',
        status: 'ACTIVE',
      }),
      db.SystemSettings.findOne(),
    ]);

    const evalInfo = resolveExaminersForPresentation(presentation, team, batchExaminers);
    const isSupervisor = evalInfo.supervisorId === actorId;
    const isExaminer1 = evalInfo.examiner1Id === actorId;
    const isExaminer2 = evalInfo.examiner2Id === actorId;

    if (!isSuperAdmin && !isSupervisor && !isExaminer1 && !isExaminer2) {
      res.status(403).json({
        success: false,
        message:
          'Access denied: Only this group’s Supervisor (20 marks) or the semester’s assigned Examiners (40 marks each) can evaluate this defense.',
      });
      return;
    }

    // Determine and validate roleSlot
    let resolvedSlot = String(roleSlot || '').toUpperCase().trim();
    if (!resolvedSlot) {
      if (isSupervisor && !isExaminer1 && !isExaminer2) resolvedSlot = 'SUPERVISOR';
      else if (isExaminer1 && !isSupervisor && !isExaminer2) resolvedSlot = 'EXAMINER_1';
      else if (isExaminer2 && !isSupervisor && !isExaminer1) resolvedSlot = 'EXAMINER_2';
    }

    if (!['SUPERVISOR', 'EXAMINER_1', 'EXAMINER_2'].includes(resolvedSlot)) {
      res.status(400).json({
        success: false,
        message: 'Valid roleSlot (SUPERVISOR, EXAMINER_1, or EXAMINER_2) is required.',
      });
      return;
    }

    if (!isSuperAdmin) {
      if (resolvedSlot === 'SUPERVISOR' && !isSupervisor) {
        res.status(403).json({
          success: false,
          message: 'Access denied: Only the group Supervisor can submit the Supervisor (20 marks) score.',
        });
        return;
      }
      if (resolvedSlot === 'EXAMINER_1' && !isExaminer1) {
        res.status(403).json({
          success: false,
          message: 'Access denied: You are not assigned as Examiner 1 for this semester defense.',
        });
        return;
      }
      if (resolvedSlot === 'EXAMINER_2' && !isExaminer2) {
        res.status(403).json({
          success: false,
          message: 'Access denied: You are not assigned as Examiner 2 for this semester defense.',
        });
        return;
      }
    }

    const maxAllowed = resolvedSlot === 'SUPERVISOR' ? 20 : 40;
    const numericMarks = Number(marks);
    if (!Number.isFinite(numericMarks) || numericMarks < 0 || numericMarks > maxAllowed) {
      res.status(400).json({
        success: false,
        message: `${
          resolvedSlot === 'SUPERVISOR' ? 'Supervisor' : resolvedSlot === 'EXAMINER_1' ? 'Examiner 1' : 'Examiner 2'
        } marks must be a valid number between 0 and ${maxAllowed}.`,
      });
      return;
    }

    const gradedAt = new Date().toISOString();
    const updatedPanel =
      panelExaminers !== undefined ? String(panelExaminers).trim() : (presentation as any).panelExaminers || '';

    const entryScore = {
      evaluatorId: actorId,
      evaluatorName: examiner?.name || (resolvedSlot === 'SUPERVISOR' ? evalInfo.supervisorName : resolvedSlot),
      marks: numericMarks,
      maxMarks: maxAllowed,
      comments: typeof comments === 'string' ? comments.trim() : '',
      gradedAt,
    };

    const nextSupScore = resolvedSlot === 'SUPERVISOR' ? entryScore : presentation.supervisorScore || null;
    const nextEx1Score = resolvedSlot === 'EXAMINER_1' ? entryScore : presentation.examiner1Score || null;
    const nextEx2Score = resolvedSlot === 'EXAMINER_2' ? entryScore : presentation.examiner2Score || null;

    const allThreeComplete = Boolean(nextSupScore && nextEx1Score && nextEx2Score);
    const totalCombined = allThreeComplete
      ? Number(
          (Number(nextSupScore!.marks) + Number(nextEx1Score!.marks) + Number(nextEx2Score!.marks)).toFixed(2)
        )
      : undefined;
    const finalResult: 'PASS' | 'FAIL_IDEA' | 'PENDING' = allThreeComplete
      ? totalCombined! >= 50
        ? 'PASS'
        : 'FAIL_IDEA'
      : 'PENDING';

    await db.Presentations.findByIdAndUpdate(presentationId, {
      supervisorId: evalInfo.supervisorId,
      supervisorName: evalInfo.supervisorName,
      examiner1Id: evalInfo.examiner1Id,
      examiner1Name: evalInfo.examiner1Name,
      examiner2Id: evalInfo.examiner2Id,
      examiner2Name: evalInfo.examiner2Name,
      supervisorScore: nextSupScore || undefined,
      examiner1Score: nextEx1Score || undefined,
      examiner2Score: nextEx2Score || undefined,
      panelExaminers: updatedPanel,
      maxMarks: 100,
      ...(totalCombined !== undefined ? { marks: totalCombined } : {}),
      result: finalResult,
      ...(typeof comments === 'string' && comments.trim() ? { comments: comments.trim() } : {}),
      ...(allThreeComplete ? { gradedAt } : {}),
    });

    const maxDefensesSem7 = Number((settings as any)?.maxDefensesSem7) || 1;
    const shouldAdvanceSem8 =
      allThreeComplete &&
      finalResult === 'PASS' &&
      Number(presentation.semesterNumber) === 7 &&
      (Number(presentation.defenseNumber) || 1) >= maxDefensesSem7;

    if (shouldAdvanceSem8) {
      await db.Phases.updateOne(
        { teamId: presentation.teamId, semesterNumber: 7 },
        { status: 'LOCKED', endDate: gradedAt }
      );

      await db.Documents.updateMany(
        { teamId: presentation.teamId, semesterNumber: 7 },
        { isLocked: true }
      );

      const existingPhase2 = await db.Phases.findOne({ teamId: presentation.teamId, semesterNumber: 8 });
      if (!existingPhase2) {
        await db.Phases.create({
          teamId: presentation.teamId,
          semesterNumber: 8,
          phaseNumber: 2,
          status: 'OPEN',
          startDate: gradedAt,
        });
      } else {
        await db.Phases.findByIdAndUpdate((existingPhase2._id || existingPhase2.id)!, { status: 'OPEN' });
      }

      await db.Teams.findByIdAndUpdate(presentation.teamId, { semesterNumber: 8 });
    }

    await logAuditEvent({
      actorId,
      actorName: examiner?.name || 'Evaluator',
      actorRole: resolvedSlot === 'SUPERVISOR' ? 'SUPERVISOR' : 'EXAMINER',
      action: 'GRADE_PRESENTATION',
      entityType: 'PRESENTATION',
      entityId: presentationId,
      batchId: presentation.batchId,
      semesterNumber: presentation.semesterNumber,
      metadata: {
        teamCode: presentation.teamCode,
        roleSlot: resolvedSlot,
        submittedMarks: numericMarks,
        submittedMax: maxAllowed,
        allThreeComplete,
        combinedMarks: totalCombined ?? null,
        result: finalResult,
        semester7Locked: shouldAdvanceSem8,
      },
    });

    // Notify students and supervisor
    const attendeeEmails: string[] = [];
    const attendeeNames: string[] = [];
    if (team && team.studentIds) {
      for (const sId of team.studentIds) {
        const s = await db.Students.findById(sId);
        if (s && s.email) {
          attendeeEmails.push(s.email);
          attendeeNames.push(s.name);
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

    const roleDisplay =
      resolvedSlot === 'SUPERVISOR'
        ? 'Supervisor (20 Marks)'
        : resolvedSlot === 'EXAMINER_1'
        ? 'Examiner 1 (40 Marks)'
        : 'Examiner 2 (40 Marks)';

    const breakdownText = [
      `Supervisor: ${nextSupScore ? `${nextSupScore.marks}/20` : 'Pending'}`,
      `Examiner 1: ${nextEx1Score ? `${nextEx1Score.marks}/40` : 'Pending'}`,
      `Examiner 2: ${nextEx2Score ? `${nextEx2Score.marks}/40` : 'Pending'}`,
    ].join(' | ');

    sendPresentationGradedEmail({
      examinerName: examiner?.name || roleDisplay,
      roleLabel: roleDisplay,
      panelExaminers: updatedPanel,
      teamCode: presentation.teamCode,
      title: presentation.title,
      marks: allThreeComplete ? totalCombined : numericMarks,
      maxMarks: allThreeComplete ? 100 : maxAllowed,
      result: finalResult,
      isFinal: allThreeComplete,
      evaluatorBreakdown: breakdownText,
      comments: typeof comments === 'string' ? comments.trim() : '',
      attendeeEmails,
      attendeeNames,
      supervisorEmail,
      supervisorName,
      sentBy: (examiner?._id || examiner?.id),
    }).catch((err) => console.error('[examinerController] Presentation graded email error:', err.message));

    const gradedDoneCount = (nextSupScore ? 1 : 0) + (nextEx1Score ? 1 : 0) + (nextEx2Score ? 1 : 0);

    res.json({
      success: true,
      allThreeGraded: allThreeComplete,
      gradingCount: gradedDoneCount,
      combinedMarks: totalCombined ?? null,
      result: finalResult,
      message: allThreeComplete
        ? `Final combined grade recorded: ${totalCombined}/100 (${finalResult}).${shouldAdvanceSem8 ? ' Semester 7 locked and Semester 8 activated.' : ''}`
        : `${roleDisplay} marks (${numericMarks}/${maxAllowed}) saved (${gradedDoneCount}/3 evaluators completed). Final combined score will be published once all 3 evaluators finish.`,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}
