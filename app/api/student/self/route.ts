import { NextResponse } from "next/server";
import { readStudentSession } from "@/lib/auth";

export async function GET() {
  const student = await readStudentSession();
  if (!student) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ id: student.id });
}