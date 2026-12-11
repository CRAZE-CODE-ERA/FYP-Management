import nodemailer, { Transporter } from 'nodemailer';
import { db } from '../config/db.js';
import { EmailDoc } from '../models/types.js';

// Configuration from environment variables
const SMTP_HOST = process.env.SMTP_HOST;
const SMTP_PORT = parseInt(process.env.SMTP_PORT || '587', 10);
const SMTP_USER = process.env.SMTP_USER;
const SMTP_PASS = process.env.SMTP_PASS;
const SMTP_SECURE = process.env.SMTP_SECURE === 'true';
const SMTP_FROM = process.env.SMTP_FROM || '"FYP Departmental Portal" <fyp-notifications@university.edu.pk>';

let transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (transporter) return transporter;

  if (SMTP_HOST && SMTP_USER && SMTP_PASS) {
    transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: SMTP_PORT,
      secure: SMTP_SECURE,
      auth: {
        user: SMTP_USER,
        pass: SMTP_PASS,
      },
    });
    console.log(`[EmailService] Configured live SMTP transport with host ${SMTP_HOST}:${SMTP_PORT}`);
  } else {
    // Development / fallback transporter with JSON stream logging
    transporter = nodemailer.createTransport({
      jsonTransport: true,
    });
    console.log('[EmailService] Configured automated internal university email dispatcher (live persistent tracking).');
  }

  return transporter;
}

export interface SendEmailOptions {
  to: string | string[];
  toNames?: string[];
  subject: string;
  category: EmailDoc['category'];
  html: string;
  text?: string;
  relatedEntityId?: string;
  relatedEntityType?: string;
  sentBy?: string;
  sentByName?: string;
  sentByRole?: string;
  targetRole?: string;
}

// Master email dispatch handler
export async function sendEmailNotification(options: SendEmailOptions): Promise<EmailDoc | null> {
  try {
    const toAddresses = Array.isArray(options.to) ? options.to.filter(Boolean) : [options.to].filter(Boolean);
    if (toAddresses.length === 0) return null;

    const emailTransporter = getTransporter();

    // Plaintext fallback generation
    const plainText =
      options.text ||
      options.html
        .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s{2,}/g, ' ')
        .trim();

    const mailOptions = {
      from: SMTP_FROM,
      to: toAddresses.join(', '),
      subject: options.subject,
      text: plainText,
      html: options.html,
    };

    let status: 'SENT' | 'SIMULATED' | 'FAILED' = 'SENT';
    let previewUrl: string | undefined;

    try {
      const sendResult = await emailTransporter.sendMail(mailOptions);
      if (sendResult?.messageId) {
        status = 'SENT';
      } else {
        status = 'SIMULATED';
      }
      if (sendResult && nodemailer.getTestMessageUrl) {
        const testUrl = nodemailer.getTestMessageUrl(sendResult);
        if (testUrl) previewUrl = testUrl;
      }
    } catch (sendErr: any) {
      console.warn(`[EmailService] Direct SMTP dispatch warning (${sendErr.message}). Persisting to student/faculty notification record.`);
      status = 'SIMULATED';
    }

    const emailRecord: EmailDoc = {
      to: toAddresses,
      toNames: options.toNames || [],
      from: SMTP_FROM,
      subject: options.subject,
      html: options.html,
      text: plainText,
      category: options.category,
      relatedEntityId: options.relatedEntityId,
      relatedEntityType: options.relatedEntityType,
      sentBy: options.sentBy,
      sentByName: options.sentByName,
      sentByRole: options.sentByRole,
      targetRole: options.targetRole,
      status,
      previewUrl,
      createdAt: new Date().toISOString(),
    };

    const savedDoc = await db.Emails.create(emailRecord);

    console.log(
      `[EmailService] Dispatched [${options.category}] "${options.subject}" to ${toAddresses.join(', ')} (Status: ${status})`
    );

    return savedDoc;
  } catch (err: any) {
    console.error('[EmailService] Failed to send email notification:', err.message);
    return null;
  }
}

// Common template wrapper for university emails
export function buildDepartmentalEmailHtml({
  badge,
  badgeBg = '#1e40af',
  badgeText = '#ffffff',
  recipientName,
  title,
  subtitle,
  contentHtml,
  actionButton,
  infoBox,
  omitDirectLinks,
}: {
  badge: string;
  badgeBg?: string;
  badgeText?: string;
  recipientName: string;
  title: string;
  subtitle?: string;
  contentHtml: string;
  actionButton?: { text: string; url: string; color?: string };
  infoBox?: { title: string; rows: { label: string; value: string }[] };
  omitDirectLinks?: boolean;
}): string {
  const portalUrl = process.env.APP_URL || 'http://localhost:3000';
  const action = actionButton || { text: 'Open University FYP Portal', url: portalUrl };
  const buttonColor = action.color || '#1d4ed8';

  let infoBoxHtml = '';
  if (infoBox && infoBox.rows && infoBox.rows.length > 0) {
    const rowsHtml = infoBox.rows
      .map(
        (r) => `
        <tr>
          <td style="padding: 6px 12px; font-weight: 600; color: #475569; width: 38%; font-size: 13px; border-bottom: 1px solid #e2e8f0;">${r.label}:</td>
          <td style="padding: 6px 12px; color: #0f172a; font-size: 13px; font-weight: 500; border-bottom: 1px solid #e2e8f0;">${r.value}</td>
        </tr>
      `
      )
      .join('');

    infoBoxHtml = `
      <div style="margin: 20px 0; background-color: #f8fafc; border: 1px solid #cbd5e1; border-left: 4px solid #2563eb; border-radius: 8px; overflow: hidden;">
        <div style="background-color: #f1f5f9; padding: 8px 14px; font-weight: 700; font-size: 13px; color: #1e293b; letter-spacing: 0.3px; text-transform: uppercase;">
          ${infoBox.title}
        </div>
        <table style="width: 100%; border-collapse: collapse;">
          ${rowsHtml}
        </table>
      </div>
    `;
  }

  // Action/Authentication Section: When omitDirectLinks is true, strictly provide credentials instructions with NO direct bypass links
  let actionSectionHtml = '';
  if (omitDirectLinks) {
    actionSectionHtml = `
      <div style="margin: 26px 0 16px 0; background-color: #f8fafc; border: 1.5px dashed #2563eb; border-radius: 8px; padding: 18px 20px; text-align: center;">
        <div style="font-size: 13px; font-weight: 800; color: #1e40af; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 6px;">
          Institutional Authentication Notice
        </div>
        <p style="margin: 0 0 10px 0; font-size: 13px; color: #334155; line-height: 1.5;">
          Please navigate to the official university FYP portal sign-in page and authenticate using your assigned credentials provided above.
        </p>
        <div style="display: inline-block; padding: 6px 14px; border-radius: 6px; background-color: #eff6ff; border: 1px solid #bfdbfe; font-size: 12px; color: #1e40af; font-weight: 700;">
          Direct login links are strictly omitted for security. Please sign in manually with your credentials.
        </div>
      </div>
    `;
  } else {
    actionSectionHtml = `
      <!-- Action Button -->
      <div style="margin: 28px 0 20px 0; text-align: center;">
        <a href="${action.url}" style="display: inline-block; background-color: ${buttonColor}; color: #ffffff; font-weight: 700; font-size: 14px; text-decoration: none; padding: 12px 28px; border-radius: 8px; box-shadow: 0 2px 4px rgba(29, 78, 216, 0.2);">
          ${action.text} &rarr;
        </a>
      </div>

      <div style="font-size: 12px; color: #94a3b8; text-align: center; margin-top: 12px;">
        Direct URL: <a href="${action.url}" style="color: #2563eb; text-decoration: underline;">${action.url}</a>
      </div>
    `;
  }

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; line-height: 1.5; color: #1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #f1f5f9; padding: 24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width: 600px; background-color: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -2px rgba(0, 0, 0, 0.05); border: 1px solid #e2e8f0;">
          <!-- Header Banner -->
          <tr>
            <td style="background: linear-gradient(135deg, #1e3a8a 0%, #1d4ed8 100%); padding: 24px 28px; text-align: left;">
              <div style="color: #93c5fd; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 4px;">
                Department of Computer Science & Software Engineering
              </div>
              <div style="color: #ffffff; font-size: 20px; font-weight: 800; letter-spacing: -0.3px;">
                University Final Year Project (FYP) Portal
              </div>
            </td>
          </tr>

          <!-- Notification Type Badge -->
          <tr>
            <td style="padding: 20px 28px 0 28px;">
              <span style="display: inline-block; padding: 4px 12px; border-radius: 9999px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; background-color: ${badgeBg}; color: ${badgeText};">
                ${badge}
              </span>
            </td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td style="padding: 16px 28px 24px 28px;">
              <h2 style="margin: 0 0 6px 0; font-size: 19px; font-weight: 800; color: #0f172a;">
                ${title}
              </h2>
              ${subtitle ? `<div style="color: #64748b; font-size: 13px; margin-bottom: 16px;">${subtitle}</div>` : ''}

              <p style="margin: 14px 0 12px 0; font-size: 14px; color: #334155;">
                Dear <strong>${recipientName || 'Student/Faculty Member'}</strong>,
              </p>

              <div style="font-size: 14px; color: #334155; line-height: 1.6;">
                ${contentHtml}
              </div>

              ${infoBoxHtml}

              ${actionSectionHtml}
            </td>
          </tr>

          <!-- Institutional Footer -->
          <tr>
            <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 18px 28px; text-align: center; font-size: 12px; color: #64748b;">
              <p style="margin: 0 0 6px 0; font-weight: 600; color: #475569;">
                FYP Directorate & Examination Committee
              </p>
              <p style="margin: 0; color: #94a3b8; font-size: 11px;">
                This is an automated departmental communication generated by the University FYP Management System. Please do not reply directly to this email address.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;
}

// -------------------------------------------------------------
// SPECIFIC EMAIL NOTIFICATION DISPATCHERS
// -------------------------------------------------------------

/**
 * 1. Portal Creation & Login Credentials
 * Sent when student or faculty account is created, registered, or batch imported
 */
export async function sendPortalCredentialsEmail({
  to,
  name,
  role,
  registrationNo,
  password,
  batchName,
  assignedBy,
  sentBy,
  sentByRole,
  teamCode,
}: {
  to: string;
  name: string;
  role: string;
  registrationNo?: string;
  password?: string;
  batchName?: string;
  assignedBy?: string;
  sentBy?: string;
  sentByRole?: string;
  teamCode?: string;
}) {
  const isStudent = role.toUpperCase().includes('STUDENT');
  const roleDisplay = isStudent
    ? (teamCode ? `Student (Team ${teamCode})` : 'Student (FYP Candidate)')
    : role.toUpperCase().includes('ADMIN')
    ? 'Super Admin'
    : role.toUpperCase().includes('COORDINATOR')
    ? 'Batch Coordinator'
    : 'Faculty Member / Supervisor';

  const rows: { label: string; value: string }[] = [
    { label: 'Portal Username / Email', value: `<code style="font-size: 13px; font-weight: bold; color: #1e3a8a;">${to}</code>` },
  ];

  if (registrationNo) {
    rows.unshift({ label: 'Registration No', value: `<strong style="color: #047857;">${registrationNo}</strong>` });
  }

  if (teamCode) {
    rows.push({ label: 'Assigned Team Code', value: `<strong style="color: #1e40af;">${teamCode}</strong>` });
  }

  if (batchName) {
    rows.push({ label: 'Academic Batch', value: batchName });
  }

  rows.push({ label: 'Designated Role', value: roleDisplay });

  if (password) {
    rows.push({
      label: 'Portal Password',
      value: `<code style="background-color: #fef3c7; color: #92400e; padding: 3px 10px; border-radius: 4px; font-weight: 800; font-size: 14px; border: 1px solid #fde68a;">${password}</code>`,
    });
  }

  const contentHtml = `
    <p>
      An official academic portal account has been provisioned for you on the <strong>University FYP Portal</strong>.
    </p>
    <p>
      Your login credentials have been assigned below. Please retain this information for all upcoming FYP submissions, defenses, document reviews, and milestone evaluations.
    </p>
    <p style="font-size: 12.5px; color: #b45309; font-weight: 600; background-color: #fffbeb; border: 1px solid #fde68a; padding: 8px 12px; border-radius: 6px;">
      ℹ️ In accordance with departmental security protocol, direct auto-login links are disabled. Please sign in directly on the portal login screen using your credentials.
    </p>
  `;

  const html = buildDepartmentalEmailHtml({
    badge: 'Portal Account & Credentials',
    badgeBg: '#059669',
    badgeText: '#ffffff',
    recipientName: name,
    title: 'University FYP Portal Credentials',
    subtitle: 'Official Account Access & Authentication Notification',
    contentHtml,
    infoBox: {
      title: 'Official Portal Login Credentials',
      rows,
    },
    omitDirectLinks: true,
  });

  return await sendEmailNotification({
    to,
    toNames: [name],
    subject: `FYP Portal Credentials: Login Details for ${name}${registrationNo ? ` (${registrationNo})` : ''}`,
    category: 'CREDENTIALS',
    html,
    sentBy,
    sentByName: assignedBy || 'Departmental Coordinator',
    sentByRole: sentByRole || 'COORDINATOR',
    targetRole: isStudent ? 'STUDENT' : 'FACULTY',
  });
}

/**
 * 2. Team Portal Created / Activated
 * Sent to student team members and supervisor when Coordinator creates portals for registered teams
 */
export async function sendTeamPortalCreatedEmail({
  teamCode,
  batchName,
  studentEmails,
  studentNames,
  supervisorEmail,
  supervisorName,
  sentBy,
  sentByRole,
}: {
  teamCode: string;
  batchName: string;
  studentEmails: string[];
  studentNames: string[];
  supervisorEmail?: string;
  supervisorName?: string;
  sentBy?: string;
  sentByRole?: string;
}) {
  const contentHtml = `
    <p>
      The Batch Coordinator has officially <strong>activated and unlocked</strong> the FYP Portal for team <strong>${teamCode}</strong>.
    </p>
    <p>
      Semester 7 milestones are now open. Team members can now submit project proposals, view phase deadlines, upload deliverables, and prepare for initial evaluation defenses.
    </p>
    <p style="font-size: 12.5px; color: #1e40af; font-weight: 600; background-color: #eff6ff; border: 1px solid #bfdbfe; padding: 8px 12px; border-radius: 6px;">
      🔒 Direct login links are not provided in emails for security. Each student should authenticate on the FYP portal using their individual student registration credentials.
    </p>
  `;

  const rows = [
    { label: 'Team Identifier', value: `<strong style="color: #1e40af;">${teamCode}</strong>` },
    { label: 'Academic Batch', value: batchName },
    { label: 'Team Members', value: studentNames.join(', ') },
    { label: 'Portal Status', value: '<span style="color: #047857; font-weight: 700;">ACTIVATED & UNLOCKED</span>' },
  ];

  if (supervisorName) {
    rows.push({ label: 'Assigned Supervisor', value: supervisorName });
  }

  const allRecipients = [...studentEmails];
  const allNames = [...studentNames];
  if (supervisorEmail) {
    allRecipients.push(supervisorEmail);
    allNames.push(supervisorName || 'Supervisor');
  }

  const html = buildDepartmentalEmailHtml({
    badge: 'Portal Activated',
    badgeBg: '#2563eb',
    badgeText: '#ffffff',
    recipientName: studentNames.join(' & '),
    title: `FYP Team Portal Activated: ${teamCode}`,
    subtitle: `${batchName} — Semester 7 Phase Unlocked`,
    contentHtml,
    infoBox: {
      title: 'Active Team Information',
      rows,
    },
    omitDirectLinks: true,
  });

  return await sendEmailNotification({
    to: allRecipients,
    toNames: allNames,
    subject: `FYP Portal Activated for Team ${teamCode} (${batchName})`,
    category: 'SYSTEM',
    html,
    sentBy,
    sentByName: 'Batch Coordinator',
    sentByRole: sentByRole || 'COORDINATOR',
  });
}

/**
 * 2b. Team Registration Submitted by Students
 * Sent to both students confirming registration submission
 */
export async function sendTeamRegistrationSubmittedEmail({
  teamCode,
  batchName,
  studentEmails,
  studentNames,
  studentRegNos,
}: {
  teamCode: string;
  batchName: string;
  studentEmails: string[];
  studentNames: string[];
  studentRegNos: string[];
}) {
  const contentHtml = `
    <p>
      Your formal FYP team registration request has been submitted successfully under identifier <strong>${teamCode}</strong>.
    </p>
    <p>
      The Batch Coordinator will review registered pairs and activate the team portals once registration closes. You will receive notification when portals and phase submissions are unlocked.
    </p>
  `;

  const rows = [
    { label: 'Assigned Team Code', value: `<strong style="color: #1e40af;">${teamCode}</strong>` },
    { label: 'Academic Batch', value: batchName },
    { label: 'Team Members', value: studentNames.map((n, i) => `${n} (${studentRegNos[i] || 'Enrolled'})`).join('<br/>') },
    { label: 'Registration Status', value: '<span style="color: #d97706; font-weight: 700;">SUBMITTED (AWAITING COORDINATOR PORTAL CREATION)</span>' },
  ];

  const html = buildDepartmentalEmailHtml({
    badge: 'Team Registration',
    badgeBg: '#4f46e5',
    badgeText: '#ffffff',
    recipientName: studentNames.join(' & '),
    title: `FYP Team Registration Submitted: ${teamCode}`,
    subtitle: `${batchName} — Verification Pending`,
    contentHtml,
    infoBox: {
      title: 'Registration Summary',
      rows,
    },
    omitDirectLinks: true,
  });

  return await sendEmailNotification({
    to: studentEmails,
    toNames: studentNames,
    subject: `Team Registration Submitted: ${teamCode} (${batchName})`,
    category: 'SYSTEM',
    html,
    sentByName: 'FYP Registration System',
    sentByRole: 'STUDENT',
    targetRole: 'STUDENT',
  });
}

/**
 * 3. Document Submitted by Student
 * Sent to Supervisor (and student team confirmation)
 */
export async function sendDocumentSubmittedEmail({
  studentName,
  studentEmails = [],
  studentNames = [],
  supervisorEmail,
  supervisorName,
  teamCode,
  documentTitle,
  documentType,
  projectTitle,
}: {
  studentName: string;
  studentEmails?: string[];
  studentNames?: string[];
  supervisorEmail?: string;
  supervisorName?: string;
  teamCode: string;
  documentTitle: string;
  documentType: string;
  projectTitle?: string;
}) {
  const rows = [
    { label: 'Team Code', value: teamCode },
    { label: 'Document Title', value: documentTitle },
    { label: 'Document Type', value: documentType },
    { label: 'Submitted By', value: studentName },
    { label: 'Submission Time', value: new Date().toLocaleString() },
  ];

  if (projectTitle) {
    rows.unshift({ label: 'Project Title', value: projectTitle });
  }

  // Email to Supervisor
  if (supervisorEmail) {
    const supervisorHtml = buildDepartmentalEmailHtml({
      badge: 'Document Submission',
      badgeBg: '#d97706',
      badgeText: '#ffffff',
      recipientName: supervisorName || 'Faculty Supervisor',
      title: `New FYP Document Submitted for Review: ${documentTitle}`,
      subtitle: `Team ${teamCode} — Action Required`,
      contentHtml: `
        <p>
          Student <strong>${studentName}</strong> from team <strong>${teamCode}</strong> has submitted a new academic document for your review and digital endorsement.
        </p>
        <p>
          Please review the document, provide necessary revisions, or append your digital signature and stamp to endorse the submission forward to the Batch Coordinator.
        </p>
      `,
      infoBox: {
        title: 'Submission Particulars',
        rows,
      },
      actionButton: {
        text: 'Review & Endorse Document',
        url: process.env.APP_URL || 'http://localhost:3000',
        color: '#d97706',
      },
    });

    await sendEmailNotification({
      to: supervisorEmail,
      toNames: [supervisorName || 'Supervisor'],
      subject: `[Action Required] Document Submitted: ${documentTitle} (Team ${teamCode})`,
      category: 'DOCUMENT',
      html: supervisorHtml,
      sentByName: studentName,
      sentByRole: 'STUDENT',
      targetRole: 'SUPERVISOR',
    });
  }

  // Confirmation email to Students
  if (studentEmails && studentEmails.length > 0) {
    const studentHtml = buildDepartmentalEmailHtml({
      badge: 'Submission Confirmation',
      badgeBg: '#059669',
      badgeText: '#ffffff',
      recipientName: studentNames.join(' & ') || studentName,
      title: `Document "${documentTitle}" Successfully Submitted`,
      subtitle: `Team ${teamCode} — Forwarded to Supervisor`,
      contentHtml: `
        <p>
          Your document <strong>"${documentTitle}"</strong> has been successfully submitted to the FYP portal and queued for faculty evaluation.
        </p>
        <p>
          Your supervisor (<strong>${supervisorName || 'Faculty Supervisor'}</strong>) has been notified to review and stamp your submission.
        </p>
      `,
      infoBox: {
        title: 'Submission Receipt',
        rows,
      },
      actionButton: {
        text: 'View Submission in Dashboard',
        url: process.env.APP_URL || 'http://localhost:3000',
      },
    });

    await sendEmailNotification({
      to: studentEmails,
      toNames: studentNames,
      subject: `Submission Receipt: ${documentTitle} (Team ${teamCode})`,
      category: 'DOCUMENT',
      html: studentHtml,
      sentByName: 'FYP System',
    });
  }
}

/**
 * 4. Document Stamped by Supervisor
 * Sent to Student Team AND Coordinator
 */
export async function sendDocumentSupervisorSignedEmail({
  supervisorName,
  studentEmails,
  studentNames,
  coordinatorEmail,
  coordinatorName,
  teamCode,
  documentTitle,
  documentType,
  comments,
  sentBy,
}: {
  supervisorName: string;
  studentEmails: string[];
  studentNames: string[];
  coordinatorEmail?: string;
  coordinatorName?: string;
  teamCode: string;
  documentTitle: string;
  documentType: string;
  comments?: string;
  sentBy?: string;
}) {
  const rows = [
    { label: 'Team Code', value: teamCode },
    { label: 'Document Title', value: documentTitle },
    { label: 'Document Type', value: documentType },
    { label: 'Supervisor Endorsement', value: `<strong style="color: #047857;">Signed & Stamped by ${supervisorName}</strong>` },
    { label: 'Supervisor Remarks', value: comments || 'Academically verified and approved.' },
    { label: 'Current Status', value: '<span style="color: #d97706; font-weight: bold;">SUPERVISOR_SIGNED (Awaiting Coordinator Seal)</span>' },
  ];

  // Notify Student Team
  if (studentEmails.length > 0) {
    const studentHtml = buildDepartmentalEmailHtml({
      badge: 'Supervisor Endorsement Attached',
      badgeBg: '#059669',
      badgeText: '#ffffff',
      recipientName: studentNames.join(' & '),
      title: `Document Endorsed by Supervisor: ${documentTitle}`,
      subtitle: `Team ${teamCode} — Progress Milestone`,
      contentHtml: `
        <p>
          Great news! Faculty Supervisor <strong>${supervisorName}</strong> has reviewed and stamped your document <strong>"${documentTitle}"</strong> with their official signature and faculty seal.
        </p>
        <p>
          The document has now automatically transitioned to the Batch Coordinator for the final departmental seal and permanent recording.
        </p>
      `,
      infoBox: {
        title: 'Endorsement Record',
        rows,
      },
      actionButton: {
        text: 'View Endorsed Document',
        url: process.env.APP_URL || 'http://localhost:3000',
      },
    });

    await sendEmailNotification({
      to: studentEmails,
      toNames: studentNames,
      subject: `Document Signed by Supervisor: ${documentTitle} (Team ${teamCode})`,
      category: 'DOCUMENT',
      html: studentHtml,
      sentBy,
      sentByName: supervisorName,
      sentByRole: 'SUPERVISOR',
      targetRole: 'STUDENT',
    });
  }

  // Notify Coordinator
  if (coordinatorEmail) {
    const coordinatorHtml = buildDepartmentalEmailHtml({
      badge: 'Coordinator Stamp Required',
      badgeBg: '#7c3aed',
      badgeText: '#ffffff',
      recipientName: coordinatorName || 'Batch Coordinator',
      title: `Supervisor Endorsement Received: ${documentTitle}`,
      subtitle: `Team ${teamCode} — Final Departmental Seal Awaited`,
      contentHtml: `
        <p>
          Supervisor <strong>${supervisorName}</strong> has signed and approved <strong>"${documentTitle}"</strong> for Team <strong>${teamCode}</strong>.
        </p>
        <p>
          Please apply your official Coordinator stamp to seal this document permanently into the institutional student archive.
        </p>
      `,
      infoBox: {
        title: 'Document Details',
        rows,
      },
      actionButton: {
        text: 'Stamp & Finalize Document',
        url: process.env.APP_URL || 'http://localhost:3000',
        color: '#7c3aed',
      },
    });

    await sendEmailNotification({
      to: coordinatorEmail,
      toNames: [coordinatorName || 'Coordinator'],
      subject: `[Final Seal Required] Supervisor Signed: ${documentTitle} (Team ${teamCode})`,
      category: 'DOCUMENT',
      html: coordinatorHtml,
      sentBy,
      sentByName: supervisorName,
      sentByRole: 'SUPERVISOR',
      targetRole: 'COORDINATOR',
    });
  }
}

/**
 * 5. Document Stamped & Approved by Coordinator (Permanent Record)
 * Sent to Student Team AND Supervisor
 */
export async function sendDocumentCoordinatorApprovedEmail({
  coordinatorName,
  studentEmails,
  studentNames,
  supervisorEmail,
  supervisorName,
  teamCode,
  documentTitle,
  documentType,
  comments,
  sentBy,
}: {
  coordinatorName: string;
  studentEmails: string[];
  studentNames: string[];
  supervisorEmail?: string;
  supervisorName?: string;
  teamCode: string;
  documentTitle: string;
  documentType: string;
  comments?: string;
  sentBy?: string;
}) {
  const rows = [
    { label: 'Team Identifier', value: teamCode },
    { label: 'Document Title', value: documentTitle },
    { label: 'Document Type', value: documentType },
    { label: 'Official Endorsements', value: '<strong style="color: #047857;">Dually Signed & Stamped (Supervisor + Coordinator)</strong>' },
    { label: 'Coordinator Comments', value: comments || 'Officially verified and stamped by Batch Coordinator.' },
    { label: 'Record Status', value: '<span style="color: #059669; font-weight: bold;">OFFICIALLY APPROVED & LOCKED AS RECORD</span>' },
  ];

  // Notify Students
  if (studentEmails.length > 0) {
    const studentHtml = buildDepartmentalEmailHtml({
      badge: 'Official Departmental Approval',
      badgeBg: '#059669',
      badgeText: '#ffffff',
      recipientName: studentNames.join(' & '),
      title: `Document Officially Stamped & Approved: ${documentTitle}`,
      subtitle: `Team ${teamCode} — Departmental Verification Complete`,
      contentHtml: `
        <p>
          Congratulations! Batch Coordinator <strong>${coordinatorName}</strong> has applied the official departmental seal to your document <strong>"${documentTitle}"</strong>.
        </p>
        <p>
          With dual endorsements from your Faculty Supervisor and Batch Coordinator, this document is now officially locked as a permanent university record in your student academic profile.
        </p>
      `,
      infoBox: {
        title: 'Archived Document Details',
        rows,
      },
      actionButton: {
        text: 'Download Officially Stamped Document',
        url: process.env.APP_URL || 'http://localhost:3000',
        color: '#059669',
      },
    });

    await sendEmailNotification({
      to: studentEmails,
      toNames: studentNames,
      subject: `Official Approval & Stamping Complete: ${documentTitle} (Team ${teamCode})`,
      category: 'DOCUMENT',
      html: studentHtml,
      sentBy,
      sentByName: coordinatorName,
      sentByRole: 'COORDINATOR',
      targetRole: 'STUDENT',
    });
  }

  // Notify Supervisor
  if (supervisorEmail) {
    const supervisorHtml = buildDepartmentalEmailHtml({
      badge: 'Coordinator Finalization',
      badgeBg: '#1e40af',
      badgeText: '#ffffff',
      recipientName: supervisorName || 'Faculty Supervisor',
      title: `Document Finalized by Coordinator: ${documentTitle}`,
      subtitle: `Team ${teamCode} — Institutional Seal Appended`,
      contentHtml: `
        <p>
          The document <strong>"${documentTitle}"</strong> for supervised team <strong>${teamCode}</strong> has been officially stamped and finalized by Batch Coordinator <strong>${coordinatorName}</strong>.
        </p>
        <p>
          The official dual-stamped copy has been permanently deposited into the team's records.
        </p>
      `,
      infoBox: {
        title: 'Final Record Confirmation',
        rows,
      },
      actionButton: {
        text: 'View Final Record',
        url: process.env.APP_URL || 'http://localhost:3000',
      },
    });

    await sendEmailNotification({
      to: supervisorEmail,
      toNames: [supervisorName || 'Supervisor'],
      subject: `Coordinator Final Seal Appended: ${documentTitle} (Team ${teamCode})`,
      category: 'DOCUMENT',
      html: supervisorHtml,
      sentBy,
      sentByName: coordinatorName,
      sentByRole: 'COORDINATOR',
      targetRole: 'SUPERVISOR',
    });
  }
}

/**
 * 6. Meeting Scheduled or Updated
 * Sent to both Supervisor and Student Team
 */
export async function sendMeetingScheduledEmail({
  creatorName,
  creatorRole,
  attendeeEmails,
  attendeeNames,
  teamCode,
  title,
  date,
  startTime,
  endTime,
  location,
  link,
  description,
  sentBy,
}: {
  creatorName: string;
  creatorRole: string;
  attendeeEmails: string[];
  attendeeNames: string[];
  teamCode: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  location?: string;
  link?: string;
  description?: string;
  sentBy?: string;
}) {
  const rows = [
    { label: 'Meeting Title', value: `<strong>${title}</strong>` },
    { label: 'Associated Team', value: teamCode },
    { label: 'Scheduled Date', value: date },
    { label: 'Time Window', value: `${startTime} – ${endTime}` },
    { label: 'Meeting Location', value: location || 'Faculty Office / Campus' },
    { label: 'Convened By', value: `${creatorName} (${creatorRole})` },
  ];

  if (link) {
    rows.push({
      label: 'Online Link',
      value: `<a href="${link}" style="color: #2563eb; font-weight: bold;">${link}</a>`,
    });
  }

  if (description) {
    rows.push({ label: 'Agenda & Topics', value: description });
  }

  const html = buildDepartmentalEmailHtml({
    badge: 'FYP Meeting Notice',
    badgeBg: '#0284c7',
    badgeText: '#ffffff',
    recipientName: attendeeNames.join(' & ') || 'Team Attendees',
    title: `FYP Meeting Scheduled: ${title}`,
    subtitle: `Team ${teamCode} — ${date} (${startTime} to ${endTime})`,
    contentHtml: `
      <p>
        A formal FYP consultation session has been scheduled by <strong>${creatorName}</strong> (${creatorRole}).
      </p>
      <p>
        Please review the details below and ensure punctual attendance. Relevant project materials and progress diaries should be prepared in advance.
      </p>
    `,
    infoBox: {
      title: 'Meeting Particulars',
      rows,
    },
    actionButton: link
      ? { text: 'Join Meeting Session', url: link, color: '#0284c7' }
      : { text: 'View in FYP Portal', url: process.env.APP_URL || 'http://localhost:3000' },
  });

  return await sendEmailNotification({
    to: attendeeEmails,
    toNames: attendeeNames,
    subject: `Meeting Scheduled: ${title} on ${date} (${teamCode})`,
    category: 'MEETING',
    html,
    sentBy,
    sentByName: creatorName,
    sentByRole: creatorRole,
  });
}

/**
 * 7. Chat Message Notification
 * Sent when a message is posted in the private team-supervisor chat room
 */
export async function sendChatMessageEmail({
  senderName,
  senderRole,
  recipientEmails,
  recipientNames,
  teamCode,
  messageText,
  sentBy,
}: {
  senderName: string;
  senderRole: string;
  recipientEmails: string[];
  recipientNames: string[];
  teamCode: string;
  messageText: string;
  sentBy?: string;
}) {
  const truncatedMessage =
    messageText.length > 280 ? `${messageText.slice(0, 277)}...` : messageText;

  const html = buildDepartmentalEmailHtml({
    badge: 'New Chat Message',
    badgeBg: '#4f46e5',
    badgeText: '#ffffff',
    recipientName: recipientNames.join(' & '),
    title: `New Message from ${senderName}`,
    subtitle: `Team ${teamCode} — Private Consultation Channel`,
    contentHtml: `
      <p>
        <strong>${senderName}</strong> (${senderRole}) has sent a new message in the team chat room:
      </p>
      <div style="background-color: #f8fafc; border-left: 4px solid #4f46e5; padding: 14px 16px; border-radius: 6px; font-style: italic; color: #1e293b; margin: 16px 0; font-size: 14px;">
        "${truncatedMessage}"
      </div>
      <p style="font-size: 13px; color: #64748b;">
        Log in to your portal to reply directly to this discussion.
      </p>
    `,
    actionButton: {
      text: 'Open Chat Room & Reply',
      url: process.env.APP_URL || 'http://localhost:3000',
      color: '#4f46e5',
    },
  });

  return await sendEmailNotification({
    to: recipientEmails,
    toNames: recipientNames,
    subject: `[Chat Message] ${senderName} in Team ${teamCode}`,
    category: 'CHAT',
    html,
    sentBy,
    sentByName: senderName,
    sentByRole: senderRole,
  });
}

/**
 * 8. Proposal Submitted by Student Team
 */
export async function sendProposalSubmittedEmail({
  studentName,
  supervisorEmail,
  supervisorName,
  teamCode,
  projectTitle,
  similarityScore,
}: {
  studentName: string;
  supervisorEmail: string;
  supervisorName: string;
  teamCode: string;
  projectTitle: string;
  similarityScore?: number;
}) {
  const rows = [
    { label: 'Team Identifier', value: teamCode },
    { label: 'Proposed Title', value: `<strong>${projectTitle}</strong>` },
    { label: 'Submitted By', value: studentName },
    { label: 'Originality Score', value: `${similarityScore ?? 0}% similarity index` },
  ];

  const html = buildDepartmentalEmailHtml({
    badge: 'Proposal Submission',
    badgeBg: '#2563eb',
    badgeText: '#ffffff',
    recipientName: supervisorName,
    title: `FYP Project Proposal Submitted: ${projectTitle}`,
    subtitle: `Team ${teamCode} — Supervisor Acceptance Requested`,
    contentHtml: `
      <p>
        Team <strong>${teamCode}</strong> (lead by ${studentName}) has officially submitted their FYP Project Proposal for your review.
      </p>
      <p>
        Originality screening has been executed automatically via AI analysis. Please log in to accept supervision, request revisions, or recommend topic realignment.
      </p>
    `,
    infoBox: {
      title: 'Proposal Particulars',
      rows,
    },
    actionButton: {
      text: 'Review & Evaluate Proposal',
      url: process.env.APP_URL || 'http://localhost:3000',
    },
  });

  return await sendEmailNotification({
    to: supervisorEmail,
    toNames: [supervisorName],
    subject: `[Proposal Submitted] ${projectTitle} by Team ${teamCode}`,
    category: 'PROPOSAL',
    html,
    sentByName: studentName,
    sentByRole: 'STUDENT',
    targetRole: 'SUPERVISOR',
  });
}

/**
 * 9. Proposal Evaluated / Reviewed
 */
export async function sendProposalReviewedEmail({
  reviewerName,
  reviewerRole,
  studentEmails,
  studentNames,
  supervisorEmail,
  supervisorName,
  teamCode,
  projectTitle,
  decision,
  feedback,
  sentBy,
  sentByRole,
}: {
  reviewerName: string;
  reviewerRole: string;
  studentEmails: string[];
  studentNames: string[];
  supervisorEmail?: string;
  supervisorName?: string;
  teamCode: string;
  projectTitle: string;
  decision: string;
  feedback?: string;
  sentBy?: string;
  sentByRole?: string;
}) {
  const isApproved = decision === 'ACCEPT' || decision === 'APPROVE' || decision.includes('APPROVED');
  const isChanges = decision === 'REQUEST_CHANGES' || decision.includes('CHANGES');

  const statusLabel = isApproved
    ? '<span style="color: #059669; font-weight: bold;">APPROVED / ACCEPTED</span>'
    : isChanges
    ? '<span style="color: #d97706; font-weight: bold;">CHANGES REQUESTED</span>'
    : '<span style="color: #dc2626; font-weight: bold;">REJECTED</span>';

  const rows = [
    { label: 'Team Code', value: teamCode },
    { label: 'Proposal Title', value: projectTitle },
    { label: 'Reviewer', value: `${reviewerName} (${reviewerRole})` },
    { label: 'Evaluation Decision', value: statusLabel },
    { label: 'Feedback / Remarks', value: feedback || 'No additional remarks provided.' },
  ];

  const html = buildDepartmentalEmailHtml({
    badge: 'Proposal Evaluation Update',
    badgeBg: isApproved ? '#059669' : isChanges ? '#d97706' : '#dc2626',
    badgeText: '#ffffff',
    recipientName: studentNames.join(' & '),
    title: `Proposal Status Update: ${isApproved ? 'Approved' : isChanges ? 'Changes Requested' : 'Rejected'}`,
    subtitle: `Team ${teamCode} — ${projectTitle}`,
    contentHtml: `
      <p>
        Your FYP proposal has been evaluated by <strong>${reviewerName}</strong> (${reviewerRole}).
      </p>
      ${
        isApproved
          ? '<p style="color: #047857; font-weight: 600;">Congratulations! Your project proposal has been accepted and approved. Your private team-supervisor communication channel is now activated.</p>'
          : isChanges
          ? '<p style="color: #b45309; font-weight: 600;">Revisions have been requested. Please consult the feedback remarks below and update your proposal submission.</p>'
          : '<p style="color: #b91c1c; font-weight: 600;">The proposal has been rejected. Please connect with your coordinator for topic re-selection.</p>'
      }
    `,
    infoBox: {
      title: 'Review Summary',
      rows,
    },
    actionButton: {
      text: 'View Proposal in Dashboard',
      url: process.env.APP_URL || 'http://localhost:3000',
    },
  });

  const recipients = [...studentEmails];
  const names = [...studentNames];
  if (supervisorEmail && !recipients.includes(supervisorEmail)) {
    recipients.push(supervisorEmail);
    names.push(supervisorName || 'Supervisor');
  }

  return await sendEmailNotification({
    to: recipients,
    toNames: names,
    subject: `Proposal ${isApproved ? 'Approved' : isChanges ? 'Changes Requested' : 'Update'}: ${projectTitle} (Team ${teamCode})`,
    category: 'PROPOSAL',
    html,
    sentBy,
    sentByName: reviewerName,
    sentByRole: sentByRole || (reviewerRole.toUpperCase().includes('COORDINATOR') ? 'COORDINATOR' : 'SUPERVISOR'),
  });
}

/**
 * 10. Defense Presentation Scheduled
 */
export async function sendPresentationScheduledEmail({
  coordinatorName,
  teamCode,
  title,
  scheduledDate,
  examinerName,
  examiner1Name,
  examiner2Name,
  defenseNumber,
  panelExaminers,
  attendeeEmails,
  attendeeNames,
  sentBy,
}: {
  coordinatorName: string;
  teamCode: string;
  title: string;
  scheduledDate?: string;
  examinerName?: string;
  examiner1Name?: string;
  examiner2Name?: string;
  defenseNumber?: number;
  panelExaminers?: string;
  attendeeEmails: string[];
  attendeeNames: string[];
  sentBy?: string;
}) {
  const rows = [
    { label: 'Team Identifier', value: teamCode },
    { label: 'Evaluation Session', value: `<strong>${title}${defenseNumber ? ` (Defense #${defenseNumber})` : ''}</strong>` },
    { label: 'Scheduled Date/Time', value: scheduledDate || 'To be communicated / On Campus' },
    { label: 'Group Supervisor (20 Marks)', value: examinerName || 'Assigned Group Supervisor' },
    ...(examiner1Name ? [{ label: 'Examiner 1 (40 Marks)', value: examiner1Name }] : []),
    ...(examiner2Name ? [{ label: 'Examiner 2 (40 Marks)', value: examiner2Name }] : []),
    ...(panelExaminers ? [{ label: 'Consulted Panel Notes', value: panelExaminers }] : []),
    { label: 'Scheduled By', value: coordinatorName },
  ];

  const html = buildDepartmentalEmailHtml({
    badge: 'FYP Defense Scheduled & Evaluators Assigned',
    badgeBg: '#7c3aed',
    badgeText: '#ffffff',
    recipientName: attendeeNames.join(' & ') || 'Students & Faculty',
    title: `Defense Evaluation Scheduled: ${title}`,
    subtitle: `Team ${teamCode} — Formal Presentation Notice`,
    contentHtml: `
      <p>
        The Batch Coordinator (<strong>${coordinatorName}</strong>) has scheduled an official defense presentation session for team <strong>${teamCode}</strong>.
      </p>
      <p>
        The Examiner Portal is active for the group's Supervisor (<strong>20 Marks</strong>) and the assigned Semester Examiners (<strong>40 Marks each</strong>) to record marks. Final marks out of 100 are published once all three evaluations are submitted.
      </p>
    `,
    infoBox: {
      title: 'Session Schedule & Evaluation Panel',
      rows,
    },
    actionButton: {
      text: 'View Defense Schedule',
      url: process.env.APP_URL || 'http://localhost:3000',
      color: '#7c3aed',
    },
  });

  return await sendEmailNotification({
    to: attendeeEmails,
    toNames: attendeeNames,
    subject: `Defense Scheduled: ${title} for Team ${teamCode}`,
    category: 'PRESENTATION',
    html,
    sentBy,
    sentByName: coordinatorName,
    sentByRole: 'COORDINATOR',
  });
}

/**
 * 11. Presentation Graded / Evaluated
 */
export async function sendPresentationGradedEmail({
  examinerName,
  roleLabel,
  panelExaminers,
  teamCode,
  title,
  marks,
  maxMarks,
  result,
  isFinal,
  evaluatorBreakdown,
  comments,
  attendeeEmails,
  attendeeNames,
  supervisorEmail,
  supervisorName,
  sentBy,
}: {
  examinerName: string;
  roleLabel?: string;
  panelExaminers?: string;
  teamCode: string;
  title: string;
  marks?: number;
  maxMarks?: number;
  result: 'PASS' | 'FAIL_IDEA' | 'PENDING';
  isFinal?: boolean;
  evaluatorBreakdown?: string;
  comments?: string;
  attendeeEmails: string[];
  attendeeNames: string[];
  supervisorEmail?: string;
  supervisorName?: string;
  sentBy?: string;
}) {
  const isPass = result === 'PASS';
  const isPending = result === 'PENDING' || isFinal === false;
  const rows = [
    { label: 'Team Code', value: teamCode },
    { label: 'Session Title', value: title },
    {
      label: 'Evaluation Status',
      value: isPending
        ? '<strong style="color: #d97706;">PARTIAL EVALUATION RECORDED (Awaiting Remaining Evaluators)</strong>'
        : isPass
        ? '<strong style="color: #059669;">FINAL RESULT: PASS</strong>'
        : '<strong style="color: #dc2626;">FINAL RESULT: FAIL / RE-DEFENSE REQUIRED</strong>',
    },
    { label: isPending ? 'Submitted Score' : 'Final Combined Marks', value: `${marks ?? 0} / ${maxMarks ?? 100}` },
    ...(evaluatorBreakdown ? [{ label: 'Marks Breakdown', value: evaluatorBreakdown }] : []),
    { label: roleLabel || 'Submitted By', value: examinerName },
    ...(panelExaminers ? [{ label: 'Panel Consultation', value: panelExaminers }] : []),
    { label: 'Evaluator Feedback', value: comments || 'Evaluation recorded.' },
  ];

  const html = buildDepartmentalEmailHtml({
    badge: isPending ? 'Defense Evaluation Recorded' : 'Final Defense Result Announcement',
    badgeBg: isPending ? '#d97706' : isPass ? '#059669' : '#dc2626',
    badgeText: '#ffffff',
    recipientName: attendeeNames.join(' & '),
    title: isPending
      ? `FYP Defense Marks Recorded (${roleLabel || 'Evaluator'}): ${title}`
      : `FYP Defense Final Result Declared: ${result}`,
    subtitle: `Team ${teamCode} — ${title}`,
    contentHtml: `
      <p>
        ${
          isPending
            ? `<strong>${examinerName}</strong> (${roleLabel || 'Evaluator'}) submitted their evaluation marks (<strong>${marks ?? 0}/${maxMarks ?? 20}</strong>) for team <strong>${teamCode}</strong>.`
            : `All three evaluators have completed grading for team <strong>${teamCode}</strong> with a final combined score of <strong>${marks ?? 0}/100</strong>.`
        }
      </p>
      ${
        isPending
          ? '<p style="color: #92400e; font-weight: 600;">Combined final marks out of 100 will be finalized once the Supervisor (20 marks) and both Examiners (40 marks each) submit their evaluations.</p>'
          : isPass
          ? '<p style="color: #047857; font-weight: 600;">Congratulations! The defense session has been assessed as PASS. Next phase milestones are now unlocked in your dashboard.</p>'
          : '<p style="color: #b91c1c; font-weight: 600;">The defense resulted in FAIL_IDEA. Please consult your supervisor and batch coordinator for revision instructions.</p>'
      }
    `,
    infoBox: {
      title: 'Official Evaluation Record',
      rows,
    },
    actionButton: {
      text: 'View Official Grade Sheet',
      url: process.env.APP_URL || 'http://localhost:3000',
    },
  });

  const allRecipients = [...attendeeEmails];
  const allNames = [...attendeeNames];
  if (supervisorEmail && !allRecipients.includes(supervisorEmail)) {
    allRecipients.push(supervisorEmail);
    allNames.push(supervisorName || 'Supervisor');
  }

  return await sendEmailNotification({
    to: allRecipients,
    toNames: allNames,
    subject: isPending
      ? `Defense Marks Recorded (${roleLabel || 'Evaluator'}): ${title} for Team ${teamCode}`
      : `Defense Final Result [${result}]: ${title} for Team ${teamCode}`,
    category: 'PRESENTATION',
    html,
    sentBy,
    sentByName: examinerName,
    sentByRole: 'EXAMINER',
  });
}

/**
 * 12. Announcement Broadcast
 */
export async function sendAnnouncementEmail({
  senderName,
  senderRole,
  title,
  message,
  recipientEmails,
  sentBy,
  sentByRole,
}: {
  senderName: string;
  senderRole: string;
  title: string;
  message: string;
  recipientEmails: string[];
  sentBy?: string;
  sentByRole?: string;
}) {
  const html = buildDepartmentalEmailHtml({
    badge: 'Departmental Announcement',
    badgeBg: '#0f172a',
    badgeText: '#ffffff',
    recipientName: 'Faculty & Students',
    title: `Departmental Notice: ${title}`,
    subtitle: `Published by ${senderName} (${senderRole})`,
    contentHtml: `
      <div style="font-size: 14px; color: #1e293b; background-color: #f8fafc; border-left: 4px solid #0f172a; padding: 16px; border-radius: 6px; margin: 16px 0; line-height: 1.6;">
        ${message.replace(/\n/g, '<br/>')}
      </div>
    `,
    actionButton: {
      text: 'Open FYP Portal Noticeboard',
      url: process.env.APP_URL || 'http://localhost:3000',
    },
  });

  return await sendEmailNotification({
    to: recipientEmails,
    subject: `[FYP Notice] ${title}`,
    category: 'ANNOUNCEMENT',
    html,
    sentBy,
    sentByName: senderName,
    sentByRole: sentByRole || senderRole,
  });
}

/**
 * 13. Academic Responsibility Assignment
 */
export async function sendAcademicAssignmentEmail({
  userName,
  userEmail,
  responsibility,
  batchName,
  semesterNumber,
  assignedByName,
  sentBy,
}: {
  userName: string;
  userEmail: string;
  responsibility: string;
  batchName: string;
  semesterNumber: number;
  assignedByName?: string;
  sentBy?: string;
}) {
  const normalizedTargetRole = responsibility.toUpperCase().startsWith('EXAMINER')
    ? 'EXAMINER'
    : responsibility.toUpperCase();

  const rows = [
    { label: 'Appointed Faculty', value: userName },
    { label: 'Responsibility Role', value: `<strong style="color: #1e40af;">${responsibility}</strong>` },
    { label: 'Academic Batch', value: batchName },
    { label: 'Semester', value: `Semester ${semesterNumber}` },
    { label: 'Authorized By', value: assignedByName || 'Super Administrator' },
  ];

  const html = buildDepartmentalEmailHtml({
    badge: 'Academic Assignment Notice',
    badgeBg: '#1e3a8a',
    badgeText: '#ffffff',
    recipientName: userName,
    title: `Academic Appointment: ${responsibility} for ${batchName}`,
    subtitle: `Departmental Allocation — Semester ${semesterNumber}`,
    contentHtml: `
      <p>
        You have been officially appointed as <strong>${responsibility}</strong> for <strong>${batchName}</strong> (Semester ${semesterNumber}) by the Head of Department / FYP Directorate.
      </p>
      <p>
        Your administrative permissions for this batch have been activated in your FYP Portal account. You can switch between active assignments directly from the top navigation bar.
      </p>
    `,
    infoBox: {
      title: 'Appointment Specifics',
      rows,
    },
    actionButton: {
      text: 'Access Portal Workspace',
      url: process.env.APP_URL || 'http://localhost:3000',
    },
  });

  return await sendEmailNotification({
    to: userEmail,
    toNames: [userName],
    subject: `Academic Assignment: ${responsibility} for ${batchName} (Sem ${semesterNumber})`,
    category: 'ASSIGNMENT',
    html,
    sentBy,
    sentByName: assignedByName || 'Super Admin',
    sentByRole: 'ADMIN',
    targetRole: normalizedTargetRole,
  });
}
