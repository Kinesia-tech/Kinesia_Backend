import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateInstitutions1798565337332 implements MigrationInterface {
  name = 'CreateInstitutions1798565337332';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            CREATE TYPE "public"."membership_role" AS ENUM('INSTITUTION_ADMIN', 'TEACHER', 'STUDENT')
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."membership_status" AS ENUM('ACTIVE', 'REMOVED')
        `);
    await queryRunner.query(`
            CREATE TABLE "institution_memberships" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "institution_id" uuid NOT NULL,
                "user_id" uuid NOT NULL,
                "role" "public"."membership_role" NOT NULL,
                "status" "public"."membership_status" NOT NULL DEFAULT 'ACTIVE',
                "joined_at" TIMESTAMP WITH TIME ZONE NOT NULL,
                "ended_at" TIMESTAMP WITH TIME ZONE,
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_institution_memberships_id_institution_id" UNIQUE ("id", "institution_id"),
                CONSTRAINT "UQ_institution_memberships_institution_id_user_id" UNIQUE ("institution_id", "user_id"),
                CONSTRAINT "CHK_institution_memberships_status" CHECK (("status" = 'ACTIVE') = ("ended_at" IS NULL)),
                CONSTRAINT "CHK_institution_memberships_dates" CHECK (
                    "ended_at" IS NULL
                    OR "ended_at" >= "joined_at"
                ),
                CONSTRAINT "PK_institution_memberships" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_institution_memberships_user_id_status" ON "institution_memberships" ("user_id", "status")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."institution_status" AS ENUM('ACTIVE', 'SUSPENDED', 'DELETED')
        `);
    await queryRunner.query(`
            CREATE TABLE "institutions" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "code" character varying(10) NOT NULL,
                "name" character varying(150) NOT NULL,
                "contact_email" character varying(254) NOT NULL,
                "logo_key" character varying,
                "status" "public"."institution_status" NOT NULL DEFAULT 'ACTIVE',
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_institutions_code" UNIQUE ("code"),
                CONSTRAINT "CHK_institutions_contact_email_lowercase" CHECK ("contact_email" = lower("contact_email")),
                CONSTRAINT "PK_institutions" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            ALTER TABLE "institution_memberships"
            ADD CONSTRAINT "FK_institution_memberships_institution_id" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "institution_memberships"
            ADD CONSTRAINT "FK_institution_memberships_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "institution_memberships" DROP CONSTRAINT "FK_institution_memberships_user_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "institution_memberships" DROP CONSTRAINT "FK_institution_memberships_institution_id"
        `);
    await queryRunner.query(`
            DROP TABLE "institutions"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."institution_status"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_institution_memberships_user_id_status"
        `);
    await queryRunner.query(`
            DROP TABLE "institution_memberships"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."membership_status"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."membership_role"
        `);
  }
}
