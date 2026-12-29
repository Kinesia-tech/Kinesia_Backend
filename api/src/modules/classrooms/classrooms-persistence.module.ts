import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TypeormUnitOfWork } from '../../shared/infrastructure/typeorm-unit-of-work.js';
import { SharedModule } from '../../shared/shared.module.js';
import {
  CLASSROOM_LINKS,
  type ClassroomLinks,
} from './domain/classroom-links.port.js';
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
import { ClassroomEnrollmentOrmEntity } from './infrastructure/classroom-enrollment.orm-entity.js';
import { ClassroomRequestOrmEntity } from './infrastructure/classroom-request.orm-entity.js';
import { ClassroomTeacherOrmEntity } from './infrastructure/classroom-teacher.orm-entity.js';
import { ClassroomOrmEntity } from './infrastructure/classroom.orm-entity.js';
import { TypeormClassroomLinksAdapter } from './infrastructure/typeorm-classroom-links.adapter.js';
import { TypeormClassroomRequestRepository } from './infrastructure/typeorm-classroom-request.repository.js';
import { TypeormClassroomRepository } from './infrastructure/typeorm-classroom.repository.js';
import { TypeormEnrollmentRepository } from './infrastructure/typeorm-enrollment.repository.js';

/** Only the ports, so `institutions` can end classroom links without a circular import. */
@Module({
  imports: [
    SharedModule,
    TypeOrmModule.forFeature([
      ClassroomOrmEntity,
      ClassroomTeacherOrmEntity,
      ClassroomEnrollmentOrmEntity,
      ClassroomRequestOrmEntity,
    ]),
  ],
  providers: [
    {
      provide: CLASSROOM_REPOSITORY,
      useFactory: (unitOfWork: TypeormUnitOfWork): ClassroomRepository =>
        new TypeormClassroomRepository(unitOfWork),
      inject: [TypeormUnitOfWork],
    },
    {
      provide: ENROLLMENT_REPOSITORY,
      useFactory: (unitOfWork: TypeormUnitOfWork): EnrollmentRepository =>
        new TypeormEnrollmentRepository(unitOfWork),
      inject: [TypeormUnitOfWork],
    },
    {
      provide: CLASSROOM_REQUEST_REPOSITORY,
      useFactory: (unitOfWork: TypeormUnitOfWork): ClassroomRequestRepository =>
        new TypeormClassroomRequestRepository(unitOfWork),
      inject: [TypeormUnitOfWork],
    },
    {
      provide: CLASSROOM_LINKS,
      useFactory: (unitOfWork: TypeormUnitOfWork): ClassroomLinks =>
        new TypeormClassroomLinksAdapter(unitOfWork),
      inject: [TypeormUnitOfWork],
    },
  ],
  exports: [
    CLASSROOM_REPOSITORY,
    ENROLLMENT_REPOSITORY,
    CLASSROOM_REQUEST_REPOSITORY,
    CLASSROOM_LINKS,
  ],
})
export class ClassroomsPersistenceModule {}
