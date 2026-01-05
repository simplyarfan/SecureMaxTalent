import { NextResponse } from "next/server";
import prisma from "@/lib/db";

// GET /api/employees/[id] - Get single employee details
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const employee = await prisma.employee.findUnique({
      where: { id },
      include: {
        candidate: {
          select: {
            id: true,
            fullName: true,
            email: true,
            resumeUrl: true,
            linkedinUrl: true,
          },
        },
        manager: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        onboardingTasks: {
          orderBy: { order: "asc" },
        },
      },
    });

    if (!employee) {
      return NextResponse.json(
        { success: false, error: "Employee not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: employee,
    });
  } catch (error) {
    console.error("Error fetching employee:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch employee" },
      { status: 500 }
    );
  }
}

// PATCH /api/employees/[id] - Update employee details
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    const {
      fullName,
      email,
      phone,
      jobTitle,
      department,
      location,
      startDate,
      managerId,
      status,
      onboardingStatus,
      // Saudi-specific fields
      nationality,
      iqamaNumber,
      iqamaExpiry,
      iqamaTransferable,
      passportNumber,
      passportExpiry,
      dateOfBirth,
      numberOfDependents,
      bankName,
      bankAccountNumber,
      bankIban,
      emergencyContactName,
      emergencyContactPhone,
      emergencyContactRelation,
    } = body;

    // Check if employee exists
    const existingEmployee = await prisma.employee.findUnique({
      where: { id },
    });

    if (!existingEmployee) {
      return NextResponse.json(
        { success: false, error: "Employee not found" },
        { status: 404 }
      );
    }

    // Update employee
    const employee = await prisma.employee.update({
      where: { id },
      data: {
        ...(fullName !== undefined && { fullName }),
        ...(email !== undefined && { email }),
        ...(phone !== undefined && { phone }),
        ...(jobTitle !== undefined && { jobTitle }),
        ...(department !== undefined && { department }),
        ...(location !== undefined && { location }),
        ...(startDate !== undefined && { startDate: startDate ? new Date(startDate) : null }),
        ...(managerId !== undefined && { managerId }),
        ...(status !== undefined && { status }),
        ...(onboardingStatus !== undefined && { onboardingStatus }),
        // Saudi-specific fields
        ...(nationality !== undefined && { nationality }),
        ...(iqamaNumber !== undefined && { iqamaNumber }),
        ...(iqamaExpiry !== undefined && { iqamaExpiry: iqamaExpiry ? new Date(iqamaExpiry) : null }),
        ...(iqamaTransferable !== undefined && { iqamaTransferable }),
        ...(passportNumber !== undefined && { passportNumber }),
        ...(passportExpiry !== undefined && { passportExpiry: passportExpiry ? new Date(passportExpiry) : null }),
        ...(dateOfBirth !== undefined && { dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : null }),
        ...(numberOfDependents !== undefined && { numberOfDependents }),
        ...(bankName !== undefined && { bankName }),
        ...(bankAccountNumber !== undefined && { bankAccountNumber }),
        ...(bankIban !== undefined && { bankIban }),
        ...(emergencyContactName !== undefined && { emergencyContactName }),
        ...(emergencyContactPhone !== undefined && { emergencyContactPhone }),
        ...(emergencyContactRelation !== undefined && { emergencyContactRelation }),
      },
    });

    return NextResponse.json({
      success: true,
      data: employee,
    });
  } catch (error) {
    console.error("Error updating employee:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update employee" },
      { status: 500 }
    );
  }
}
