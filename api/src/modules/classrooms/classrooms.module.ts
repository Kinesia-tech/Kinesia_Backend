import { Module } from '@nestjs/common';
import { CLOCK, type Clock } from '../../shared/domain/clock.port.js';
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../../shared/domain/transaction-runner.port.js';
import { SharedModule } from '../../shared/shared.module.js';
import { AuditService } from '../audit/application/audit.service.js';
import { AuditModule } from '../audit/audit.module.js';
import { InstitutionAccessService } from '../institutions/application/institution-access.service.js';
import { MembershipService } from '../institutions/application/membership.service.js';
import {
  INSTITUTION_REPOSITORY,
  type InstitutionRepository,
} from '../institutions/domain/institution.repository.js';
import {
  MEMBERSHIP_REPOSITORY,
  type MembershipRepository,
} from '../institutions/domain/membership.repository.js';
import { MembershipsModule } from '../institutions/memberships.module.js';
import {
  USER_REPOSITORY,
  type UserRepository,
} from '../users/domain/user.repository.js';
import { UsersPersistenceModule } from '../users/users-persistence.module.js';
import { ClassroomAccessService } from './application/classroom-access.service.js';
import { ClassroomRequestService } from './application/classroom-request.service.js';
import { ClassroomService } from './application/classroom.service.js';
import { EnrollmentService } from './application/enrollment.service.js';
import { ClassroomsPersistenceModule } from './classrooms-persistence.module.js';
import {
  CLASSROOM_REQUEST_REPOSITORY,
  type ClassroomRequestRepository,
} from './domain/classroom-request.repository.js';
import {
  CLASSROOM_REPOSITORY,
  type ClassroomRepository,
} from './domain/classroom.repository.js';
import {
  ENROLLMENT_REPOSITORY,
  type EnrollmentRepository,
} from './domain/enrollment.repository.js';
import { ClassroomRequestsController } from './presentation/classroom-requests.controller.js';
import { ClassroomGuard } from './presentation/classroom.guard.js';
import {
  ClassroomsController,
  InstitutionClassroomsController,
  MyClassroomsController,
} from './presentation/classrooms.controller.js';

@Module({
  imports: [
    SharedModule,
    ClassroomsPersistenceModule,
    MembershipsModule,
    UsersPersistenceModule,
    AuditModule,
  ],
  controllers: [
    InstitutionClassroomsController,
    // Before ClassroomsController, whose `:id` would also match `me`.
    MyClassroomsController,
    ClassroomsController,
    ClassroomRequestsController,
  ],
  providers: [
    ClassroomGuard,
    {
      provide: ClassroomAccessService,
      useFactory: (
        classrooms: ClassroomRepository,
        enrollments: EnrollmentRepository,
        institutionAccess: InstitutionAccessService,
      ) =>
        new ClassroomAccessService(classrooms, enrollments, institutionAccess),
      inject: [
        CLASSROOM_REPOSITORY,
        ENROLLMENT_REPOSITORY,
        InstitutionAccessService,
      ],
    },
    {
      provide: EnrollmentService,
      useFactory: (
        enrollments: EnrollmentRepository,
        requests: ClassroomRequestRepository,
        memberships: MembershipRepository,
        membershipService: MembershipService,
        audit: AuditService,
        clock: Clock,
      ) =>
        new EnrollmentService(
          enrollments,
          requests,
          memberships,
          membershipService,
          audit,
          clock,
        ),
      inject: [
        ENROLLMENT_REPOSITORY,
        CLASSROOM_REQUEST_REPOSITORY,
        MEMBERSHIP_REPOSITORY,
        MembershipService,
        AuditService,
        CLOCK,
      ],
    },
    {
      provide: ClassroomService,
      useFactory: (
        classrooms: ClassroomRepository,
        enrollments: EnrollmentRepository,
        requests: ClassroomRequestRepository,
        institutions: InstitutionRepository,
        memberships: MembershipRepository,
        institutionAccess: InstitutionAccessService,
        access: ClassroomAccessService,
        enrollmentService: EnrollmentService,
        audit: AuditService,
        transactions: TransactionRunner,
        clock: Clock,
      ) =>
        new ClassroomService(
          classrooms,
          enrollments,
          requests,
          institutions,
          memberships,
          institutionAccess,
          access,
          enrollmentService,
          audit,
          transactions,
          clock,
        ),
      inject: [
        CLASSROOM_REPOSITORY,
        ENROLLMENT_REPOSITORY,
        CLASSROOM_REQUEST_REPOSITORY,
        INSTITUTION_REPOSITORY,
        MEMBERSHIP_REPOSITORY,
        InstitutionAccessService,
        ClassroomAccessService,
        EnrollmentService,
        AuditService,
        TRANSACTION_RUNNER,
        CLOCK,
      ],
    },
    {
      provide: ClassroomRequestService,
      useFactory: (
        classrooms: ClassroomRepository,
        enrollments: EnrollmentRepository,
        requests: ClassroomRequestRepository,
        institutions: InstitutionRepository,
        memberships: MembershipRepository,
        users: UserRepository,
        access: ClassroomAccessService,
        enrollmentService: EnrollmentService,
        audit: AuditService,
        transactions: TransactionRunner,
        clock: Clock,
      ) =>
        new ClassroomRequestService(
          classrooms,
          enrollments,
          requests,
          institutions,
          memberships,
          users,
          access,
          enrollmentService,
          audit,
          transactions,
          clock,
        ),
      inject: [
        CLASSROOM_REPOSITORY,
        ENROLLMENT_REPOSITORY,
        CLASSROOM_REQUEST_REPOSITORY,
        INSTITUTION_REPOSITORY,
        MEMBERSHIP_REPOSITORY,
        USER_REPOSITORY,
        ClassroomAccessService,
        EnrollmentService,
        AuditService,
        TRANSACTION_RUNNER,
        CLOCK,
      ],
    },
  ],
})
export class ClassroomsModule {}
