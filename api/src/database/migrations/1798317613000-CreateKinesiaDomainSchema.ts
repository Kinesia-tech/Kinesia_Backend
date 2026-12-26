import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Creates the remaining tables in the documented Kinesia data model. */
export class CreateKinesiaDomainSchema1798317613000
  implements MigrationInterface
{
  name = 'CreateKinesiaDomainSchema1798317613000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "public"."institution_status" AS ENUM ('ACTIVE', 'SUSPENDED', 'DELETED');
      CREATE TYPE "public"."membership_role" AS ENUM ('INSTITUTION_ADMIN', 'TEACHER', 'STUDENT');
      CREATE TYPE "public"."membership_status" AS ENUM ('ACTIVE', 'REMOVED');
      CREATE TYPE "public"."classroom_status" AS ENUM ('ACTIVE', 'ARCHIVED');
      CREATE TYPE "public"."classroom_request_type" AS ENUM ('JOIN', 'LEAVE');
      CREATE TYPE "public"."classroom_request_status" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');
      CREATE TYPE "public"."level_code" AS ENUM ('BASIC', 'INTERMEDIATE', 'ADVANCED');
      CREATE TYPE "public"."content_type" AS ENUM ('LETTER', 'NUMBER', 'WORD', 'PHRASE');
      CREATE TYPE "public"."content_motion" AS ENUM ('STATIC', 'DYNAMIC');
      CREATE TYPE "public"."content_status" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');
      CREATE TYPE "public"."game_type" AS ENUM ('PAIRS', 'MULTIPLE_CHOICE', 'SPELLING', 'PHRASE_BUILDER');
      CREATE TYPE "public"."game_round_status" AS ENUM ('IN_PROGRESS', 'COMPLETED');
      CREATE TYPE "public"."assignment_status" AS ENUM ('ACTIVE', 'ARCHIVED');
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
        CONSTRAINT "CHK_institutions_email_lowercase" CHECK ("contact_email" = lower("contact_email")),
        CONSTRAINT "PK_institutions" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "institution_memberships" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "institution_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "role" "public"."membership_role" NOT NULL,
        "status" "public"."membership_status" NOT NULL DEFAULT 'ACTIVE',
        "joined_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "ended_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_institution_memberships_institution_user" UNIQUE ("institution_id", "user_id"),
        CONSTRAINT "CHK_institution_memberships_dates" CHECK ("ended_at" IS NULL OR "ended_at" >= "joined_at"),
        CONSTRAINT "PK_institution_memberships" PRIMARY KEY ("id"),
        CONSTRAINT "FK_institution_memberships_institution" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT "FK_institution_memberships_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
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
        CONSTRAINT "UQ_classrooms_code" UNIQUE ("code"),
        CONSTRAINT "PK_classrooms" PRIMARY KEY ("id"),
        CONSTRAINT "FK_classrooms_institution" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT "FK_classrooms_created_by" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "classroom_teachers" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "classroom_id" uuid NOT NULL,
        "membership_id" uuid NOT NULL,
        "assigned_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "removed_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_classroom_teachers" PRIMARY KEY ("id"),
        CONSTRAINT "FK_classroom_teachers_classroom" FOREIGN KEY ("classroom_id") REFERENCES "classrooms"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT "FK_classroom_teachers_membership" FOREIGN KEY ("membership_id") REFERENCES "institution_memberships"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_classroom_teachers_active_pair"
      ON "classroom_teachers" ("classroom_id", "membership_id")
      WHERE "removed_at" IS NULL
    `);

    await queryRunner.query(`
      CREATE TABLE "classroom_enrollments" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "classroom_id" uuid NOT NULL,
        "membership_id" uuid NOT NULL,
        "status" "public"."membership_status" NOT NULL DEFAULT 'ACTIVE',
        "enrolled_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "ended_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_classroom_enrollments_classroom_membership" UNIQUE ("classroom_id", "membership_id"),
        CONSTRAINT "CHK_classroom_enrollments_dates" CHECK ("ended_at" IS NULL OR "ended_at" >= "enrolled_at"),
        CONSTRAINT "PK_classroom_enrollments" PRIMARY KEY ("id"),
        CONSTRAINT "FK_classroom_enrollments_classroom" FOREIGN KEY ("classroom_id") REFERENCES "classrooms"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT "FK_classroom_enrollments_membership" FOREIGN KEY ("membership_id") REFERENCES "institution_memberships"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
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
        CONSTRAINT "PK_classroom_requests" PRIMARY KEY ("id"),
        CONSTRAINT "FK_classroom_requests_classroom" FOREIGN KEY ("classroom_id") REFERENCES "classrooms"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT "FK_classroom_requests_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT "FK_classroom_requests_resolved_by" FOREIGN KEY ("resolved_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_classroom_requests_pending"
      ON "classroom_requests" ("classroom_id", "user_id", "type")
      WHERE "status" = 'PENDING'
    `);

    await queryRunner.query(`
      CREATE TABLE "levels" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "code" "public"."level_code" NOT NULL,
        "name" character varying(60) NOT NULL,
        "position" integer NOT NULL,
        "unlock_threshold" integer NOT NULL DEFAULT 80,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_levels_code" UNIQUE ("code"),
        CONSTRAINT "UQ_levels_position" UNIQUE ("position"),
        CONSTRAINT "CHK_levels_position_positive" CHECK ("position" > 0),
        CONSTRAINT "CHK_levels_unlock_threshold" CHECK ("unlock_threshold" BETWEEN 0 AND 100),
        CONSTRAINT "PK_levels" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "categories" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "level_id" uuid NOT NULL,
        "slug" character varying(80) NOT NULL,
        "name" character varying(100) NOT NULL,
        "description" text,
        "position" integer NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_categories_slug" UNIQUE ("slug"),
        CONSTRAINT "CHK_categories_slug_format" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
        CONSTRAINT "CHK_categories_position_positive" CHECK ("position" > 0),
        CONSTRAINT "PK_categories" PRIMARY KEY ("id"),
        CONSTRAINT "FK_categories_level" FOREIGN KEY ("level_id") REFERENCES "levels"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "contents" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "category_id" uuid NOT NULL,
        "slug" character varying(100) NOT NULL,
        "label" character varying(150) NOT NULL,
        "type" "public"."content_type" NOT NULL,
        "motion" "public"."content_motion" NOT NULL,
        "supports_camera" boolean NOT NULL DEFAULT false,
        "video_key" character varying,
        "thumbnail_key" character varying,
        "status" "public"."content_status" NOT NULL DEFAULT 'DRAFT',
        "reviewer_name" character varying(120),
        "published_at" TIMESTAMP WITH TIME ZONE,
        "published_by" uuid,
        "position" integer NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_contents_slug" UNIQUE ("slug"),
        CONSTRAINT "CHK_contents_slug_format" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
        CONSTRAINT "CHK_contents_position_positive" CHECK ("position" > 0),
        CONSTRAINT "CHK_contents_published_video" CHECK ("status" <> 'PUBLISHED' OR "video_key" IS NOT NULL),
        CONSTRAINT "PK_contents" PRIMARY KEY ("id"),
        CONSTRAINT "FK_contents_category" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT "FK_contents_published_by" FOREIGN KEY ("published_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "content_components" (
        "phrase_id" uuid NOT NULL,
        "position" integer NOT NULL,
        "component_id" uuid NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "CHK_content_components_position_positive" CHECK ("position" > 0),
        CONSTRAINT "CHK_content_components_not_self" CHECK ("phrase_id" <> "component_id"),
        CONSTRAINT "PK_content_components" PRIMARY KEY ("phrase_id", "position"),
        CONSTRAINT "FK_content_components_phrase" FOREIGN KEY ("phrase_id") REFERENCES "contents"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT "FK_content_components_component" FOREIGN KEY ("component_id") REFERENCES "contents"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "assignments" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "classroom_id" uuid NOT NULL,
        "level_id" uuid NOT NULL,
        "title" character varying(150) NOT NULL,
        "instructions" text,
        "position" integer NOT NULL,
        "due_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "min_score" integer NOT NULL DEFAULT 70,
        "required_games" "public"."game_type"[] NOT NULL,
        "status" "public"."assignment_status" NOT NULL DEFAULT 'ACTIVE',
        "created_by" uuid NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "CHK_assignments_position_positive" CHECK ("position" > 0),
        CONSTRAINT "CHK_assignments_min_score" CHECK ("min_score" BETWEEN 0 AND 100),
        CONSTRAINT "PK_assignments" PRIMARY KEY ("id"),
        CONSTRAINT "FK_assignments_classroom" FOREIGN KEY ("classroom_id") REFERENCES "classrooms"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT "FK_assignments_level" FOREIGN KEY ("level_id") REFERENCES "levels"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT "FK_assignments_created_by" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_assignments_active_position"
      ON "assignments" ("classroom_id", "position")
      WHERE "status" = 'ACTIVE'
    `);

    await queryRunner.query(`
      CREATE TABLE "assignment_results" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "assignment_id" uuid NOT NULL,
        "enrollment_id" uuid NOT NULL,
        "score" integer NOT NULL,
        "passed_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_assignment_results_assignment_enrollment" UNIQUE ("assignment_id", "enrollment_id"),
        CONSTRAINT "CHK_assignment_results_score" CHECK ("score" BETWEEN 0 AND 100),
        CONSTRAINT "PK_assignment_results" PRIMARY KEY ("id"),
        CONSTRAINT "FK_assignment_results_assignment" FOREIGN KEY ("assignment_id") REFERENCES "assignments"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT "FK_assignment_results_enrollment" FOREIGN KEY ("enrollment_id") REFERENCES "classroom_enrollments"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "game_rounds" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "level_id" uuid NOT NULL,
        "game_type" "public"."game_type" NOT NULL,
        "assignment_id" uuid,
        "enrollment_id" uuid,
        "status" "public"."game_round_status" NOT NULL DEFAULT 'IN_PROGRESS',
        "score" integer,
        "started_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "completed_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "CHK_game_rounds_score" CHECK ("score" IS NULL OR "score" BETWEEN 0 AND 100),
        CONSTRAINT "CHK_game_rounds_expiry" CHECK ("expires_at" > "started_at"),
        CONSTRAINT "CHK_game_rounds_completion" CHECK ("completed_at" IS NULL OR "completed_at" >= "started_at"),
        CONSTRAINT "CHK_game_rounds_assignment_context" CHECK (("assignment_id" IS NULL) = ("enrollment_id" IS NULL)),
        CONSTRAINT "PK_game_rounds" PRIMARY KEY ("id"),
        CONSTRAINT "FK_game_rounds_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT "FK_game_rounds_level" FOREIGN KEY ("level_id") REFERENCES "levels"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT "FK_game_rounds_assignment" FOREIGN KEY ("assignment_id") REFERENCES "assignments"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT "FK_game_rounds_enrollment" FOREIGN KEY ("enrollment_id") REFERENCES "classroom_enrollments"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "round_questions" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "round_id" uuid NOT NULL,
        "position" integer NOT NULL,
        "content_id" uuid NOT NULL,
        "payload" jsonb NOT NULL,
        "first_try_correct" boolean,
        "second_try_correct" boolean,
        "failed_matches" integer NOT NULL DEFAULT 0,
        "points" integer,
        "elapsed_ms" integer,
        "answered_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_round_questions_round_position" UNIQUE ("round_id", "position"),
        CONSTRAINT "CHK_round_questions_position_positive" CHECK ("position" > 0),
        CONSTRAINT "CHK_round_questions_failed_matches" CHECK ("failed_matches" >= 0),
        CONSTRAINT "CHK_round_questions_points" CHECK ("points" IS NULL OR "points" BETWEEN 0 AND 100),
        CONSTRAINT "CHK_round_questions_elapsed_ms" CHECK ("elapsed_ms" IS NULL OR "elapsed_ms" >= 0),
        CONSTRAINT "PK_round_questions" PRIMARY KEY ("id"),
        CONSTRAINT "FK_round_questions_round" FOREIGN KEY ("round_id") REFERENCES "game_rounds"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_round_questions_content" FOREIGN KEY ("content_id") REFERENCES "contents"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "user_content_progress" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "content_id" uuid NOT NULL,
        "total_attempts" integer NOT NULL DEFAULT 0,
        "correct_attempts" integer NOT NULL DEFAULT 0,
        "mastered_at" TIMESTAMP WITH TIME ZONE,
        "last_practiced_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_user_content_progress_user_content" UNIQUE ("user_id", "content_id"),
        CONSTRAINT "CHK_user_content_progress_attempts" CHECK ("total_attempts" >= 0 AND "correct_attempts" >= 0 AND "correct_attempts" <= "total_attempts"),
        CONSTRAINT "PK_user_content_progress" PRIMARY KEY ("id"),
        CONSTRAINT "FK_user_content_progress_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT "FK_user_content_progress_content" FOREIGN KEY ("content_id") REFERENCES "contents"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "enrollment_content_progress" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "enrollment_id" uuid NOT NULL,
        "content_id" uuid NOT NULL,
        "total_attempts" integer NOT NULL DEFAULT 0,
        "correct_attempts" integer NOT NULL DEFAULT 0,
        "mastered_at" TIMESTAMP WITH TIME ZONE,
        "last_practiced_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_enrollment_content_progress_enrollment_content" UNIQUE ("enrollment_id", "content_id"),
        CONSTRAINT "CHK_enrollment_content_progress_attempts" CHECK ("total_attempts" >= 0 AND "correct_attempts" >= 0 AND "correct_attempts" <= "total_attempts"),
        CONSTRAINT "PK_enrollment_content_progress" PRIMARY KEY ("id"),
        CONSTRAINT "FK_enrollment_content_progress_enrollment" FOREIGN KEY ("enrollment_id") REFERENCES "classroom_enrollments"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT "FK_enrollment_content_progress_content" FOREIGN KEY ("content_id") REFERENCES "contents"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "user_level_unlocks" (
        "user_id" uuid NOT NULL,
        "level_id" uuid NOT NULL,
        "unlocked_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_user_level_unlocks" PRIMARY KEY ("user_id", "level_id"),
        CONSTRAINT "FK_user_level_unlocks_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT "FK_user_level_unlocks_level" FOREIGN KEY ("level_id") REFERENCES "levels"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "recognition_attempts" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "content_id" uuid NOT NULL,
        "predicted_slug" character varying,
        "confidence" numeric(4,3),
        "is_match" boolean NOT NULL,
        "is_simulated" boolean NOT NULL DEFAULT false,
        "feedback_code" character varying(30) NOT NULL,
        "latency_ms" integer,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "CHK_recognition_attempts_confidence" CHECK ("confidence" IS NULL OR "confidence" BETWEEN 0 AND 1),
        CONSTRAINT "CHK_recognition_attempts_latency" CHECK ("latency_ms" IS NULL OR "latency_ms" >= 0),
        CONSTRAINT "PK_recognition_attempts" PRIMARY KEY ("id"),
        CONSTRAINT "FK_recognition_attempts_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT "FK_recognition_attempts_content" FOREIGN KEY ("content_id") REFERENCES "contents"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_institution_memberships_user_status"
      ON "institution_memberships" ("user_id", "status")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_classroom_teachers_membership"
      ON "classroom_teachers" ("membership_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_classroom_enrollments_membership"
      ON "classroom_enrollments" ("membership_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_classroom_requests_classroom_status"
      ON "classroom_requests" ("classroom_id", "status")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_categories_level_position"
      ON "categories" ("level_id", "position")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_contents_category_status"
      ON "contents" ("category_id", "status")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_content_components_component"
      ON "content_components" ("component_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_assignments_level"
      ON "assignments" ("level_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_assignment_results_enrollment"
      ON "assignment_results" ("enrollment_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_game_rounds_user_status_completed"
      ON "game_rounds" ("user_id", "status", "completed_at")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_game_rounds_assignment_enrollment"
      ON "game_rounds" ("assignment_id", "enrollment_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_round_questions_content"
      ON "round_questions" ("content_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_user_content_progress_content"
      ON "user_content_progress" ("content_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_enrollment_content_progress_content"
      ON "enrollment_content_progress" ("content_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_recognition_attempts_user_created"
      ON "recognition_attempts" ("user_id", "created_at" DESC)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "recognition_attempts"');
    await queryRunner.query('DROP TABLE "user_level_unlocks"');
    await queryRunner.query('DROP TABLE "enrollment_content_progress"');
    await queryRunner.query('DROP TABLE "user_content_progress"');
    await queryRunner.query('DROP TABLE "round_questions"');
    await queryRunner.query('DROP TABLE "game_rounds"');
    await queryRunner.query('DROP TABLE "assignment_results"');
    await queryRunner.query('DROP TABLE "assignments"');
    await queryRunner.query('DROP TABLE "content_components"');
    await queryRunner.query('DROP TABLE "contents"');
    await queryRunner.query('DROP TABLE "categories"');
    await queryRunner.query('DROP TABLE "levels"');
    await queryRunner.query('DROP TABLE "classroom_requests"');
    await queryRunner.query('DROP TABLE "classroom_enrollments"');
    await queryRunner.query('DROP TABLE "classroom_teachers"');
    await queryRunner.query('DROP TABLE "classrooms"');
    await queryRunner.query('DROP TABLE "institution_memberships"');
    await queryRunner.query('DROP TABLE "institutions"');
    await queryRunner.query('DROP TYPE "public"."assignment_status"');
    await queryRunner.query('DROP TYPE "public"."game_round_status"');
    await queryRunner.query('DROP TYPE "public"."game_type"');
    await queryRunner.query('DROP TYPE "public"."content_status"');
    await queryRunner.query('DROP TYPE "public"."content_motion"');
    await queryRunner.query('DROP TYPE "public"."content_type"');
    await queryRunner.query('DROP TYPE "public"."level_code"');
    await queryRunner.query('DROP TYPE "public"."classroom_request_status"');
    await queryRunner.query('DROP TYPE "public"."classroom_request_type"');
    await queryRunner.query('DROP TYPE "public"."classroom_status"');
    await queryRunner.query('DROP TYPE "public"."membership_status"');
    await queryRunner.query('DROP TYPE "public"."membership_role"');
    await queryRunner.query('DROP TYPE "public"."institution_status"');
  }
}
