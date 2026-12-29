import type { ClassroomOverview } from '../domain/classroom.repository.js';
import type { ClassroomStudent } from '../domain/enrollment.repository.js';
import type { ClassroomDto, ClassroomStudentDto } from './classrooms.dto.js';

export function toClassroomDto(classroom: ClassroomOverview): ClassroomDto {
  return { ...classroom, createdAt: classroom.createdAt.toISOString() };
}

export function toStudentDto(student: ClassroomStudent): ClassroomStudentDto {
  return { ...student, enrolledAt: student.enrolledAt.toISOString() };
}

type Dated<T> = Omit<T, 'createdAt' | 'resolvedAt'> & {
  createdAt: string;
  resolvedAt: string | null;
};

export function toRequestDto<
  T extends { createdAt: Date; resolvedAt: Date | null },
>(request: T): Dated<T> {
  return {
    ...request,
    createdAt: request.createdAt.toISOString(),
    resolvedAt: request.resolvedAt?.toISOString() ?? null,
  };
}
