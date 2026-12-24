import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateIdentitySchema1798002932137 implements MigrationInterface {
  name = 'CreateIdentitySchema1798002932137';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            CREATE TABLE "audit_logs" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "actor_user_id" uuid,
                "action" character varying(60) NOT NULL,
                "entity_type" character varying(60) NOT NULL,
                "entity_id" uuid NOT NULL,
                "institution_id" uuid,
                "metadata" jsonb NOT NULL,
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "PK_audit_logs" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_audit_logs_institution_id_created_at" ON "audit_logs" ("institution_id", "created_at")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."password_token_purpose" AS ENUM('RESET', 'ACTIVATION')
        `);
    await queryRunner.query(`
            CREATE TABLE "password_tokens" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "user_id" uuid NOT NULL,
                "purpose" "public"."password_token_purpose" NOT NULL,
                "token_hash" character(64) NOT NULL,
                "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
                "used_at" TIMESTAMP WITH TIME ZONE,
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_password_tokens_token_hash" UNIQUE ("token_hash"),
                CONSTRAINT "PK_password_tokens" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_password_tokens_user_id" ON "password_tokens" ("user_id")
        `);
    await queryRunner.query(`
            CREATE TABLE "refresh_tokens" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "user_id" uuid NOT NULL,
                "token_hash" character(64) NOT NULL,
                "family_id" uuid NOT NULL,
                "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
                "rotated_at" TIMESTAMP WITH TIME ZONE,
                "revoked_at" TIMESTAMP WITH TIME ZONE,
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_refresh_tokens_token_hash" UNIQUE ("token_hash"),
                CONSTRAINT "PK_refresh_tokens" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_refresh_tokens_user_id" ON "refresh_tokens" ("user_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_refresh_tokens_family_id" ON "refresh_tokens" ("family_id")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."consent_accepted_as" AS ENUM('SELF', 'LEGAL_GUARDIAN')
        `);
    await queryRunner.query(`
            CREATE TABLE "legal_consents" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "user_id" uuid NOT NULL,
                "document_id" uuid NOT NULL,
                "accepted_as" "public"."consent_accepted_as" NOT NULL,
                "accepted_at" TIMESTAMP WITH TIME ZONE NOT NULL,
                "revoked_at" TIMESTAMP WITH TIME ZONE,
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "PK_legal_consents" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "UQ_legal_consents_active" ON "legal_consents" ("user_id", "document_id")
            WHERE "revoked_at" IS NULL
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."legal_document_type" AS ENUM('TERMS_AND_PRIVACY', 'CAMERA')
        `);
    await queryRunner.query(`
            CREATE TABLE "legal_documents" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "type" "public"."legal_document_type" NOT NULL,
                "version" character varying(20) NOT NULL,
                "title" character varying(150) NOT NULL,
                "body" text NOT NULL,
                "published_at" TIMESTAMP WITH TIME ZONE,
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_legal_documents_type_version" UNIQUE ("type", "version"),
                CONSTRAINT "PK_legal_documents" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."platform_role" AS ENUM('ADMIN', 'USER')
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."user_status" AS ENUM('ACTIVE', 'SUSPENDED', 'BANNED', 'DELETED')
        `);
    await queryRunner.query(`
            CREATE TABLE "users" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "user_code" character varying(10) NOT NULL,
                "first_name" character varying(80) NOT NULL,
                "last_name" character varying(80),
                "email" character varying(254) NOT NULL,
                "password_hash" character varying,
                "phone" character varying(20),
                "birth_date" date,
                "avatar_key" character varying,
                "platform_role" "public"."platform_role" NOT NULL DEFAULT 'USER',
                "status" "public"."user_status" NOT NULL DEFAULT 'ACTIVE',
                "deleted_at" TIMESTAMP WITH TIME ZONE,
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_users_email" UNIQUE ("email"),
                CONSTRAINT "UQ_users_user_code" UNIQUE ("user_code"),
                CONSTRAINT "CHK_users_email_lowercase" CHECK ("email" = lower("email")),
                CONSTRAINT "PK_users" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            ALTER TABLE "audit_logs"
            ADD CONSTRAINT "FK_audit_logs_actor_user_id" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "password_tokens"
            ADD CONSTRAINT "FK_password_tokens_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "refresh_tokens"
            ADD CONSTRAINT "FK_refresh_tokens_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "legal_consents"
            ADD CONSTRAINT "FK_legal_consents_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "legal_consents"
            ADD CONSTRAINT "FK_legal_consents_document_id" FOREIGN KEY ("document_id") REFERENCES "legal_documents"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    // Written by hand: TypeORM does not generate triggers. Makes audit_logs append only (DEC-47).
    await queryRunner.query(`
            CREATE FUNCTION "reject_audit_log_change"() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN
                RAISE EXCEPTION 'audit_logs is append only: % is not allowed', TG_OP;
            END;
            $$
        `);
    await queryRunner.query(`
            CREATE TRIGGER "TRG_audit_logs_append_only"
            BEFORE UPDATE OR DELETE OR TRUNCATE ON "audit_logs"
            FOR EACH STATEMENT EXECUTE FUNCTION "reject_audit_log_change"()
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "legal_consents" DROP CONSTRAINT "FK_legal_consents_document_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "legal_consents" DROP CONSTRAINT "FK_legal_consents_user_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "refresh_tokens" DROP CONSTRAINT "FK_refresh_tokens_user_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "password_tokens" DROP CONSTRAINT "FK_password_tokens_user_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "audit_logs" DROP CONSTRAINT "FK_audit_logs_actor_user_id"
        `);
    await queryRunner.query(`
            DROP TABLE "users"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."user_status"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."platform_role"
        `);
    await queryRunner.query(`
            DROP TABLE "legal_documents"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."legal_document_type"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."UQ_legal_consents_active"
        `);
    await queryRunner.query(`
            DROP TABLE "legal_consents"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."consent_accepted_as"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_refresh_tokens_family_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_refresh_tokens_user_id"
        `);
    await queryRunner.query(`
            DROP TABLE "refresh_tokens"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_password_tokens_user_id"
        `);
    await queryRunner.query(`
            DROP TABLE "password_tokens"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."password_token_purpose"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_audit_logs_institution_id_created_at"
        `);
    await queryRunner.query(`
            DROP TABLE "audit_logs"
        `);
    await queryRunner.query(`
            DROP FUNCTION "reject_audit_log_change"()
        `);
  }
}
