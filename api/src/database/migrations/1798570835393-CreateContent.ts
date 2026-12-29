import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateContent1798570835393 implements MigrationInterface {
  name = 'CreateContent1798570835393';

  public async up(queryRunner: QueryRunner): Promise<void> {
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
                CONSTRAINT "CHK_categories_position" CHECK ("position" > 0),
                CONSTRAINT "CHK_categories_slug" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
                CONSTRAINT "PK_categories" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_categories_level_id_position" ON "categories" ("level_id", "position")
        `);
    await queryRunner.query(`
            CREATE TABLE "content_components" (
                "phrase_id" uuid NOT NULL,
                "position" integer NOT NULL,
                "component_id" uuid NOT NULL,
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "CHK_content_components_not_itself" CHECK ("phrase_id" <> "component_id"),
                CONSTRAINT "CHK_content_components_position" CHECK ("position" > 0),
                CONSTRAINT "PK_content_components" PRIMARY KEY ("phrase_id", "position")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_content_components_component_id" ON "content_components" ("component_id")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."content_type" AS ENUM('LETTER', 'NUMBER', 'WORD', 'PHRASE')
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."content_motion" AS ENUM('STATIC', 'DYNAMIC')
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."content_status" AS ENUM('DRAFT', 'PUBLISHED', 'ARCHIVED')
        `);
    await queryRunner.query(`
            CREATE TABLE "contents" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "category_id" uuid NOT NULL,
                "slug" character varying(100) NOT NULL,
                "label" character varying(150) NOT NULL,
                "type" "public"."content_type" NOT NULL,
                "motion" "public"."content_motion" NOT NULL DEFAULT 'STATIC',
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
                CONSTRAINT "UQ_contents_thumbnail_key" UNIQUE ("thumbnail_key"),
                CONSTRAINT "UQ_contents_video_key" UNIQUE ("video_key"),
                CONSTRAINT "UQ_contents_slug" UNIQUE ("slug"),
                CONSTRAINT "CHK_contents_published" CHECK (
                    "status" <> 'PUBLISHED'
                    OR (
                        "video_key" IS NOT NULL
                        AND "published_at" IS NOT NULL
                    )
                ),
                CONSTRAINT "CHK_contents_position" CHECK ("position" > 0),
                CONSTRAINT "CHK_contents_slug" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
                CONSTRAINT "PK_contents" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_contents_category_id_status" ON "contents" ("category_id", "status")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."level_code" AS ENUM('BASIC', 'INTERMEDIATE', 'ADVANCED')
        `);
    await queryRunner.query(`
            CREATE TABLE "levels" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "code" "public"."level_code" NOT NULL,
                "name" character varying(60) NOT NULL,
                "position" integer NOT NULL,
                "unlock_threshold" integer NOT NULL DEFAULT '80',
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_levels_position" UNIQUE ("position"),
                CONSTRAINT "UQ_levels_code" UNIQUE ("code"),
                CONSTRAINT "CHK_levels_unlock_threshold" CHECK (
                    "unlock_threshold" BETWEEN 0 AND 100
                ),
                CONSTRAINT "CHK_levels_position" CHECK ("position" > 0),
                CONSTRAINT "PK_levels" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "user_content_progress" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "user_id" uuid NOT NULL,
                "content_id" uuid NOT NULL,
                "total_attempts" integer NOT NULL DEFAULT '0',
                "correct_attempts" integer NOT NULL DEFAULT '0',
                "mastered_at" TIMESTAMP WITH TIME ZONE,
                "last_practiced_at" TIMESTAMP WITH TIME ZONE,
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_user_content_progress_user_id_content_id" UNIQUE ("user_id", "content_id"),
                CONSTRAINT "CHK_user_content_progress_attempts" CHECK (
                    "correct_attempts" >= 0
                    AND "correct_attempts" <= "total_attempts"
                ),
                CONSTRAINT "PK_user_content_progress" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_user_content_progress_content_id" ON "user_content_progress" ("content_id")
        `);
    await queryRunner.query(`
            ALTER TABLE "categories"
            ADD CONSTRAINT "FK_categories_level_id" FOREIGN KEY ("level_id") REFERENCES "levels"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "content_components"
            ADD CONSTRAINT "FK_content_components_phrase_id" FOREIGN KEY ("phrase_id") REFERENCES "contents"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "content_components"
            ADD CONSTRAINT "FK_content_components_component_id" FOREIGN KEY ("component_id") REFERENCES "contents"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "contents"
            ADD CONSTRAINT "FK_contents_category_id" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "contents"
            ADD CONSTRAINT "FK_contents_published_by" FOREIGN KEY ("published_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "user_content_progress"
            ADD CONSTRAINT "FK_user_content_progress_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "user_content_progress"
            ADD CONSTRAINT "FK_user_content_progress_content_id" FOREIGN KEY ("content_id") REFERENCES "contents"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "user_content_progress" DROP CONSTRAINT "FK_user_content_progress_content_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "user_content_progress" DROP CONSTRAINT "FK_user_content_progress_user_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "contents" DROP CONSTRAINT "FK_contents_published_by"
        `);
    await queryRunner.query(`
            ALTER TABLE "contents" DROP CONSTRAINT "FK_contents_category_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "content_components" DROP CONSTRAINT "FK_content_components_component_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "content_components" DROP CONSTRAINT "FK_content_components_phrase_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "categories" DROP CONSTRAINT "FK_categories_level_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_user_content_progress_content_id"
        `);
    await queryRunner.query(`
            DROP TABLE "user_content_progress"
        `);
    await queryRunner.query(`
            DROP TABLE "levels"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."level_code"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_contents_category_id_status"
        `);
    await queryRunner.query(`
            DROP TABLE "contents"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."content_status"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."content_motion"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."content_type"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_content_components_component_id"
        `);
    await queryRunner.query(`
            DROP TABLE "content_components"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_categories_level_id_position"
        `);
    await queryRunner.query(`
            DROP TABLE "categories"
        `);
  }
}
