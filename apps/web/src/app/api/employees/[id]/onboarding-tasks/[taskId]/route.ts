import { NextResponse } from "next/server";
import prisma from "@/lib/db";

// PATCH /api/employees/[id]/onboarding-tasks/[taskId] - Update onboarding task
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; taskId: string }> }
) {
  try {
    const { id: employeeId, taskId } = await params;
    const body = await request.json();
    const { title, description, status, completedAt, assignedTo, notes } = body;

    // Verify task belongs to employee
    const task = await prisma.onboardingTask.findFirst({
      where: {
        id: taskId,
        employeeId,
      },
    });

    if (!task) {
      return NextResponse.json(
        { success: false, error: "Task not found" },
        { status: 404 }
      );
    }

    // Update task
    const updatedTask = await prisma.onboardingTask.update({
      where: { id: taskId },
      data: {
        ...(title !== undefined && { title }),
        ...(description !== undefined && { description }),
        ...(completedAt !== undefined && { completedAt: completedAt ? new Date(completedAt) : null }),
      },
    });

    // Recalculate onboarding progress
    const allTasks = await prisma.onboardingTask.findMany({
      where: { employeeId },
    });

    const completedTasks = allTasks.filter((t) => t.completedAt !== null);
    const progress = allTasks.length > 0
      ? Math.round((completedTasks.length / allTasks.length) * 100)
      : 0;

    // Determine onboarding status
    let onboardingStatus: "PENDING" | "IN_PROGRESS" | "COMPLETED" = "PENDING";
    if (progress === 100) {
      onboardingStatus = "COMPLETED";
    } else if (progress > 0) {
      onboardingStatus = "IN_PROGRESS";
    }

    // Update employee progress
    await prisma.employee.update({
      where: { id: employeeId },
      data: {
        onboardingProgress: progress,
        onboardingStatus,
      },
    });

    return NextResponse.json({
      success: true,
      data: updatedTask,
      progress,
    });
  } catch (error) {
    console.error("Error updating onboarding task:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update task" },
      { status: 500 }
    );
  }
}

// DELETE /api/employees/[id]/onboarding-tasks/[taskId] - Delete onboarding task
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; taskId: string }> }
) {
  try {
    const { id: employeeId, taskId } = await params;

    // Verify task belongs to employee
    const task = await prisma.onboardingTask.findFirst({
      where: {
        id: taskId,
        employeeId,
      },
    });

    if (!task) {
      return NextResponse.json(
        { success: false, error: "Task not found" },
        { status: 404 }
      );
    }

    // Delete task
    await prisma.onboardingTask.delete({
      where: { id: taskId },
    });

    // Recalculate progress
    const remainingTasks = await prisma.onboardingTask.findMany({
      where: { employeeId },
    });

    const completedTasks = remainingTasks.filter((t) => t.completedAt !== null);
    const progress = remainingTasks.length > 0
      ? Math.round((completedTasks.length / remainingTasks.length) * 100)
      : 0;

    await prisma.employee.update({
      where: { id: employeeId },
      data: {
        onboardingProgress: progress,
        onboardingStatus: progress === 100 ? "COMPLETED" : progress > 0 ? "IN_PROGRESS" : "PENDING",
      },
    });

    return NextResponse.json({
      success: true,
      message: "Task deleted",
    });
  } catch (error) {
    console.error("Error deleting onboarding task:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete task" },
      { status: 500 }
    );
  }
}
