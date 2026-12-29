import type { PageRequest } from '../../../shared/domain/page.js';
import type {
  Classroom,
  ClassroomChanges,
  ClassroomStatus,
  NewClassroom,
} from './classroom.js';

export const CLASSROOM_REPOSITORY = Symbol('CLASSROOM_REPOSITORY');

export interface ClassroomFilters {
  institutionId: string;
  /** Only the ones this membership teaches now. */
  teacherMembershipId?: string | undefined;
  status?: ClassroomStatus | undefined;
  /** Part of the name or the code. */
  search?: string | undefined;
}

export interface ClassroomTeacher {
  membershipId: string;
  userCode: string;
  firstName: string;
  lastName: string | null;
}

/** What its teachers and its institution see. */
export interface ClassroomOverview extends Omit<Classroom, 'createdBy'> {
  teachers: ClassroomTeacher[];
  studentCount: number;
  pendingRequestCount: number;
}

/** A classroom where a person teaches or studies. */
export interface MyClassroom {
  id: string;
  name: string;
  description: string | null;
  role: 'TEACHER' | 'STUDENT';
  /** Only for teachers, who share it. */
  code: string | null;
  institution: { id: string; name: string };
  teachers: Pick<ClassroomTeacher, 'firstName' | 'lastName'>[];
  /** The person asked to leave and still waits for the answer. */
  leaveRequested: boolean;
}

export interface ClassroomRepository {
  /** Throws PublicCodeTakenError on a duplicate code. */
  create(classroom: NewClassroom): Promise<Classroom>;
  findById(id: string): Promise<Classroom | null>;
  /** Exactly as stored: CLS- and capital letters. */
  findByCode(code: string): Promise<Classroom | null>;
  /** Absent fields keep their value. */
  update(id: string, changes: ClassroomChanges): Promise<void>;
  archive(id: string): Promise<void>;
  getOverview(id: string): Promise<ClassroomOverview | null>;
  /** Newest first. */
  search(
    filters: ClassroomFilters,
    page: PageRequest,
  ): Promise<{ items: ClassroomOverview[]; total: number }>;
  /** Active ones, in active institutions. */
  listOfUser(userId: string): Promise<MyClassroom[]>;

  /** Memberships that teach it now. */
  listTeacherIds(classroomId: string): Promise<string[]>;
  assignTeacher(
    classroom: Pick<Classroom, 'id' | 'institutionId'>,
    membershipId: string,
    at: Date,
  ): Promise<void>;
  removeTeacher(
    classroomId: string,
    membershipId: string,
    at: Date,
  ): Promise<void>;
}
