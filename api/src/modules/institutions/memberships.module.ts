import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CLOCK, type Clock } from '../../shared/domain/clock.port.js';
import {
  FILE_STORAGE,
  type FileStorage,
} from '../../shared/domain/file-storage.port.js';
import { TypeormUnitOfWork } from '../../shared/infrastructure/typeorm-unit-of-work.js';
import { SharedModule } from '../../shared/shared.module.js';
import { AuditService } from '../audit/application/audit.service.js';
import { AuditModule } from '../audit/audit.module.js';
import { ClassroomsPersistenceModule } from '../classrooms/classrooms-persistence.module.js';
import {
  CLASSROOM_LINKS,
  type ClassroomLinks,
} from '../classrooms/domain/classroom-links.port.js';
import {
  USER_REPOSITORY,
  type UserRepository,
} from '../users/domain/user.repository.js';
import { UsersPersistenceModule } from '../users/users-persistence.module.js';
import { InstitutionAccessService } from './application/institution-access.service.js';
import { MembershipService } from './application/membership.service.js';
import {
  INSTITUTION_REPOSITORY,
  type InstitutionRepository,
} from './domain/institution.repository.js';
import {
  MEMBERSHIP_REPOSITORY,
  type MembershipRepository,
} from './domain/membership.repository.js';
import { InstitutionMembershipOrmEntity } from './infrastructure/institution-membership.orm-entity.js';
import { InstitutionOrmEntity } from './infrastructure/institution.orm-entity.js';
import { TypeormInstitutionRepository } from './infrastructure/typeorm-institution.repository.js';
import { TypeormMembershipRepository } from './infrastructure/typeorm-membership.repository.js';

/** What other modules need of a membership. UsersModule imports it, so it must not import UsersModule. */
@Module({
  imports: [
    SharedModule,
    AuditModule,
    UsersPersistenceModule,
    ClassroomsPersistenceModule,
    TypeOrmModule.forFeature([
      InstitutionOrmEntity,
      InstitutionMembershipOrmEntity,
    ]),
  ],
  providers: [
    {
      provide: INSTITUTION_REPOSITORY,
      useFactory: (unitOfWork: TypeormUnitOfWork): InstitutionRepository =>
        new TypeormInstitutionRepository(unitOfWork),
      inject: [TypeormUnitOfWork],
    },
    {
      provide: MEMBERSHIP_REPOSITORY,
      useFactory: (unitOfWork: TypeormUnitOfWork): MembershipRepository =>
        new TypeormMembershipRepository(unitOfWork),
      inject: [TypeormUnitOfWork],
    },
    {
      provide: InstitutionAccessService,
      useFactory: (
        institutions: InstitutionRepository,
        memberships: MembershipRepository,
      ) => new InstitutionAccessService(institutions, memberships),
      inject: [INSTITUTION_REPOSITORY, MEMBERSHIP_REPOSITORY],
    },
    {
      provide: MembershipService,
      useFactory: (
        institutions: InstitutionRepository,
        memberships: MembershipRepository,
        users: UserRepository,
        classroomLinks: ClassroomLinks,
        storage: FileStorage,
        audit: AuditService,
        clock: Clock,
      ) =>
        new MembershipService(
          institutions,
          memberships,
          users,
          classroomLinks,
          storage,
          audit,
          clock,
        ),
      inject: [
        INSTITUTION_REPOSITORY,
        MEMBERSHIP_REPOSITORY,
        USER_REPOSITORY,
        CLASSROOM_LINKS,
        FILE_STORAGE,
        AuditService,
        CLOCK,
      ],
    },
  ],
  exports: [
    INSTITUTION_REPOSITORY,
    MEMBERSHIP_REPOSITORY,
    InstitutionAccessService,
    MembershipService,
  ],
})
export class MembershipsModule {}
