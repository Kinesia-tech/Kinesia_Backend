import type { Classroom } from '../domain/classroom.js';
import type { ClassroomRequest } from '../domain/classroom-request.js';
import type { Enrollment } from '../domain/enrollment.js';
import type { ClassroomEnrollmentOrmEntity } from './classroom-enrollment.orm-entity.js';
import type { ClassroomRequestOrmEntity } from './classroom-request.orm-entity.js';
import type { ClassroomOrmEntity } from './classroom.orm-entity.js';

export function toClassroom(row: ClassroomOrmEntity): Classroom {
  return {
    id: row.id,
    institutionId: row.institutionId,
    code: row.code,
    name: row.name,
    description: row.description,
    status: row.status,
    createdBy: row.createdBy,
    createdAt: row.createdAt,
  };
}

export function toEnrollment(row: ClassroomEnrollmentOrmEntity): Enrollment {
  return {
    id: row.id,
    classroomId: row.classroomId,
    membershipId: row.membershipId,
    institutionId: row.institutionId,
    status: row.status,
    enrolledAt: row.enrolledAt,
    endedAt: row.endedAt,
  };
}

export function toRequest(row: ClassroomRequestOrmEntity): ClassroomRequest {
  return {
    id: row.id,
    classroomId: row.classroomId,
    userId: row.userId,
    type: row.type,
    status: row.status,
    message: row.message,
    createdAt: row.createdAt,
    resolvedAt: row.resolvedAt,
  };
}
