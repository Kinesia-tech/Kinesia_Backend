import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateClassrooms1798568187596 implements MigrationInterface {
  name = 'CreateClassrooms1798568187596';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            CREATE TYPE "public"."enrollment_status" AS ENUM('ACTIVE', 'REMOVED')
        `);
    await queryRunner.query(`
            CREATE TABLE "classroom_enrollments" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "classroom_id" uuid NOT NULL,
                "membership_id" uuid NOT NULL,
                "institution_id" uuid NOT NULL,
                "status" "public"."enrollment_status" NOT NULL DEFAULT 'ACTIVE',
                "enrolled_at" TIMESTAMP WITH TIME ZONE NOT NULL,
                "ended_at" TIMESTAMP WITH TIME ZONE,
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_classroom_enrollments_classroom_id_membership_id" UNIQUE ("classroom_id", "membership_id"),
                CONSTRAINT "CHK_classroom_enrollments_status" CHECK (("status" = 'ACTIVE') = ("ended_at" IS NULL)),
                CONSTRAINT "CHK_classroom_enrollments_dates" CHECK (
                    "ended_at" IS NULL
                    OR "ended_at" >= "enrolled_at"
                ),
                CONSTRAINT "PK_classroom_enrollments" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_classroom_enrollments_membership_id" ON "classroom_enrollments" ("membership_id")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."classroom_request_type" AS ENUM('JOIN', 'LEAVE')
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."classroom_request_status" AS ENUM('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')
        `);
    await queryRunner.query(`
            CREATE TABLE "classroom_requests" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "classroom_id" uuid NOT NULL,
                "user_id" uuid NOT NULL,
                "type" "public"."classroom_request_type" NOT NULL,
                "status" "public"."classroom_request_status" NOT NULL DEFAULT 'PENDING',
                "message" character varying(300),
                "resolved_by" uuid,
                "resolved_at" TIMESTAMP WITH TIME ZONE,
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "CHK_classroom_requests_resolution" CHECK (
                    ("status" = 'PENDING') = ("resolved_at" IS NULL)
                    AND ("resolved_by" IS NULL) = ("resolved_at" IS NULL)
                ),
                CONSTRAINT "PK_classroom_requests" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_classroom_requests_user_id" ON "classroom_requests" ("user_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_classroom_requests_classroom_id_status" ON "classroom_requests" ("classroom_id", "status")
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "UQ_classroom_requests_pending" ON "classroom_requests" ("classroom_id", "user_id", "type")
            WHERE "status" = 'PENDING'
        `);
    await queryRunner.query(`
            CREATE TABLE "classroom_teachers" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "classroom_id" uuid NOT NULL,
                "membership_id" uuid NOT NULL,
                "institution_id" uuid NOT NULL,
                "assigned_at" TIMESTAMP WITH TIME ZONE NOT NULL,
                "removed_at" TIMESTAMP WITH TIME ZONE,
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "CHK_classroom_teachers_dates" CHECK (
                    "removed_at" IS NULL
                    OR "removed_at" >= "assigned_at"
                ),
                CONSTRAINT "PK_classroom_teachers" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_classroom_teachers_membership_id" ON "classroom_teachers" ("membership_id")
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "UQ_classroom_teachers_active" ON "classroom_teachers" ("classroom_id", "membership_id")
            WHERE "removed_at" IS NULL
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."classroom_status" AS ENUM('ACTIVE', 'ARCHIVED')
        `);
    await queryRunner.query(`
            CREATE TABLE "classrooms" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "institution_id" uuid NOT NULL,
                "code" character varying(10) NOT NULL,
                "name" character varying(120) NOT NULL,
                "description" text,
                "status" "public"."classroom_status" NOT NULL DEFAULT 'ACTIVE',
                "created_by" uuid NOT NULL,
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_classrooms_id_institution_id" UNIQUE ("id", "institution_id"),
                CONSTRAINT "UQ_classrooms_code" UNIQUE ("code"),
                CONSTRAINT "PK_classrooms" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_classrooms_institution_id" ON "classrooms" ("institution_id")
        `);
    await queryRunner.query(`
            ALTER TABLE "classroom_enrollments"
            ADD CONSTRAINT "FK_classroom_enrollments_membership" FOREIGN KEY ("membership_id", "institution_id") REFERENCES "institution_memberships"("id", "institution_id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "classroom_enrollments"
            ADD CONSTRAINT "FK_classroom_enrollments_classroom" FOREIGN KEY ("classroom_id", "institution_id") REFERENCES "classrooms"("id", "institution_id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "classroom_requests"
            ADD CONSTRAINT "FK_classroom_requests_classroom_id" FOREIGN KEY ("classroom_id") REFERENCES "classrooms"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "classroom_requests"
            ADD CONSTRAINT "FK_classroom_requests_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "classroom_requests"
            ADD CONSTRAINT "FK_classroom_requests_resolved_by" FOREIGN KEY ("resolved_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "classroom_teachers"
            ADD CONSTRAINT "FK_classroom_teachers_membership" FOREIGN KEY ("membership_id", "institution_id") REFERENCES "institution_memberships"("id", "institution_id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "classroom_teachers"
            ADD CONSTRAINT "FK_classroom_teachers_classroom" FOREIGN KEY ("classroom_id", "institution_id") REFERENCES "classrooms"("id", "institution_id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "classrooms"
            ADD CONSTRAINT "FK_classrooms_institution_id" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "classrooms"
            ADD CONSTRAINT "FK_classrooms_created_by" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "classrooms" DROP CONSTRAINT "FK_classrooms_created_by"
        `);
    await queryRunner.query(`
            ALTER TABLE "classrooms" DROP CONSTRAINT "FK_classrooms_institution_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "classroom_teachers" DROP CONSTRAINT "FK_classroom_teachers_classroom"
        `);
    await queryRunner.query(`
            ALTER TABLE "classroom_teachers" DROP CONSTRAINT "FK_classroom_teachers_membership"
        `);
    await queryRunner.query(`
            ALTER TABLE "classroom_requests" DROP CONSTRAINT "FK_classroom_requests_resolved_by"
        `);
    await queryRunner.query(`
            ALTER TABLE "classroom_requests" DROP CONSTRAINT "FK_classroom_requests_user_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "classroom_requests" DROP CONSTRAINT "FK_classroom_requests_classroom_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "classroom_enrollments" DROP CONSTRAINT "FK_classroom_enrollments_classroom"
        `);
    await queryRunner.query(`
            ALTER TABLE "classroom_enrollments" DROP CONSTRAINT "FK_classroom_enrollments_membership"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_classrooms_institution_id"
        `);
    await queryRunner.query(`
            DROP TABLE "classrooms"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."classroom_status"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."UQ_classroom_teachers_active"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_classroom_teachers_membership_id"
        `);
    await queryRunner.query(`
            DROP TABLE "classroom_teachers"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."UQ_classroom_requests_pending"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_classroom_requests_classroom_id_status"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_classroom_requests_user_id"
        `);
    await queryRunner.query(`
            DROP TABLE "classroom_requests"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."classroom_request_status"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."classroom_request_type"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_classroom_enrollments_membership_id"
        `);
    await queryRunner.query(`
            DROP TABLE "classroom_enrollments"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."enrollment_status"
        `);
  }
}
