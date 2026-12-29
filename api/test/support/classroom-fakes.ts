import { randomUUID } from 'node:crypto';
import type { ClassroomLinks } from '../../src/modules/classrooms/domain/classroom-links.port.js';
import {
  type ClassroomRequest,
  ClassroomRequestStatus,
  ClassroomRequestType,
} from '../../src/modules/classrooms/domain/classroom-request.js';
import type { ClassroomRequestRepository } from '../../src/modules/classrooms/domain/classroom-request.repository.js';
import {
  type Classroom,
  ClassroomStatus,
} from '../../src/modules/classrooms/domain/classroom.js';
import type {
  ClassroomOverview,
  ClassroomRepository,
} from '../../src/modules/classrooms/domain/classroom.repository.js';
import {
  type Enrollment,
  EnrollmentStatus,
} from '../../src/modules/classrooms/domain/enrollment.js';
import type { EnrollmentRepository } from '../../src/modules/classrooms/domain/enrollment.repository.js';

type Teaching = { classroomId: string; membershipId: string; active: boolean };
const copy = <T>(row: T | undefined) =>
  Promise.resolve(row ? { ...row } : null);
const { Pending, Cancelled } = ClassroomRequestStatus;

/** In-memory classrooms. The joined reads are tested against PostgreSQL. */
export function createClassroomFakes() {
  const db = {
    classrooms: [] as Classroom[],
    teachings: [] as Teaching[],
    enrollments: [] as Enrollment[],
    requests: [] as ClassroomRequest[],
  };
  const isActive = (row: Enrollment) => row.status === EnrollmentStatus.Active;
  const cancel = (test: (row: ClassroomRequest) => boolean, at: Date) => {
    const rows = db.requests.filter(
      (row) => row.status === Pending && test(row),
    );
    for (const row of rows) {
      Object.assign(row, { status: Cancelled, resolvedAt: at });
    }
    return rows.length;
  };
  const overview = (row: Classroom): ClassroomOverview => ({
    ...row,
    teachers: db.teachings
      .filter((item) => item.active && item.classroomId === row.id)
      .map(({ membershipId }) => ({
        membershipId,
        userCode: 'KIN-AAAAAA',
        firstName: 'Ana',
        lastName: null,
      })),
    studentCount: db.enrollments.filter(
      (item) => item.classroomId === row.id && isActive(item),
    ).length,
    pendingRequestCount: db.requests.filter(
      (item) => item.classroomId === row.id && item.status === Pending,
    ).length,
  });

  const classrooms: ClassroomRepository = {
    create: (input) => {
      const row: Classroom = {
        id: randomUUID(),
        ...input,
        status: ClassroomStatus.Active,
        createdAt: new Date(),
      };
      db.classrooms.push(row);
      return Promise.resolve({ ...row });
    },
    findById: (id) => copy(db.classrooms.find((row) => row.id === id)),
    findByCode: (code) => copy(db.classrooms.find((row) => row.code === code)),
    update: (id, changes) => {
      const row = db.classrooms.find((item) => item.id === id);
      const present = Object.entries(changes).filter(
        ([, value]) => value !== undefined,
      );
      if (row) Object.assign(row, Object.fromEntries(present));
      return Promise.resolve();
    },
    archive: (id) => {
      for (const row of db.classrooms) {
        if (row.id === id) row.status = ClassroomStatus.Archived;
      }
      return Promise.resolve();
    },
    getOverview: (id) => {
      const row = db.classrooms.find((item) => item.id === id);
      return Promise.resolve(row ? overview(row) : null);
    },
    search: ({ institutionId, teacherMembershipId }) => {
      const items = db.classrooms
        .filter((row) => row.institutionId === institutionId)
        .map(overview)
        .filter(
          (row) =>
            !teacherMembershipId ||
            row.teachers.some(
              (teacher) => teacher.membershipId === teacherMembershipId,
            ),
        );
      return Promise.resolve({ items, total: items.length });
    },
    listOfUser: () => Promise.resolve([]),
    listTeacherIds: (classroomId) =>
      Promise.resolve(
        db.teachings
          .filter((row) => row.active && row.classroomId === classroomId)
          .map((row) => row.membershipId),
      ),
    assignTeacher: ({ id }, membershipId) => {
      db.teachings.push({ classroomId: id, membershipId, active: true });
      return Promise.resolve();
    },
    removeTeacher: (classroomId, membershipId) => {
      for (const row of db.teachings) {
        if (
          row.classroomId === classroomId &&
          row.membershipId === membershipId
        ) {
          row.active = false;
        }
      }
      return Promise.resolve();
    },
  };

  const enrollments: EnrollmentRepository = {
    find: (classroomId, membershipId) =>
      copy(
        db.enrollments.find(
          (row) =>
            row.classroomId === classroomId &&
            row.membershipId === membershipId,
        ),
      ),
    findActiveById: (classroomId, id) =>
      copy(
        db.enrollments.find(
          (row) =>
            row.classroomId === classroomId && row.id === id && isActive(row),
        ),
      ),
    countActiveOfClassroom: (classroomId) =>
      Promise.resolve(
        db.enrollments.filter(
          (row) => row.classroomId === classroomId && isActive(row),
        ).length,
      ),
    countActiveOfMembership: (membershipId) =>
      Promise.resolve(
        db.enrollments.filter(
          (row) => row.membershipId === membershipId && isActive(row),
        ).length,
      ),
    create: ({ id, institutionId }, membershipId, enrolledAt) => {
      const row: Enrollment = {
        id: randomUUID(),
        classroomId: id,
        membershipId,
        institutionId,
        status: EnrollmentStatus.Active,
        enrolledAt,
        endedAt: null,
      };
      db.enrollments.push(row);
      return Promise.resolve({ ...row });
    },
    reactivate: (id, enrolledAt) => {
      const row = db.enrollments.find((item) => item.id === id);
      if (row) {
        Object.assign(row, {
          status: EnrollmentStatus.Active,
          enrolledAt,
          endedAt: null,
        });
      }
      return Promise.resolve();
    },
    end: (id, endedAt) => {
      const row = db.enrollments.find((item) => item.id === id);
      if (row) {
        Object.assign(row, { status: EnrollmentStatus.Removed, endedAt });
      }
      return Promise.resolve();
    },
    searchStudents: () => Promise.resolve({ items: [], total: 0 }),
  };

  const requests: ClassroomRequestRepository = {
    create: (input) => {
      const row: ClassroomRequest = {
        id: randomUUID(),
        ...input,
        status: Pending,
        createdAt: new Date(),
        resolvedAt: null,
      };
      db.requests.push(row);
      return Promise.resolve({ ...row });
    },
    findById: (id) => copy(db.requests.find((row) => row.id === id)),
    hasPending: (classroomId, userId, type) =>
      Promise.resolve(
        db.requests.some(
          (row) =>
            row.classroomId === classroomId &&
            row.userId === userId &&
            row.type === type &&
            row.status === Pending,
        ),
      ),
    resolve: (id, status, _by, at) => {
      const row = db.requests.find(
        (item) => item.id === id && item.status === Pending,
      );
      if (row) Object.assign(row, { status, resolvedAt: at });
      return Promise.resolve(row !== undefined);
    },
    cancelPendingOfClassroom: (classroomId, _by, at) =>
      Promise.resolve(cancel((row) => row.classroomId === classroomId, at)),
    cancelPendingLeave: (classroomId, userId, _by, at) => {
      cancel(
        (row) =>
          row.classroomId === classroomId &&
          row.userId === userId &&
          row.type === ClassroomRequestType.Leave,
        at,
      );
      return Promise.resolve();
    },
    getForReview: (id) => {
      const row = db.requests.find((item) => item.id === id);
      const person = {
        userCode: 'KIN-AAAAAA',
        firstName: 'Ana',
        lastName: null,
      };
      return Promise.resolve(row ? { ...row, person } : null);
    },
    searchOfClassroom: () => Promise.resolve({ items: [], total: 0 }),
    getMine: (id) => {
      const row = db.requests.find((item) => item.id === id);
      const reference = { id: 'id', name: 'Nombre' };
      return Promise.resolve(
        row ? { ...row, classroom: reference, institution: reference } : null,
      );
    },
    searchOfUser: () => Promise.resolve({ items: [], total: 0 }),
  };

  const links: ClassroomLinks = {
    endAllOfMembership: (membershipId, at) => {
      const taught = db.teachings.filter(
        (row) => row.active && row.membershipId === membershipId,
      );
      const studied = db.enrollments.filter(
        (row) => isActive(row) && row.membershipId === membershipId,
      );
      for (const row of taught) row.active = false;
      for (const row of studied) {
        Object.assign(row, { status: EnrollmentStatus.Removed, endedAt: at });
      }
      return Promise.resolve({
        taught: taught.map((row) => row.classroomId),
        studied: studied.map((row) => row.classroomId),
      });
    },
    cancelPendingRequests: ({ userId, institutionId, type }, _by, at) => {
      cancel(
        (row) =>
          row.userId === userId &&
          (!type || row.type === type) &&
          (!institutionId ||
            db.classrooms.some(
              (item) =>
                item.id === row.classroomId &&
                item.institutionId === institutionId,
            )),
        at,
      );
      return Promise.resolve();
    },
  };
  return { db, classrooms, enrollments, requests, links };
}
