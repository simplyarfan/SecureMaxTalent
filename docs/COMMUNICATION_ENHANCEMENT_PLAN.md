# Communication & Activity Enhancement Plan

## Overview

This document outlines the comprehensive implementation plan for enhancing the communication, interview scheduling, and activity tracking features in the Apex Talent ATS system.

---

## Phase 1: Auto-Email on Application Submission

### Current State
- When candidates apply via `/api/careers/apply`, only an in-app notification is created (`createCandidateNotification`)
- NO confirmation email is sent to the candidate

### Implementation

#### 1.1 Create Application Confirmation Email Template

**File:** `src/lib/email-templates.ts`

```typescript
export const EMAIL_TEMPLATES = {
  APPLICATION_RECEIVED: {
    subject: "Application Received - {jobTitle} at {companyName}",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2>Thank You for Your Application!</h2>
        <p>Dear {candidateName},</p>
        <p>We have received your application for the <strong>{jobTitle}</strong> position at <strong>{companyName}</strong>.</p>

        <div style="background-color: #f5f5f5; padding: 20px; border-radius: 8px; margin: 20px 0;">
          <p style="margin: 5px 0;"><strong>Position:</strong> {jobTitle}</p>
          <p style="margin: 5px 0;"><strong>Applied on:</strong> {appliedDate}</p>
          <p style="margin: 5px 0;"><strong>Application ID:</strong> {applicationId}</p>
        </div>

        <h3>What's Next?</h3>
        <p>Our recruitment team will carefully review your application. If your qualifications match our requirements, we will contact you to discuss the next steps.</p>

        <p>You can track your application status anytime by logging into your <a href="{portalUrl}">candidate portal</a>.</p>

        <p>Thank you for your interest in joining our team!</p>

        <p>Best regards,<br>The {companyName} Recruitment Team</p>
      </div>
    `
  }
}
```

#### 1.2 Modify Career Apply Route

**File:** `src/app/api/careers/apply/route.ts`

Add after application creation (around line 146):

```typescript
// Send confirmation email to candidate
import { sendApplicationConfirmationEmail } from "@/lib/email-service";

// After creating application
await sendApplicationConfirmationEmail({
  candidateEmail: candidate.email,
  candidateName: candidate.fullName,
  jobTitle: job.title,
  companyName: job.company.name,
  applicationId: application.id,
  portalUrl: `${process.env.NEXT_PUBLIC_APP_URL}/portal`,
});
```

#### 1.3 Email Service Function

**File:** `src/lib/email-service.ts`

```typescript
export async function sendApplicationConfirmationEmail(params: {
  candidateEmail: string;
  candidateName: string;
  jobTitle: string;
  companyName: string;
  applicationId: string;
  portalUrl: string;
}): Promise<{ success: boolean; error?: string }> {
  // Use a company email account or system email
  // This could use Resend, SendGrid, or a company Microsoft account
}
```

---

## Phase 2: Enhanced Email Templates

### Current Email Types
- `APPLICATION_RECEIVED`, `INTERVIEW_SCHEDULED`, `REJECTION`, `OFFER`

### New Template System

#### 2.1 Template Categories

| Template | Description | Required Fields |
|----------|-------------|-----------------|
| **No Template (General)** | Free-form email for follow-ups, queries | Subject, Content only |
| **Offer Letter** | Formal job offer | Salary, Start Date, Location, Probation Period, Benefits, Working Hours, Additional Notes |
| **Interview Scheduled** | Interview confirmation | Date, Time, Duration, Interviewer, Meeting Link/Location |
| **Rejection** | Polite rejection | Reason (optional) |
| **Request Documents** | Ask for additional documents | Document list |
| **Follow-up** | General follow-up | - |

#### 2.2 Offer Letter Template Fields

```typescript
interface OfferLetterData {
  candidateName: string;
  jobTitle: string;
  companyName: string;
  salary: {
    amount: number;
    currency: string;
    period: "yearly" | "monthly";
  };
  startDate: string;
  location: string;
  probationPeriod: string; // e.g., "3 months"
  workingHours: string; // e.g., "9:00 AM - 5:00 PM"
  benefits: string[];
  acceptanceDeadline: string;
  additionalNotes?: string;
}
```

#### 2.3 Offer Letter Template HTML

```html
<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
  <h2 style="color: #1a1a1a;">Job Offer - {jobTitle}</h2>

  <p>Dear {candidateName},</p>

  <p>We are pleased to extend an offer of employment for the position of <strong>{jobTitle}</strong> at <strong>{companyName}</strong>.</p>

  <h3>Offer Details</h3>
  <table style="width: 100%; border-collapse: collapse;">
    <tr>
      <td style="padding: 10px; border: 1px solid #ddd;"><strong>Position</strong></td>
      <td style="padding: 10px; border: 1px solid #ddd;">{jobTitle}</td>
    </tr>
    <tr>
      <td style="padding: 10px; border: 1px solid #ddd;"><strong>Salary</strong></td>
      <td style="padding: 10px; border: 1px solid #ddd;">{currency} {salaryAmount} per {period}</td>
    </tr>
    <tr>
      <td style="padding: 10px; border: 1px solid #ddd;"><strong>Start Date</strong></td>
      <td style="padding: 10px; border: 1px solid #ddd;">{startDate}</td>
    </tr>
    <tr>
      <td style="padding: 10px; border: 1px solid #ddd;"><strong>Location</strong></td>
      <td style="padding: 10px; border: 1px solid #ddd;">{location}</td>
    </tr>
    <tr>
      <td style="padding: 10px; border: 1px solid #ddd;"><strong>Probation Period</strong></td>
      <td style="padding: 10px; border: 1px solid #ddd;">{probationPeriod}</td>
    </tr>
    <tr>
      <td style="padding: 10px; border: 1px solid #ddd;"><strong>Working Hours</strong></td>
      <td style="padding: 10px; border: 1px solid #ddd;">{workingHours}</td>
    </tr>
  </table>

  {#if benefits}
  <h3>Benefits</h3>
  <ul>
    {#each benefits as benefit}
    <li>{benefit}</li>
    {/each}
  </ul>
  {/if}

  {#if additionalNotes}
  <h3>Additional Notes</h3>
  <p>{additionalNotes}</p>
  {/if}

  <div style="background-color: #fff3cd; padding: 15px; border-radius: 8px; margin: 20px 0;">
    <strong>Please respond by:</strong> {acceptanceDeadline}
  </div>

  <p>To accept this offer, please reply to this email or log into your candidate portal.</p>

  <p>We look forward to welcoming you to our team!</p>

  <p>Best regards,<br>{companyName} HR Team</p>
</div>
```

#### 2.4 Update SendEmailModal Component

```typescript
// Template options with conditional fields
const emailTemplates = [
  {
    value: "GENERAL",
    label: "No Template (General)",
    fields: [] // No extra fields
  },
  {
    value: "OFFER",
    label: "Offer Letter",
    fields: ["salary", "startDate", "location", "probationPeriod", "workingHours", "benefits", "acceptanceDeadline", "additionalNotes"]
  },
  {
    value: "INTERVIEW_SCHEDULED",
    label: "Interview Scheduled",
    fields: ["date", "time", "duration", "interviewer", "meetingUrl"]
  },
  {
    value: "REJECTION",
    label: "Rejection",
    fields: ["reason"]
  },
  {
    value: "REQUEST_DOCUMENTS",
    label: "Request Documents",
    fields: ["documentList"]
  }
];
```

---

## Phase 3: Interview Scheduling Enhancements

### 3.1 Database Schema Updates

**File:** `packages/database/prisma/schema.prisma`

Add new fields to Interview model:

```prisma
model Interview {
  // ... existing fields ...

  // Email-related fields
  ccEmails        String[]  @default([]) @map("cc_emails")
  bccEmails       String[]  @default([]) @map("bcc_emails")
  hasAttachment   Boolean   @default(false) @map("has_attachment")
  attachmentUrl   String?   @map("attachment_url")
  attachmentName  String?   @map("attachment_name")
  calendarEventId String?   @map("calendar_event_id") // For MS Graph event tracking

  // ... existing relations ...
}
```

### 3.2 ICS Calendar File Generation

**File:** `src/lib/ics-generator.ts`

```typescript
export interface ICSEventOptions {
  uid: string;
  title: string;
  description: string;
  location?: string;
  startTime: Date;
  endTime: Date;
  organizerName: string;
  organizerEmail: string;
  attendees: Array<{ name?: string; email: string }>;
  meetingUrl?: string;
}

export function generateICSFile(options: ICSEventOptions): string {
  const formatDate = (date: Date): string => {
    return date.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  };

  const escapeText = (text: string): string => {
    return text.replace(/[,;\\]/g, "\\$&").replace(/\n/g, "\\n");
  };

  let ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Apex Talent ATS//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:REQUEST",
    "BEGIN:VEVENT",
    `UID:${options.uid}`,
    `DTSTAMP:${formatDate(new Date())}`,
    `DTSTART:${formatDate(options.startTime)}`,
    `DTEND:${formatDate(options.endTime)}`,
    `SUMMARY:${escapeText(options.title)}`,
    `DESCRIPTION:${escapeText(options.description)}`,
    `ORGANIZER;CN=${escapeText(options.organizerName)}:mailto:${options.organizerEmail}`,
  ];

  // Add attendees
  options.attendees.forEach((attendee) => {
    const cn = attendee.name ? `CN=${escapeText(attendee.name)};` : "";
    ics.push(`ATTENDEE;${cn}RSVP=TRUE;PARTSTAT=NEEDS-ACTION:mailto:${attendee.email}`);
  });

  // Add location or meeting URL
  if (options.meetingUrl) {
    ics.push(`LOCATION:${escapeText(options.meetingUrl)}`);
    ics.push(`URL:${options.meetingUrl}`);
    // Add X-MICROSOFT-SKYPE for Teams meetings
    ics.push(`X-MICROSOFT-SKYPETEAMSMEETINGURL:${options.meetingUrl}`);
  } else if (options.location) {
    ics.push(`LOCATION:${escapeText(options.location)}`);
  }

  // Add reminder (30 min before)
  ics.push("BEGIN:VALARM");
  ics.push("TRIGGER:-PT30M");
  ics.push("ACTION:DISPLAY");
  ics.push("DESCRIPTION:Interview Reminder");
  ics.push("END:VALARM");

  ics.push("END:VEVENT");
  ics.push("END:VCALENDAR");

  return ics.join("\r\n");
}
```

### 3.3 Update Interview API Route

**File:** `src/app/api/applications/[id]/interviews/route.ts`

```typescript
// Add to POST handler
import { generateICSFile } from "@/lib/ics-generator";

// After creating interview, generate ICS
const icsContent = generateICSFile({
  uid: `interview-${interview.id}@apextalent.com`,
  title: `Interview: ${application.candidate.fullName} - ${application.job.title}`,
  description: `Interview for ${application.job.title} position\n\nInterviewer: ${interviewer.fullName}${notes ? `\n\nNotes: ${notes}` : ""}`,
  location: type === "ONSITE" ? location : undefined,
  startTime: startDate,
  endTime: endDate,
  organizerName: interviewer.fullName,
  organizerEmail: interviewer.microsoftEmail || interviewer.email,
  attendees: [
    { name: application.candidate.fullName, email: application.candidate.email },
    ...ccEmails.map((email) => ({ email })),
  ],
  meetingUrl: meetingUrl || undefined,
});

// Convert to base64 for email attachment
const icsBase64 = Buffer.from(icsContent).toString("base64");

// Update email sending to include ICS attachment
await sendEmail(authUser.id, {
  to: application.candidate.email,
  cc: ccEmails,
  bcc: bccEmails,
  subject: `Interview Scheduled: ${application.job.title}`,
  htmlBody: emailContent,
  attachments: [
    {
      name: "interview-invite.ics",
      contentType: "text/calendar",
      contentBytes: icsBase64,
    },
    ...otherAttachments,
  ],
});
```

### 3.4 Update ScheduleInterviewModal Component

**File:** `src/app/(dashboard)/dashboard/jobs/[id]/applicants/[candidateId]/page.tsx`

```typescript
// Enhanced state
const [ccEmails, setCcEmails] = useState<string[]>([]);
const [bccEmails, setBccEmails] = useState<string[]>([]);
const [attachments, setAttachments] = useState<File[]>([]);

// Better time picker using HTML5 datetime-local
<input
  type="datetime-local"
  className="w-full px-3 py-2 border rounded-lg"
  value={scheduledDateTime}
  onChange={(e) => setScheduledDateTime(e.target.value)}
/>

// CC/BCC fields
<div className="space-y-4">
  <div>
    <label>CC (comma-separated emails)</label>
    <input
      type="text"
      placeholder="email1@example.com, email2@example.com"
      onChange={(e) => setCcEmails(e.target.value.split(",").map(s => s.trim()).filter(Boolean))}
    />
  </div>
  <div>
    <label>BCC (comma-separated emails)</label>
    <input
      type="text"
      placeholder="email1@example.com"
      onChange={(e) => setBccEmails(e.target.value.split(",").map(s => s.trim()).filter(Boolean))}
    />
  </div>
</div>

// Attachment upload
<div>
  <label>Attachments</label>
  <input
    type="file"
    multiple
    onChange={(e) => setAttachments(Array.from(e.target.files || []))}
  />
</div>
```

### 3.5 Enhanced Time Picker Component

**File:** `src/components/ui/datetime-picker.tsx`

```typescript
"use client";

import { useState, useRef, useEffect } from "react";
import { format, addDays, setHours, setMinutes, isBefore, startOfToday } from "date-fns";

interface DateTimePickerProps {
  value: Date | null;
  onChange: (date: Date) => void;
  minDate?: Date;
  className?: string;
}

export function DateTimePicker({ value, onChange, minDate, className }: DateTimePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Date>(value || new Date());
  const [selectedHour, setSelectedHour] = useState(value?.getHours() || 9);
  const [selectedMinute, setSelectedMinute] = useState(value?.getMinutes() || 0);

  const hours = Array.from({ length: 24 }, (_, i) => i);
  const minutes = [0, 15, 30, 45];

  // Quick date options
  const quickDates = [
    { label: "Today", date: new Date() },
    { label: "Tomorrow", date: addDays(new Date(), 1) },
    { label: "Next Week", date: addDays(new Date(), 7) },
  ];

  return (
    <div className={`relative ${className}`}>
      {/* Date selector */}
      <input
        type="date"
        value={format(selectedDate, "yyyy-MM-dd")}
        min={minDate ? format(minDate, "yyyy-MM-dd") : format(startOfToday(), "yyyy-MM-dd")}
        onChange={(e) => setSelectedDate(new Date(e.target.value))}
        className="w-full px-3 py-2 border rounded-lg"
      />

      {/* Time selector */}
      <div className="flex gap-2 mt-2">
        <select
          value={selectedHour}
          onChange={(e) => setSelectedHour(parseInt(e.target.value))}
          className="flex-1 px-3 py-2 border rounded-lg"
        >
          {hours.map((h) => (
            <option key={h} value={h}>
              {format(setHours(new Date(), h), "h:00 a")}
            </option>
          ))}
        </select>
        <select
          value={selectedMinute}
          onChange={(e) => setSelectedMinute(parseInt(e.target.value))}
          className="flex-1 px-3 py-2 border rounded-lg"
        >
          {minutes.map((m) => (
            <option key={m} value={m}>
              :{m.toString().padStart(2, "0")}
            </option>
          ))}
        </select>
      </div>

      {/* Quick select buttons */}
      <div className="flex gap-2 mt-2">
        {quickDates.map(({ label, date }) => (
          <button
            key={label}
            type="button"
            onClick={() => setSelectedDate(date)}
            className="px-3 py-1 text-sm bg-gray-100 rounded hover:bg-gray-200"
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
```

---

## Phase 4: Activity Tab Implementation

### 4.1 Activity Types to Track

| Activity | Action Name | Tracked Data |
|----------|-------------|--------------|
| Application Created | `APPLICATION_CREATED` | jobId, source, appliedViaPortal |
| Application Status Changed | `STATUS_CHANGED` | oldStatus, newStatus |
| Added to Pipeline | `ADDED_TO_PIPELINE` | pipelineStage |
| Email Sent | `EMAIL_SENT` | subject, templateType, recipient |
| Interview Scheduled | `INTERVIEW_SCHEDULED` | type, scheduledAt, interviewer |
| Interview Completed | `INTERVIEW_COMPLETED` | rating, feedback |
| Interview Cancelled | `INTERVIEW_CANCELLED` | reason |
| Note Added | `NOTE_ADDED` | noteId, isPrivate |
| AI Match Calculated | `AI_MATCH_CALCULATED` | score, label |
| Offer Created | `OFFER_CREATED` | salary, startDate |
| Offer Sent | `OFFER_SENT` | - |
| Offer Accepted | `OFFER_ACCEPTED` | - |
| Offer Declined | `OFFER_DECLINED` | - |
| Candidate Hired | `CANDIDATE_HIRED` | hiredAt |
| Rejection | `REJECTED` | stage, reason |
| Document Uploaded | `DOCUMENT_UPLOADED` | fileName, fileType |

### 4.2 Activity Timeline Component

**File:** `src/components/activity-timeline.tsx`

```typescript
"use client";

import { formatDistanceToNow, format } from "date-fns";
import {
  Mail, Calendar, FileText, UserCheck, UserX,
  MessageSquare, Briefcase, Star, Send, Upload,
  Clock, CheckCircle, XCircle
} from "lucide-react";

interface Activity {
  id: string;
  action: string;
  createdAt: string;
  user?: { id: string; fullName: string; avatarUrl?: string };
  metadata?: Record<string, any>;
}

const activityConfig: Record<string, { icon: any; color: string; label: string }> = {
  APPLICATION_CREATED: { icon: Briefcase, color: "bg-blue-500", label: "Application submitted" },
  STATUS_CHANGED: { icon: Clock, color: "bg-yellow-500", label: "Status changed" },
  ADDED_TO_PIPELINE: { icon: UserCheck, color: "bg-green-500", label: "Added to pipeline" },
  EMAIL_SENT: { icon: Mail, color: "bg-purple-500", label: "Email sent" },
  INTERVIEW_SCHEDULED: { icon: Calendar, color: "bg-indigo-500", label: "Interview scheduled" },
  INTERVIEW_COMPLETED: { icon: CheckCircle, color: "bg-green-500", label: "Interview completed" },
  INTERVIEW_CANCELLED: { icon: XCircle, color: "bg-red-500", label: "Interview cancelled" },
  NOTE_ADDED: { icon: MessageSquare, color: "bg-gray-500", label: "Note added" },
  AI_MATCH_CALCULATED: { icon: Star, color: "bg-amber-500", label: "AI match score calculated" },
  OFFER_CREATED: { icon: FileText, color: "bg-teal-500", label: "Offer created" },
  OFFER_SENT: { icon: Send, color: "bg-blue-500", label: "Offer sent" },
  OFFER_ACCEPTED: { icon: CheckCircle, color: "bg-green-500", label: "Offer accepted" },
  OFFER_DECLINED: { icon: XCircle, color: "bg-red-500", label: "Offer declined" },
  CANDIDATE_HIRED: { icon: UserCheck, color: "bg-green-600", label: "Candidate hired" },
  REJECTED: { icon: UserX, color: "bg-red-500", label: "Application rejected" },
  DOCUMENT_UPLOADED: { icon: Upload, color: "bg-gray-500", label: "Document uploaded" },
};

export function ActivityTimeline({ activities }: { activities: Activity[] }) {
  return (
    <div className="flow-root">
      <ul className="-mb-8">
        {activities.map((activity, index) => {
          const config = activityConfig[activity.action] || {
            icon: Clock,
            color: "bg-gray-400",
            label: activity.action.replace(/_/g, " "),
          };
          const Icon = config.icon;

          return (
            <li key={activity.id}>
              <div className="relative pb-8">
                {index !== activities.length - 1 && (
                  <span
                    className="absolute top-4 left-4 -ml-px h-full w-0.5 bg-gray-200"
                    aria-hidden="true"
                  />
                )}
                <div className="relative flex space-x-3">
                  <div>
                    <span className={`h-8 w-8 rounded-full ${config.color} flex items-center justify-center ring-8 ring-white`}>
                      <Icon className="h-4 w-4 text-white" />
                    </span>
                  </div>
                  <div className="flex min-w-0 flex-1 justify-between space-x-4 pt-1.5">
                    <div>
                      <p className="text-sm text-gray-900">
                        {config.label}
                        {activity.user && (
                          <span className="font-medium"> by {activity.user.fullName}</span>
                        )}
                      </p>
                      {/* Render metadata details */}
                      {activity.metadata && (
                        <p className="text-xs text-gray-500 mt-1">
                          {renderMetadata(activity.action, activity.metadata)}
                        </p>
                      )}
                    </div>
                    <div className="text-right text-sm whitespace-nowrap text-gray-500">
                      <time dateTime={activity.createdAt}>
                        {formatDistanceToNow(new Date(activity.createdAt), { addSuffix: true })}
                      </time>
                    </div>
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function renderMetadata(action: string, metadata: Record<string, any>): string {
  switch (action) {
    case "STATUS_CHANGED":
      return `${metadata.oldStatus} → ${metadata.newStatus}`;
    case "EMAIL_SENT":
      return metadata.subject || "";
    case "INTERVIEW_SCHEDULED":
      return `${metadata.type} interview with ${metadata.interviewer}`;
    case "AI_MATCH_CALCULATED":
      return `Score: ${metadata.score}/5 (${metadata.label})`;
    case "OFFER_CREATED":
      return metadata.salary ? `Salary: ${metadata.currency || "GBP"} ${metadata.salary}` : "";
    default:
      return "";
  }
}
```

### 4.3 Add Activity Tab to Applicant Page

```typescript
// In the tabs array
{
  id: "activity",
  label: "Activity",
  icon: Clock,
  count: activities.length,
}

// Tab content
{activeTab === "activity" && (
  <div className="p-6">
    <h3 className="text-lg font-semibold mb-4">Activity Timeline</h3>
    {activities.length > 0 ? (
      <ActivityTimeline activities={activities} />
    ) : (
      <p className="text-gray-500 text-center py-8">No activity recorded yet</p>
    )}
  </div>
)}
```

### 4.4 Ensure Activity Logging Across All Actions

Each API endpoint should log activities:

```typescript
// Helper function
import prisma from "@/lib/db";

export async function logActivity(params: {
  applicationId: string;
  action: string;
  userId?: string;
  metadata?: Record<string, any>;
}) {
  await prisma.activity.create({
    data: {
      entityType: "application",
      entityId: params.applicationId,
      applicationId: params.applicationId,
      action: params.action,
      userId: params.userId,
      metadata: params.metadata || {},
    },
  });
}
```

---

## Phase 5: Visibility & Permissions

### Current State
- Notes have `isPrivate` field
- Other data (emails, interviews, activity) has no privacy controls

### Implementation

#### 5.1 All Users Can View
- Communication tab (email logs) - visible to all team members
- Interviews tab - visible to all team members
- Activity tab - visible to all team members
- Notes - only non-private notes visible to all (private notes only to creator)

#### 5.2 No Schema Changes Needed
The current schema already supports this:
- `Activity` links to `userId` to show who performed action
- `EmailLog` links to `sentById`
- `Interview` links to `interviewerId`
- `Note` has `isPrivate` field for filtering

#### 5.3 API Already Returns All Data
The `GET /api/jobs/[id]/applicants/[candidateId]` route already returns:
- All interviews for the application
- All notes (including private - may need to filter)
- All email logs
- All activities

---

## Implementation Order

1. **Phase 1**: Auto-email on application (2-3 hours)
   - Create email template
   - Add email service function
   - Modify careers/apply route

2. **Phase 2**: Enhanced email templates (3-4 hours)
   - Update EmailTemplateType enum
   - Create template content
   - Update SendEmailModal with template fields
   - Create Offer Letter modal with all fields

3. **Phase 3**: Interview enhancements (4-5 hours)
   - Add CC/BCC/attachment fields to schema
   - Run Prisma migration
   - Implement ICS file generator
   - Update interview API to send ICS
   - Enhance ScheduleInterviewModal UI
   - Implement better time picker

4. **Phase 4**: Activity tab (2-3 hours)
   - Create ActivityTimeline component
   - Add Activity tab to page
   - Ensure all actions log activities

5. **Phase 5**: Visibility validation (1 hour)
   - Filter private notes in API
   - Test all data visible to team

---

## Files to Create/Modify

### New Files
- `src/lib/email-templates.ts` - Email template content
- `src/lib/email-service.ts` - Email sending utilities
- `src/lib/ics-generator.ts` - ICS calendar file generation
- `src/lib/activity-logger.ts` - Activity logging helper
- `src/components/ui/datetime-picker.tsx` - Enhanced date/time picker
- `src/components/activity-timeline.tsx` - Activity timeline component

### Modified Files
- `src/app/api/careers/apply/route.ts` - Add confirmation email
- `src/app/api/applications/[id]/interviews/route.ts` - Add CC/BCC/ICS
- `src/app/api/applications/[id]/emails/route.ts` - Add template support
- `src/app/(dashboard)/dashboard/jobs/[id]/applicants/[candidateId]/page.tsx` - Update modals & add Activity tab
- `packages/database/prisma/schema.prisma` - Add Interview fields
- `src/lib/microsoft-graph.ts` - Update email attachment handling

---

## Testing Checklist

- [ ] Candidate receives confirmation email when applying via portal
- [ ] Send email modal shows all template options
- [ ] Offer Letter template collects all required fields
- [ ] Offer Letter email is formatted correctly
- [ ] Interview scheduling includes CC/BCC fields
- [ ] Interview email includes ICS attachment
- [ ] ICS file opens correctly in Outlook/Google Calendar
- [ ] Activity tab shows full timeline
- [ ] All team members can see communication history
- [ ] All team members can see interview history
- [ ] Private notes only visible to creator
