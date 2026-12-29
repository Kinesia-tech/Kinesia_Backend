import type { Repository } from 'typeorm';
import { type PageRequest, toOffset } from '../../../shared/domain/page.js';
import { insertRow } from '../../../shared/infrastructure/insert-row.js';
import type { TypeormUnitOfWork } from '../../../shared/infrastructure/typeorm-unit-of-work.js';
import {
  type ClassroomRequest,
  ClassroomRequestStatus,
  ClassroomRequestType,
} from '../domain/classroom-request.js';
import type {
  ClassroomRequestRepository,
  MyRequest,
  RequestForReview,
} from '../domain/classroom-request.repository.js';
import { ClassroomRequestOrmEntity } from './classroom-request.orm-entity.js';
import { toRequest } from './classroom.mappers.js';

const { Pending, Cancelled } = ClassroomRequestStatus;

const SUMMARY = `
  SELECT r.id, r.type, r.status, r.message, r.created_at AS "createdAt",
    r.resolved_at AS "resolvedAt"`;
const REVIEW = `${SUMMARY},
    json_build_object('userCode', u.user_code, 'firstName', u.first_name,
      'lastName', u.last_name) AS person
  FROM classroom_requests r JOIN users u ON u.id = r.user_id`;
const MINE = `${SUMMARY},
    json_build_object('id', c.id, 'name', c.name) AS classroom,
    json_build_object('id', i.id, 'name', i.name) AS institution`;
const MINE_FROM = `
  FROM classroom_requests r
  JOIN classrooms c ON c.id = r.classroom_id
  JOIN institutions i ON i.id = c.institution_id AND i.status <> 'DELETED'`;

// Tables of other modules are read by name (DEC-67).
export class TypeormClassroomRequestRepository implements ClassroomRequestRepository {
  constructor(private readonly unitOfWork: TypeormUnitOfWork) {}

  private get rows(): Repository<ClassroomRequestOrmEntity> {
    return this.unitOfWork.manager.getRepository(ClassroomRequestOrmEntity);
  }

  private query<T>(sql: string, values: unknown[]): Promise<T[]> {
    return this.unitOfWork.manager.query(sql, values);
  }

  async create(
    request: Pick<
      ClassroomRequest,
      'classroomId' | 'userId' | 'type' | 'message'
    >,
  ): Promise<ClassroomRequest> {
    return toRequest(await insertRow(this.rows, request));
  }

  async findById(id: string): Promise<ClassroomRequest | null> {
    const row = await this.rows.findOneBy({ id });
    return row && toRequest(row);
  }

  hasPending(
    classroomId: string,
    userId: string,
    type: ClassroomRequestType,
  ): Promise<boolean> {
    return this.rows.existsBy({ classroomId, userId, type, status: Pending });
  }

  async resolve(
    id: string,
    status: Exclude<ClassroomRequestStatus, ClassroomRequestStatus.Pending>,
    resolvedBy: string,
    at: Date,
  ): Promise<boolean> {
    const { affected } = await this.rows.update(
      { id, status: Pending },
      { status, resolvedBy, resolvedAt: at },
    );
    return affected === 1;
  }

  async cancelPendingOfClassroom(
    classroomId: string,
    cancelledBy: string,
    at: Date,
  ): Promise<number> {
    const { affected } = await this.rows.update(
      { classroomId, status: Pending },
      { status: Cancelled, resolvedBy: cancelledBy, resolvedAt: at },
    );
    return affected ?? 0;
  }

  async cancelPendingLeave(
    classroomId: string,
    userId: string,
    cancelledBy: string,
    at: Date,
  ): Promise<void> {
    await this.rows.update(
      {
        classroomId,
        userId,
        type: ClassroomRequestType.Leave,
        status: Pending,
      },
      { status: Cancelled, resolvedBy: cancelledBy, resolvedAt: at },
    );
  }

  async getForReview(id: string): Promise<RequestForReview | null> {
    const [row] = await this.query<RequestForReview>(
      `${REVIEW} WHERE r.id = $1`,
      [id],
    );
    return row ?? null;
  }

  async searchOfClassroom(
    classroomId: string,
    status: ClassroomRequestStatus | undefined,
    page: PageRequest,
  ): Promise<{ items: RequestForReview[]; total: number }> {
    const { skip, take } = toOffset(page);
    const total = await this.rows.countBy({
      classroomId,
      ...(status ? { status } : {}),
    });
    const items = await this.query<RequestForReview>(
      `${REVIEW}
       WHERE r.classroom_id = $1
         AND ($2::public.classroom_request_status IS NULL OR r.status = $2)
       ORDER BY r.created_at, r.id LIMIT $3 OFFSET $4`,
      [classroomId, status ?? null, take, skip],
    );
    return { items, total };
  }

  async getMine(id: string): Promise<MyRequest | null> {
    const [row] = await this.query<MyRequest>(
      `${MINE} ${MINE_FROM} WHERE r.id = $1`,
      [id],
    );
    return row ?? null;
  }

  async searchOfUser(
    userId: string,
    page: PageRequest,
  ): Promise<{ items: MyRequest[]; total: number }> {
    const { skip, take } = toOffset(page);
    const [count] = await this.query<{ total: number }>(
      `SELECT count(*)::int AS total ${MINE_FROM} WHERE r.user_id = $1`,
      [userId],
    );
    const items = await this.query<MyRequest>(
      `${MINE} ${MINE_FROM} WHERE r.user_id = $1
       ORDER BY r.created_at DESC, r.id LIMIT $2 OFFSET $3`,
      [userId, take, skip],
    );
    return { items, total: count?.total ?? 0 };
  }
}
