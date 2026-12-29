import type { PageRequest } from '../../../shared/domain/page.js';
import type {
  ClassroomRequest,
  ClassroomRequestStatus,
  ClassroomRequestType,
} from './classroom-request.js';

export const CLASSROOM_REQUEST_REPOSITORY = Symbol(
  'CLASSROOM_REQUEST_REPOSITORY',
);

type RequestSummary = Omit<ClassroomRequest, 'userId' | 'classroomId'>;

/** What the reviewer sees: who asks, without email, phone or birth date. */
export interface RequestForReview extends RequestSummary {
  person: { userCode: string; firstName: string; lastName: string | null };
}

export interface MyRequest extends RequestSummary {
  classroom: { id: string; name: string };
  institution: { id: string; name: string };
}

export interface ClassroomRequestRepository {
  create(
    request: Pick<
      ClassroomRequest,
      'classroomId' | 'userId' | 'type' | 'message'
    >,
  ): Promise<ClassroomRequest>;
  findById(id: string): Promise<ClassroomRequest | null>;
  hasPending(
    classroomId: string,
    userId: string,
    type: ClassroomRequestType,
  ): Promise<boolean>;
  /** False when it was no longer pending: only one answer can win. */
  resolve(
    id: string,
    status: Exclude<ClassroomRequestStatus, ClassroomRequestStatus.Pending>,
    resolvedBy: string,
    at: Date,
  ): Promise<boolean>;
  /** Returns how many there were. */
  cancelPendingOfClassroom(
    classroomId: string,
    cancelledBy: string,
    at: Date,
  ): Promise<number>;
  cancelPendingLeave(
    classroomId: string,
    userId: string,
    cancelledBy: string,
    at: Date,
  ): Promise<void>;
  getForReview(id: string): Promise<RequestForReview | null>;
  /** Oldest first: they waited longer. */
  searchOfClassroom(
    classroomId: string,
    status: ClassroomRequestStatus | undefined,
    page: PageRequest,
  ): Promise<{ items: RequestForReview[]; total: number }>;
  getMine(id: string): Promise<MyRequest | null>;
  /** Newest first, without those of deleted institutions. */
  searchOfUser(
    userId: string,
    page: PageRequest,
  ): Promise<{ items: MyRequest[]; total: number }>;
}
