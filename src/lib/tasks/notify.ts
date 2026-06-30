import { formatFullName } from "@/lib/employees/types";
import { env } from "@/lib/env";
import { queueEmail } from "@/lib/notifications/email";
import { queueNotification } from "@/lib/notifications/inapp";
import { queueRolePush, queueUserPush } from "@/lib/push/notify-user";
import { prisma } from "@/lib/prisma";
import type { TaskRecord } from "@/lib/tasks/types";
import { TASK_PRIORITY_LABELS } from "@/lib/tasks/types";

export async function notifyTaskAssigned(
  tenantId: string,
  task: TaskRecord
): Promise<void> {
  const assignee = await prisma.employee.findFirst({
    where: { id: task.assigneeId, tenantId, isActive: true },
    select: {
      userId: true,
      firstName: true,
      lastName: true,
      email: true,
    },
  });

  if (!assignee) return;

  const name = formatFullName(assignee.firstName, assignee.lastName);
  const priorityLabel = TASK_PRIORITY_LABELS[task.priority];
  const dueLine = task.dueDate ? ` Due ${task.dueDate}.` : "";
  const tasksUrl = `${env.app.url}/dashboard/tasks`;

  if (assignee.email) {
    queueEmail({
      to: assignee.email,
      subject: "New task assigned — OLOG Logistics",
      text: [
        `Hi ${name},`,
        "",
        `You have been assigned a new task: ${task.title}`,
        `Priority: ${priorityLabel}${dueLine}`,
        task.description ? `Details: ${task.description}` : "",
        "",
        `View tasks: ${tasksUrl}`,
        "",
        "— OLOG Logistics",
      ]
        .filter(Boolean)
        .join("\n"),
      html: `
        <p>Hi ${name},</p>
        <p>You have been assigned a new task: <strong>${task.title}</strong></p>
        <p>Priority: <strong>${priorityLabel}</strong>${dueLine ? `<br/>Due: <strong>${task.dueDate}</strong>` : ""}</p>
        ${task.description ? `<p>${task.description}</p>` : ""}
        <p><a href="${tasksUrl}">View your tasks</a></p>
        <p>— OLOG Logistics</p>
      `,
    });
  }

  if (!assignee.userId) return;

  queueNotification({
    tenantId,
    audience: "USER",
    userId: assignee.userId,
    title: "New task assigned",
    message: `${task.title} (${priorityLabel} priority).${dueLine}`,
    href: "/dashboard/tasks",
  });

  queueUserPush({
    tenantId,
    userId: assignee.userId,
    title: "New task assigned",
    body: task.title,
    data: { screen: "Tasks" },
  });
}

export async function notifyTaskCompleted(
  tenantId: string,
  task: TaskRecord
): Promise<void> {
  const assigneeName = formatFullName(
    task.assignee.firstName,
    task.assignee.lastName
  );

  queueNotification({
    tenantId,
    audience: "ROLE",
    role: "SUPERVISOR",
    title: "Task completed",
    message: `${assigneeName} completed: ${task.title}`,
    href: "/dashboard/tasks",
  });

  queueNotification({
    tenantId,
    audience: "ROLE",
    role: "COMPANY_ADMIN",
    title: "Task completed",
    message: `${assigneeName} completed: ${task.title}`,
    href: "/dashboard/tasks",
  });

  queueRolePush({
    tenantId,
    roles: ["SUPERVISOR", "COMPANY_ADMIN"],
    title: "Task completed",
    body: `${assigneeName} completed: ${task.title}`,
    data: { screen: "Tasks" },
  });
}
