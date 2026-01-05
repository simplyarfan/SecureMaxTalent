import { NextResponse } from "next/server";
import prisma from "@/lib/db";

// GET /api/employees/[id]/onboarding-tasks - Get employee's onboarding tasks
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const tasks = await prisma.onboardingTask.findMany({
      where: { employeeId: id },
      orderBy: { order: "asc" },
    });

    return NextResponse.json({
      success: true,
      data: tasks,
    });
  } catch (error) {
    console.error("Error fetching onboarding tasks:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch onboarding tasks" },
      { status: 500 }
    );
  }
}

// POST /api/employees/[id]/onboarding-tasks - Add onboarding task
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { title, description, type, dueDate, isRequired, order } = body;

    if (!title) {
      return NextResponse.json(
        { success: false, error: "Task title is required" },
        { status: 400 }
      );
    }

    // Verify employee exists
    const employee = await prisma.employee.findUnique({
      where: { id },
    });

    if (!employee) {
      return NextResponse.json(
        { success: false, error: "Employee not found" },
        { status: 404 }
      );
    }

    // Get next order if not specified
    let taskOrder = order;
    if (taskOrder === undefined) {
      const lastTask = await prisma.onboardingTask.findFirst({
        where: { employeeId: id },
        orderBy: { order: "desc" },
      });
      taskOrder = (lastTask?.order || 0) + 1;
    }

    const task = await prisma.onboardingTask.create({
      data: {
        employeeId: id,
        title,
        description,
        type: type || "CUSTOM",
        dueDate: dueDate ? new Date(dueDate) : undefined,
        isRequired: isRequired !== false,
        order: taskOrder,
      },
    });

    return NextResponse.json({
      success: true,
      data: task,
    });
  } catch (error) {
    console.error("Error creating onboarding task:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create onboarding task" },
      { status: 500 }
    );
  }
}
