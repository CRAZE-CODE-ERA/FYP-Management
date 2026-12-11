import { Response } from 'express';
import fs from 'fs';
import path from 'path';
import { db } from '../config/db.js';
import { AuthRequest } from '../middleware/auth.js';
import { logAuditEvent } from '../services/auditService.js';
import { uploadToCloudinary } from '../services/cloudinaryService.js';
import {
  applyEmbeddedSignaturesToDocument,
  resolveDocumentRawBuffer,
} from '../services/documentStampService.js';
import {
  sendChatMessageEmail,
  sendMeetingScheduledEmail,
  sendAnnouncementEmail,
  sendEmailNotification,
} from '../services/emailService.js';

// --- CHAT ---
export async function getTeamChatRoom(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { teamId } = req.params;
    const userId = (req.user?._id || req.user?.id)!;

    // Rule #30: Chat must NOT exist before proposal approval!
    const proposal = await db.Proposals.findOne({ teamId });
    if (!proposal || (proposal.status !== 'SUPERVISOR_APPROVED' && proposal.status !== 'APPROVED' && proposal.status !== 'COORDINATOR_REVIEW')) {
      res.status(403).json({
        success: false,
        message: 'Communication channel is inactive. Chat is only activated after supervisor proposal acceptance.',
      });
      return;
    }

    let room = await db.ChatRooms.findOne({ teamId });
    if (!room) {
      const team = await db.Teams.findById(teamId);
      const studentUsers: string[] = [];
      if (team && team.studentIds) {
        for (const sId of team.studentIds) {
          const s = await db.Students.findById(sId);
          if (s) studentUsers.push(s.userId);
        }
      }
      room = await db.ChatRooms.create({
        teamId,
        teamCode: team?.teamCode || 'TEAM',
        supervisorId: team?.supervisorId || '',
        participants: [team?.supervisorId || '', ...studentUsers].filter(Boolean),
        isActive: true,
      });
    }

    const roomId = room ? (room._id || room.id) : '';
    const messages = await db.Messages.find({ roomId });
    // Sort chronological
    messages.sort((a: any, b: any) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

    res.json({ success: true, room, messages });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function sendChatMessage(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { teamId } = req.params;
    const { message } = req.body;
    const user = req.user;

    if (!message || !message.trim()) {
      res.status(400).json({ success: false, message: 'Message content cannot be empty.' });
      return;
    }

    const proposal = await db.Proposals.findOne({ teamId });
    if (!proposal || (proposal.status !== 'SUPERVISOR_APPROVED' && proposal.status !== 'APPROVED' && proposal.status !== 'COORDINATOR_REVIEW')) {
      res.status(403).json({
        success: false,
        message: 'Chat channel is inactive. Proposals must be accepted before communication begins.',
      });
      return;
    }

    const room = await db.ChatRooms.findOne({ teamId });
    if (!room) {
      res.status(404).json({ success: false, message: 'Chat room not found.' });
      return;
    }

    const senderRole = user?.capabilities.includes('STUDENT') ? 'STUDENT' : 'SUPERVISOR';
    const newMsg = await db.Messages.create({
      roomId: room._id || room.id,
      senderId: (user?._id || user?.id)!,
      senderName: user?.name || 'User',
      senderRole,
      message: message.trim(),
      timestamp: new Date().toISOString(),
    });

    // Notify counterparty via email
    const team = await db.Teams.findById(teamId);
    const recipientEmails: string[] = [];
    const recipientNames: string[] = [];

    if (senderRole === 'STUDENT') {
      const supId = room.supervisorId || team?.supervisorId;
      if (supId) {
        const sup = await db.Users.findById(supId);
        if (sup) {
          recipientEmails.push(sup.email);
          recipientNames.push(sup.name);
        }
      }
    } else {
      if (team && team.studentIds) {
        for (const sId of team.studentIds) {
          const s = await db.Students.findById(sId);
          if (s && s.email) {
            recipientEmails.push(s.email);
            recipientNames.push(s.name);
          }
        }
      }
    }

    if (recipientEmails.length > 0) {
      sendChatMessageEmail({
        senderName: user?.name || 'User',
        senderRole,
        recipientEmails,
        recipientNames,
        teamCode: room.teamCode || team?.teamCode || 'TEAM',
        messageText: message.trim(),
        sentBy: (user?._id || user?.id),
      }).catch((err) => console.error('[commonController] Chat message email failed:', err.message));
    }

    res.json({ success: true, message: newMsg });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// --- MEETINGS ---
export async function getMeetings(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { teamId, batchId } = req.query;
    let meetings: any[] = [];

    if (teamId) {
      meetings = await db.Meetings.find({ teamId });
    } else {
      meetings = await db.Meetings.find();
    }

    meetings.sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime());
    res.json({ success: true, meetings });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function createMeeting(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { teamId, title, date, startTime, endTime, location, link, description } = req.body;
    const user = req.user;

    if (!teamId || !title || !date || !startTime || !endTime) {
      res.status(400).json({ success: false, message: 'Team, title, date, and times are required.' });
      return;
    }

    const team = await db.Teams.findById(teamId);
    if (!team) {
      res.status(404).json({ success: false, message: 'Team not found.' });
      return;
    }

    const newMeeting = await db.Meetings.create({
      teamId,
      teamCode: team.teamCode,
      createdBy: (user?._id || user?.id)!,
      creatorName: user?.name || 'Faculty',
      creatorRole: user?.capabilities.includes('ADMIN') ? 'ADMIN' : 'SUPERVISOR',
      title,
      date,
      startTime,
      endTime,
      location: location || 'Faculty Office / Online',
      link: link || '',
      description: description || '',
      status: 'SCHEDULED',
    });

    await logAuditEvent({
      actorId: (user?._id || user?.id)!,
      actorName: user?.name || 'Faculty',
      actorRole: 'SUPERVISOR',
      action: 'SCHEDULE_MEETING',
      entityType: 'MEETING',
      entityId: (newMeeting._id || newMeeting.id)!,
      batchId: team.batchId,
      metadata: { teamCode: team.teamCode, title, date },
    });

    // Notify student team and supervisor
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
    if (team.supervisorId) {
      const sup = await db.Users.findById(team.supervisorId);
      if (sup && !attendeeEmails.includes(sup.email)) {
        attendeeEmails.push(sup.email);
        attendeeNames.push(sup.name);
      }
    }

    sendMeetingScheduledEmail({
      creatorName: user?.name || 'Faculty',
      creatorRole: user?.capabilities.includes('ADMIN') ? 'ADMIN' : 'SUPERVISOR',
      attendeeEmails,
      attendeeNames,
      teamCode: team.teamCode,
      title,
      date,
      startTime,
      endTime,
      location: location || 'Faculty Office / Online',
      link,
      description,
      sentBy: (user?._id || user?.id),
    }).catch((err) => console.error('[commonController] Meeting scheduled email failed:', err.message));

    res.json({ success: true, message: 'Meeting scheduled.', meeting: newMeeting });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// --- ANNOUNCEMENTS ---
export async function getAnnouncements(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { targetType, targetId } = req.query;
    let filter: any = {};
    if (targetType) filter.targetType = targetType;
    if (targetId) filter.targetId = targetId;

    const announcements = await db.Announcements.find(filter);
    announcements.sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    res.json({ success: true, announcements });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function createAnnouncement(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { targetType, targetId, title, message } = req.body;
    const user = req.user;

    if (!targetType || !targetId || !title || !message) {
      res.status(400).json({ success: false, message: 'All announcement fields are required.' });
      return;
    }

    const newAnnouncement = await db.Announcements.create({
      senderId: (user?._id || user?.id)!,
      senderName: user?.name || 'Staff',
      senderRole: user?.capabilities.includes('ADMIN') ? 'ADMIN' : user?.capabilities.includes('FACULTY') ? 'COORDINATOR/SUPERVISOR' : 'STAFF',
      targetType,
      targetId,
      title,
      message,
    });

    await logAuditEvent({
      actorId: (user?._id || user?.id)!,
      actorName: user?.name || 'Staff',
      actorRole: 'STAFF',
      action: 'PUBLISH_ANNOUNCEMENT',
      entityType: 'ANNOUNCEMENT',
      entityId: (newAnnouncement._id || newAnnouncement.id)!,
      metadata: { title, targetType },
    });

    // Notify recipients via email
    const recipientEmails: string[] = [];
    if (targetType === 'BATCH') {
      const students = await db.Students.find({ batchId: targetId });
      students.forEach((s: any) => { if (s.email) recipientEmails.push(s.email); });
    } else if (targetType === 'TEAM') {
      const team = await db.Teams.findById(targetId);
      if (team && team.studentIds) {
        for (const sId of team.studentIds) {
          const s = await db.Students.findById(sId);
          if (s && s.email) recipientEmails.push(s.email);
        }
      }
    }
    if (recipientEmails.length > 0) {
      sendAnnouncementEmail({
        senderName: user?.name || 'Staff',
        senderRole: user?.capabilities.includes('ADMIN') ? 'ADMIN' : 'COORDINATOR',
        title,
        message,
        recipientEmails,
        sentBy: (user?._id || user?.id),
        sentByRole: user?.capabilities.includes('ADMIN') ? 'ADMIN' : 'COORDINATOR',
      }).catch((err) => console.error('[commonController] Announcement email failed:', err.message));
    }

    res.json({ success: true, message: 'Announcement published.', announcement: newAnnouncement });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// --- DOCUMENTS & PRESENTATIONS ---
export async function getTeamDocuments(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { teamId } = req.params;
    const documents = await db.Documents.find({ teamId });
    res.json({ success: true, documents });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function getTeamPresentations(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { teamId } = req.params;
    const [presentations, team, examinerAssignments] = await Promise.all([
      db.Presentations.find({ teamId }),
      db.Teams.findById(teamId),
      db.AcademicAssignments.find({ responsibility: 'EXAMINER', status: 'ACTIVE' }),
    ]);

    const enriched = presentations.map((p: any, idx: number) => {
      const semExaminers = examinerAssignments
        .filter(
          (a: any) =>
            String(a.batchId) === String(p.batchId) &&
            Number(a.semesterNumber) === Number(p.semesterNumber)
        )
        .sort((a: any, b: any) => (Number(a.examinerSlot) || 9) - (Number(b.examinerSlot) || 9));
      const slot1 = semExaminers.find((e: any) => Number(e.examinerSlot) === 1) || semExaminers[0] || null;
      const slot2 =
        semExaminers.find((e: any) => Number(e.examinerSlot) === 2) ||
        (semExaminers.length > 1 ? semExaminers[1] : null);

      const supScore = p.supervisorScore || null;
      const ex1Score = p.examiner1Score || null;
      const ex2Score = p.examiner2Score || null;
      const hasSplit = Boolean(supScore || ex1Score || ex2Score);
      const isLegacy = !hasSplit && typeof p.marks === 'number' && p.result && p.result !== 'PENDING';
      const allThreeGraded = Boolean(supScore && ex1Score && ex2Score) || isLegacy;
      const gradingCount = (supScore ? 1 : 0) + (ex1Score ? 1 : 0) + (ex2Score ? 1 : 0);

      return {
        ...p,
        defenseNumber: Number(p.defenseNumber) || idx + 1,
        supervisorName: p.supervisorName || team?.supervisorName || p.examinerName || 'Group Supervisor',
        examiner1Name: p.examiner1Name || ex1Score?.evaluatorName || slot1?.userName || 'Examiner 1',
        examiner2Name: p.examiner2Name || ex2Score?.evaluatorName || slot2?.userName || 'Examiner 2',
        supervisorScore: supScore,
        examiner1Score: ex1Score,
        examiner2Score: ex2Score,
        gradingCount,
        allThreeGraded,
        marks: allThreeGraded ? p.marks : undefined,
        result: allThreeGraded ? p.result : 'PENDING',
      };
    });

    res.json({ success: true, presentations: enriched });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// --- FILE SERVING ---
function getMimeType(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.pdf') return 'application/pdf';
  if (ext === '.docx') return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (ext === '.doc') return 'application/msword';
  if (ext === '.pptx') return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  return 'application/octet-stream';
}

export async function getDocumentMeta(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { docId } = req.params;
    const doc = (await db.Documents.findById(docId)) || (await db.Templates.findById(docId));
    if (!doc) {
      res.status(404).json({ success: false, message: 'Document not found.' });
      return;
    }

    const { ext, downloadName } = resolveDocumentRawBuffer(doc);
    res.json({
      success: true,
      document: {
        _id: doc._id || doc.id,
        id: doc._id || doc.id,
        title: doc.title,
        type: doc.type || doc.category || 'TEMPLATE',
        semesterNumber: doc.semesterNumber || 7,
        version: doc.version || 1,
        uploadedByName: doc.uploadedByName || 'Batch Coordinator',
        status: doc.status || 'OFFICIAL TEMPLATE',
        isLocked: doc.isLocked || false,
        createdAt: doc.createdAt,
        supervisorApproval: doc.supervisorApproval,
        coordinatorApproval: doc.coordinatorApproval,
        ext,
        downloadName,
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function serveDocumentRaw(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { docId } = req.params;
    const { download } = req.query;
    const doc = (await db.Documents.findById(docId)) || (await db.Templates.findById(docId));
    if (!doc) {
      res.status(404).send('Document not found.');
      return;
    }

    if (doc.supervisorApproval || doc.coordinatorApproval) {
      const stamped = await applyEmbeddedSignaturesToDocument(doc);
      if (stamped.fileDataUrl) {
        doc.fileDataUrl = stamped.fileDataUrl;
      }
    }

    const { buffer: rawBuffer, downloadName } = resolveDocumentRawBuffer(doc);
    if (!rawBuffer) {
      res.status(404).send('Document binary not found.');
      return;
    }

    const mimeType = getMimeType(downloadName);
    res.setHeader('Content-Type', mimeType);
    const disposition =
      download === '1'
        ? 'attachment'
        : mimeType === 'application/pdf' || mimeType.startsWith('image/')
        ? 'inline'
        : 'attachment';
    res.setHeader('Content-Disposition', `${disposition}; filename="${downloadName}"`);
    res.send(rawBuffer);
  } catch (err: any) {
    res.status(500).send(err.message);
  }
}

export async function serveDocumentById(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { docId } = req.params;
    const { format, download } = req.query;
    const doc = (await db.Documents.findById(docId)) || (await db.Templates.findById(docId));
    if (!doc) {
      res.status(404).send('Document not found.');
      return;
    }

    if (doc.supervisorApproval || doc.coordinatorApproval) {
      const stamped = await applyEmbeddedSignaturesToDocument(doc);
      if (stamped.fileDataUrl) {
        doc.fileDataUrl = stamped.fileDataUrl;
      }
    }

    const { buffer: rawBuffer, ext, downloadName } = resolveDocumentRawBuffer(doc);

    if (rawBuffer) {
      if (ext === '.docx' && download !== '1') {
        const printParam = format === 'certificate' || format === 'pdf' ? '?print=1' : '';
        res.redirect(`/document-viewer/${docId}${printParam}`);
        return;
      }

      const mimeType = getMimeType(downloadName);
      res.setHeader('Content-Type', mimeType);
      const disposition =
        download === '1'
          ? 'attachment'
          : mimeType === 'application/pdf' || mimeType.startsWith('image/')
          ? 'inline'
          : 'attachment';
      res.setHeader('Content-Disposition', `${disposition}; filename="${downloadName}"`);
      res.send(rawBuffer);
      return;
    }

    if (doc.cloudinaryUrl && doc.cloudinaryUrl.startsWith('http')) {
      res.redirect(doc.cloudinaryUrl);
      return;
    }

    res.status(404).send('Document file asset not found on server.');
  } catch (err: any) {
    res.status(500).send(err.message);
  }
}

// --- TEMPLATES (Proposal, Phase 1 / Sem 7, Phase 2 / Sem 8) ---
export async function getTemplates(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { batchId, phaseCategory } = req.query;
    let templates = await db.Templates.find();

    if (batchId) {
      templates = templates.filter((t: any) => !t.batchId || t.batchId === batchId || t.batchId === 'ALL');
    }
    if (phaseCategory) {
      templates = templates.filter((t: any) => t.phaseCategory === phaseCategory);
    }

    templates.sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    res.json({ success: true, templates });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function createTemplate(req: AuthRequest, res: Response): Promise<void> {
  try {
    const user = req.user;
    const { batchId, title, description, phaseCategory, semesterNumber, fileBase64, fileName } = req.body;

    if (!title || !fileBase64 || !fileName) {
      res.status(400).json({
        success: false,
        message: 'Template title and document file are required.',
      });
      return;
    }

    const buffer = Buffer.from(fileBase64.replace(/^data:[^;]+;base64,/, ''), 'base64');
    const uploadRes = await uploadToCloudinary(buffer, fileName, 'fyp/templates');

    const newTemplate = await db.Templates.create({
      batchId: batchId || 'ALL',
      title: title.trim(),
      description: (description || '').trim(),
      phaseCategory: phaseCategory || 'PROPOSAL', // 'PROPOSAL' | 'SEMESTER_7' | 'SEMESTER_8' | 'GENERAL'
      semesterNumber: Number(semesterNumber) || (phaseCategory === 'SEMESTER_8' ? 8 : 7),
      cloudinaryUrl: uploadRes.url,
      fileDataUrl: fileBase64,
      fileName,
      uploadedBy: (user?._id || user?.id)!,
      uploadedByName: user?.name || 'Coordinator',
      createdAt: new Date().toISOString(),
    });

    await logAuditEvent({
      actorId: (user?._id || user?.id)!,
      actorName: user?.name || 'Coordinator',
      actorRole: 'COORDINATOR',
      action: 'UPLOAD_FYP_TEMPLATE',
      entityType: 'TEMPLATE',
      entityId: (newTemplate._id || newTemplate.id)!,
      batchId: batchId || 'ALL',
      metadata: { title, phaseCategory, fileName },
    });

    res.json({
      success: true,
      message: `Template "${title}" published for students.`,
      template: newTemplate,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function deleteTemplate(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { templateId } = req.params;
    await db.Templates.findByIdAndDelete(templateId);
    res.json({ success: true, message: 'Template removed.' });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function serveLocalFile(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { folder, subFolder, filename } = req.params as any;
    let resolvedFolder = decodeURIComponent(folder || '');
    let resolvedFilename = decodeURIComponent(filename || '');

    if (subFolder) {
      resolvedFolder = `${resolvedFolder}/${decodeURIComponent(subFolder)}`;
    } else if (resolvedFolder.startsWith('fyp-')) {
      resolvedFolder = resolvedFolder.replace(/^fyp-/, 'fyp/');
    }

    const safeFilePath = path.resolve(process.cwd(), 'uploads', resolvedFolder, resolvedFilename);
    if (fs.existsSync(safeFilePath)) {
      const mimeType = getMimeType(resolvedFilename);
      res.setHeader('Content-Type', mimeType);
      const disposition = mimeType === 'application/pdf' || mimeType.startsWith('image/') ? 'inline' : 'attachment';
      res.setHeader('Content-Disposition', `${disposition}; filename="${resolvedFilename}"`);
      res.sendFile(safeFilePath);
      return;
    }

    // Fallback: check if any document in DB matches this filename and has fileDataUrl
    const allDocs = await db.Documents.find();
    const matchedDoc = allDocs.find(
      (d: any) => (d.cloudinaryUrl && d.cloudinaryUrl.includes(resolvedFilename)) || d.fileName === resolvedFilename
    );
    if (matchedDoc && matchedDoc.fileDataUrl && matchedDoc.fileDataUrl.startsWith('data:')) {
      const matches = matchedDoc.fileDataUrl.match(/^data:([^;]+);base64,(.+)$/);
      if (matches) {
        const mimeType = matches[1];
        const buffer = Buffer.from(matches[2], 'base64');
        res.setHeader('Content-Type', mimeType);
        const disposition = mimeType === 'application/pdf' || mimeType.startsWith('image/') ? 'inline' : 'attachment';
        res.setHeader('Content-Disposition', `${disposition}; filename="${resolvedFilename}"`);
        res.send(buffer);
        return;
      }
    }

    res.status(404).json({ success: false, message: 'Asset file not found.' });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// --- EMAIL NOTIFICATIONS API ---
async function resolveVerifiedRoleForUser(user: any, requestedRole?: string): Promise<string> {
  const caps: string[] = user?.capabilities || [];
  if (caps.includes('ADMIN')) return 'ADMIN';
  if (caps.includes('STUDENT') && !caps.includes('FACULTY')) return 'STUDENT';

  const userId = String(user?._id || user?.id || '');
  const activeAssignments = await db.AcademicAssignments.find({ userId, status: 'ACTIVE' });
  const reqUpper = String(requestedRole || '').toUpperCase().trim();

  if (
    ['COORDINATOR', 'SUPERVISOR', 'EXAMINER'].includes(reqUpper) &&
    activeAssignments.some((a: any) => a.responsibility === reqUpper)
  ) {
    return reqUpper;
  }

  if (activeAssignments.length > 0) {
    return activeAssignments[0].responsibility || 'FACULTY';
  }

  return 'FACULTY';
}

export async function getEmailNotifications(req: AuthRequest, res: Response): Promise<void> {
  try {
    const user = req.user;
    const userId = String(user?._id || user?.id || '');
    const userEmail = (user?.email || '').toLowerCase().trim();
    const effectiveRole = await resolveVerifiedRoleForUser(user, req.query.role as string | undefined);

    // Students strictly use /student/notifications (own portal updates only, never raw emails)
    if (effectiveRole === 'STUDENT') {
      res.json({ success: true, emails: [], count: 0, role: 'STUDENT' });
      return;
    }

    const allEmails = await db.Emails.find();

    const getToList = (em: any) =>
      (Array.isArray(em.to) ? em.to : [em.to]).map((x: any) => String(x || '').toLowerCase().trim());

    const isAddressedToUser = (em: any) => Boolean(userEmail && getToList(em).includes(userEmail));
    const isSentByUser = (em: any) => Boolean(userId && em.sentBy && em.sentBy === userId);

    const ADMIN_CATEGORIES = new Set(['CREDENTIALS', 'ASSIGNMENT', 'ANNOUNCEMENT', 'SYSTEM']);
    const COORDINATOR_CATEGORIES = new Set([
      'CREDENTIALS',
      'SYSTEM',
      'PROPOSAL',
      'DOCUMENT',
      'PRESENTATION',
      'ANNOUNCEMENT',
      'ASSIGNMENT',
    ]);
    const SUPERVISOR_CATEGORIES = new Set([
      'PROPOSAL',
      'DOCUMENT',
      'MEETING',
      'CHAT',
      'PRESENTATION',
      'SYSTEM',
      'ANNOUNCEMENT',
      'ASSIGNMENT',
      'CREDENTIALS',
    ]);
    const EXAMINER_CATEGORIES = new Set([
      'PRESENTATION',
      'PROPOSAL',
      'DOCUMENT',
      'MEETING',
      'CHAT',
      'SYSTEM',
      'ANNOUNCEMENT',
      'ASSIGNMENT',
      'CREDENTIALS',
    ]);
    const FACULTY_CATEGORIES = new Set(['CREDENTIALS', 'ASSIGNMENT', 'ANNOUNCEMENT', 'SYSTEM']);

    const filtered = allEmails.filter((em: any) => {
      const cat = String(em.category || 'SYSTEM').toUpperCase();
      const addressed = isAddressedToUser(em);
      const sentByMe = isSentByUser(em);
      const sentByRole = String(em.sentByRole || '').toUpperCase();
      const targetRole = String(em.targetRole || '').toUpperCase();

      if (effectiveRole === 'ADMIN') {
        // Super Admin sees ONLY administrative/system dispatches sent by Admin or directly addressed to Admin.
        // Coordinator student credentials, Supervisor team/defense dispatches, and student emails are excluded.
        if (!addressed && !sentByMe && sentByRole !== 'ADMIN') {
          return false;
        }
        return ADMIN_CATEGORIES.has(cat) || addressed;
      }

      // Non-admin roles NEVER see emails that weren't addressed to them or sent by them
      if (!addressed && !sentByMe) {
        return false;
      }

      if (effectiveRole === 'COORDINATOR') {
        if (!COORDINATOR_CATEGORIES.has(cat)) return false;
        // Do not leak actions this user performed as Supervisor/Examiner into Coordinator view
        if (sentByMe && sentByRole && sentByRole !== 'COORDINATOR' && (!addressed || cat === 'SYSTEM')) return false;
        // Do not show Supervisor-only or Student-to-Supervisor targeted notifications in Coordinator view
        if ((targetRole === 'SUPERVISOR' || targetRole === 'EXAMINER') && !sentByMe) return false;
        return true;
      }

      if (effectiveRole === 'SUPERVISOR' || effectiveRole === 'EXAMINER') {
        const allowed = effectiveRole === 'SUPERVISOR' ? SUPERVISOR_CATEGORIES : EXAMINER_CATEGORIES;
        if (!allowed.has(cat)) return false;
        // Supervisor IS Lead Examiner when unlocked, so keep both Supervisor and Examiner notifications intact;
        // exclude actions performed purely in COORDINATOR capacity (unless directly addressed as supervisor/examiner).
        if (sentByMe && sentByRole === 'COORDINATOR' && (!addressed || cat === 'SYSTEM')) return false;
        if (targetRole === 'COORDINATOR' && !sentByMe) return false;
        return true;
      }

      // Unassigned faculty baseline
      return FACULTY_CATEGORIES.has(cat);
    });

    // Sort newest first
    filtered.sort((a: any, b: any) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

    res.json({
      success: true,
      emails: filtered,
      count: filtered.length,
      role: effectiveRole,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function sendTestNotificationEmail(req: AuthRequest, res: Response): Promise<void> {
  try {
    const user = req.user;
    const { targetEmail, role } = req.body;
    const recipient = (targetEmail || user?.email || '').toLowerCase().trim();
    const resolvedRole = await resolveVerifiedRoleForUser(user, role);

    if (!recipient) {
      res.status(400).json({ success: false, message: 'Recipient email address is required.' });
      return;
    }

    const testDoc = await sendEmailNotification({
      to: recipient,
      toNames: [user?.name || 'Academic User'],
      subject: `Test FYP Notification: Pipeline Verification (${new Date().toLocaleTimeString()})`,
      category: 'SYSTEM',
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 24px; color: #1e293b; max-width: 600px; margin: auto; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
          <div style="background-color: #1e3a8a; padding: 16px; border-radius: 8px; color: white; margin-bottom: 20px;">
            <h3 style="margin: 0; font-size: 18px;">University FYP Automated Email Notification Test</h3>
            <p style="margin: 4px 0 0 0; font-size: 12px; color: #93c5fd;">Department of Computer Science & Software Engineering</p>
          </div>
          <p>Dear <strong>${user?.name || 'Faculty / Student'}</strong>,</p>
          <p>This automated test message confirms that the real-time departmental email notification pipeline is active for your <strong>${resolvedRole}</strong> portal.</p>
          <div style="background-color: #f0fdf4; border: 1px solid #bbf7d0; border-left: 4px solid #16a34a; padding: 12px; border-radius: 6px; margin: 16px 0; font-size: 13px;">
            <strong>Test Dispatch Status:</strong> Successful<br/>
            <strong>Active Role:</strong> ${resolvedRole}<br/>
            <strong>Recipient Address:</strong> ${recipient}<br/>
            <strong>Generated At:</strong> ${new Date().toISOString()}
          </div>
          <p style="font-size: 12px; color: #94a3b8; text-align: center; margin-top: 24px;">
            University FYP Directorate • Automated Departmental Communications
          </p>
        </div>
      `,
      sentBy: (user?._id || user?.id),
      sentByName: user?.name || 'System Administrator',
      sentByRole: resolvedRole,
    });

    res.json({
      success: true,
      message: `Test email notification dispatched successfully to ${recipient}.`,
      email: testDoc,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}


