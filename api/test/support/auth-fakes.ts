import { randomUUID } from 'node:crypto';
import { AuditService } from '../../src/modules/audit/application/audit.service.js';
import type { AuditEntry } from '../../src/modules/audit/domain/audit-entry.js';
import { AuthenticateUseCase } from '../../src/modules/auth/application/authenticate.use-case.js';
import { ChangePasswordUseCase } from '../../src/modules/auth/application/change-password.use-case.js';
import { GetMeUseCase } from '../../src/modules/auth/application/get-me.use-case.js';
import { LoginUseCase } from '../../src/modules/auth/application/login.use-case.js';
import { LogoutUseCase } from '../../src/modules/auth/application/logout.use-case.js';
import { PasswordLinkService } from '../../src/modules/auth/application/password-link.service.js';
import { RefreshSessionUseCase } from '../../src/modules/auth/application/refresh-session.use-case.js';
import { RegisterUseCase } from '../../src/modules/auth/application/register.use-case.js';
import { RequestPasswordResetUseCase } from '../../src/modules/auth/application/request-password-reset.use-case.js';
import { SessionService } from '../../src/modules/auth/application/session.service.js';
import {
  ActivateAccountUseCase,
  PasswordLinkRedeemer,
  ResetPasswordUseCase,
} from '../../src/modules/auth/application/set-password.use-cases.js';
import type { PasswordTokenRepository } from '../../src/modules/auth/domain/password-token.repository.js';
import type { PasswordToken } from '../../src/modules/auth/domain/password-token.js';
import type { RefreshTokenRepository } from '../../src/modules/auth/domain/refresh-token.repository.js';
import type { RefreshToken } from '../../src/modules/auth/domain/refresh-token.js';
import { CameraConsentUseCase } from '../../src/modules/legal/application/camera-consent.use-case.js';
import { ConsentService } from '../../src/modules/legal/application/consent.service.js';
import { ClassroomAccessService } from '../../src/modules/classrooms/application/classroom-access.service.js';
import { ClassroomRequestService } from '../../src/modules/classrooms/application/classroom-request.service.js';
import { ClassroomService } from '../../src/modules/classrooms/application/classroom.service.js';
import { EnrollmentService } from '../../src/modules/classrooms/application/enrollment.service.js';
import { InstitutionAccessService } from '../../src/modules/institutions/application/institution-access.service.js';
import { InstitutionAdministrationService } from '../../src/modules/institutions/application/institution-administration.service.js';
import { InstitutionAdministratorsService } from '../../src/modules/institutions/application/institution-administrators.service.js';
import { InstitutionProfileService } from '../../src/modules/institutions/application/institution-profile.service.js';
import { MembershipService } from '../../src/modules/institutions/application/membership.service.js';
import { TeacherService } from '../../src/modules/institutions/application/teacher.service.js';
import type { LegalConsent } from '../../src/modules/legal/domain/legal-consent.js';
import {
  type LegalDocument,
  LegalDocumentType,
} from '../../src/modules/legal/domain/legal-document.js';
import { AccountService } from '../../src/modules/users/application/account.service.js';
import { ListUsersUseCase } from '../../src/modules/users/application/list-users.use-case.js';
import { UpdateProfileUseCase } from '../../src/modules/users/application/update-profile.use-case.js';
import { GetMyProfileUseCase } from '../../src/modules/users/application/get-my-profile.use-case.js';
import type { UserRepository } from '../../src/modules/users/domain/user.repository.js';
import {
  EmailTakenError,
  normalizeEmail,
  PlatformRole,
  type User,
  UserStatus,
} from '../../src/modules/users/domain/user.js';
import { UploadService } from '../../src/shared/application/upload.service.js';
import { ImageUploadService } from '../../src/shared/application/image-upload.service.js';
import type { FileStorage } from '../../src/shared/domain/file-storage.port.js';
import type { EmailMessage } from '../../src/shared/domain/email-sender.port.js';
import { createClassroomFakes } from './classroom-fakes.js';
import { createInstitutionFakes } from './institution-fakes.js';

const find = <T>(rows: T[], test: (row: T) => boolean) =>
  Promise.resolve(rows.find(test) ?? null);
const base = () => ({ id: randomUUID(), createdAt: new Date() });

/** Every use case over in-memory ports. Real concurrency is tested against PostgreSQL. */
export function createAuthFakes() {
  const clock = {
    time: new Date('2026-12-23T15:00:00Z'),
    now: () => clock.time,
    advance: (ms: number) => {
      clock.time = new Date(clock.time.getTime() + ms);
    },
  };
  const db = {
    users: [] as User[],
    refresh: [] as RefreshToken[],
    password: [] as PasswordToken[],
    consents: [] as LegalConsent[],
    documents: [] as LegalDocument[],
    audit: [] as AuditEntry[],
  };
  const emails: EmailMessage[] = [];
  const verified: string[] = [];

  const users: UserRepository = {
    create: (input) => {
      const email = normalizeEmail(input.email);
      if (db.users.some((user) => user.email === email)) {
        return Promise.reject(new EmailTakenError());
      }
      const user: User = {
        ...base(),
        ...input,
        email,
        phone: null,
        avatarKey: null,
        status: UserStatus.Active,
        deletedAt: null,
        updatedAt: new Date(),
      };
      db.users.push(user);
      return Promise.resolve({ ...user });
    },
    findById: (id) => find(db.users, (user) => user.id === id),
    findByEmail: async (email) => {
      const user = await find(
        db.users,
        (row) => row.email === normalizeEmail(email),
      );
      return user && { ...user };
    },
    findByCode: (code) => find(db.users, (user) => user.userCode === code),
    // A copy, like a row read from the database.
    lockById: async (id) => {
      const user = await find(db.users, (row) => row.id === id);
      return user && { ...user };
    },
    lockActiveAdministrators: () =>
      Promise.resolve(
        db.users.filter(
          (user) =>
            user.platformRole === PlatformRole.Admin &&
            user.status === UserStatus.Active,
        ),
      ),
    updateProfile: (id, changes) => {
      const user = db.users.find((row) => row.id === id);
      const present = Object.entries(changes).filter(
        ([, value]) => value !== undefined,
      );
      if (user) Object.assign(user, Object.fromEntries(present));
      return Promise.resolve();
    },
    updateStatus: (id, status, deletedAt) => {
      const user = db.users.find((row) => row.id === id);
      if (user) Object.assign(user, { status, deletedAt });
      return Promise.resolve();
    },
    search: () => Promise.resolve({ items: db.users, total: db.users.length }),
    updatePasswordHash: (id, passwordHash) => {
      for (const user of db.users) {
        if (user.id === id) user.passwordHash = passwordHash;
      }
      return Promise.resolve();
    },
  };
  const revoke = (test: (row: RefreshToken) => boolean, at: Date) => {
    for (const row of db.refresh) if (test(row)) row.revokedAt ??= at;
    return Promise.resolve();
  };
  const refreshTokens: RefreshTokenRepository = {
    create: (input) => {
      const row = { ...base(), ...input, rotatedAt: null, revokedAt: null };
      db.refresh.push(row);
      return Promise.resolve(row);
    },
    findByTokenHash: (hash) => find(db.refresh, (r) => r.tokenHash === hash),
    markRotated: (id, at) => {
      for (const row of db.refresh) if (row.id === id) row.rotatedAt = at;
      return Promise.resolve();
    },
    revokeFamily: (familyId, at) => revoke((r) => r.familyId === familyId, at),
    revokeAllOfUser: (userId, at) => revoke((r) => r.userId === userId, at),
  };
  const passwordTokens: PasswordTokenRepository = {
    create: (input) => {
      const row = { ...base(), ...input, usedAt: null };
      db.password.push(row);
      return Promise.resolve(row);
    },
    findByTokenHash: (hash) => find(db.password, (r) => r.tokenHash === hash),
    useAllOfUser: (userId, at) => {
      for (const row of db.password) {
        if (row.userId === userId) row.usedAt ??= at;
      }
      return Promise.resolve();
    },
  };
  const documents = {
    findCurrent: (type: LegalDocumentType) =>
      find(db.documents, (row) => row.type === type),
    create: () => Promise.reject(new Error('unused')),
    updateUnpublished: () => Promise.reject(new Error('unused')),
    findByTypeAndVersion: () => Promise.reject(new Error('unused')),
  };
  const consents = {
    create: (input: Omit<LegalConsent, 'id' | 'createdAt' | 'revokedAt'>) => {
      const row = { ...base(), ...input, revokedAt: null };
      db.consents.push(row);
      return Promise.resolve(row);
    },
    findActive: (userId: string, documentId: string) =>
      find(
        db.consents,
        (row) =>
          row.userId === userId &&
          row.documentId === documentId &&
          !row.revokedAt,
      ),
    listOfUser: (userId: string) =>
      Promise.resolve(
        db.consents
          .filter((row) => row.userId === userId)
          .map((consent) => ({
            consent,
            document: db.documents.find(
              (document) => document.id === consent.documentId,
            )!,
          })),
      ),
    revoke: (id: string, at: Date) => {
      for (const row of db.consents) if (row.id === id) row.revokedAt = at;
      return Promise.resolve();
    },
  };
  const hasher = {
    hash: (plain: string) => Promise.resolve(`hash:${plain}`),
    verify: (hash: string, plain: string) => {
      verified.push(hash);
      return Promise.resolve(hash === `hash:${plain}`);
    },
  };
  const accessTokens = {
    sign: ({ userId }: { userId: string }) =>
      Promise.resolve(`access:${userId}`),
    verify: (token: string) =>
      Promise.resolve(
        token.startsWith('access:') ? { userId: token.slice(7) } : null,
      ),
  };
  const files = new Map<string, { body: Uint8Array; contentType: string }>();
  const storage: FileStorage = {
    createUploadUrl: ({ key }) => Promise.resolve(`https://put/${key}`),
    createDownloadUrl: (key, ttl) =>
      Promise.resolve(`https://get/${key}?ttl=${ttl}`),
    stat: (key) => {
      const file = files.get(key);
      return Promise.resolve(
        file
          ? { sizeBytes: file.body.length, contentType: file.contentType }
          : null,
      );
    },
    read: (key) => Promise.resolve(files.get(key)?.body ?? new Uint8Array()),
    write: (key, body, contentType) => {
      files.set(key, { body, contentType });
      return Promise.resolve();
    },
    remove: (key) => Promise.resolve(files.delete(key)),
  };
  const uploads = new UploadService(storage);
  const images = new ImageUploadService(uploads);
  const transactions = { run: <T>(work: () => Promise<T>) => work() };
  const emailSender = {
    send: (message: EmailMessage) => {
      emails.push(message);
      return Promise.resolve(true);
    },
  };

  const publish = (type: LegalDocumentType): LegalDocument => {
    const document: LegalDocument = {
      ...base(),
      type,
      version: '1.0',
      title: 'Documento',
      body: 'Texto',
      publishedAt: clock.now(),
      updatedAt: clock.now(),
    };
    db.documents.push(document);
    return document;
  };

  const audit = new AuditService({
    append: (entry) => {
      db.audit.push(entry);
      return Promise.resolve();
    },
  });
  const terms = new ConsentService(documents, consents, audit, clock);
  const schools = createInstitutionFakes();
  const rooms = createClassroomFakes();
  const membershipService = new MembershipService(
    schools.institutions,
    schools.memberships,
    users,
    rooms.links,
    storage,
    audit,
    clock,
  );
  const links = new PasswordLinkService(
    passwordTokens,
    clock,
    'https://app.example.com',
  );
  const administrators = new InstitutionAdministratorsService(
    schools.institutions,
    schools.memberships,
    membershipService,
    users,
    links,
    audit,
    emailSender,
    transactions,
  );
  const access = new InstitutionAccessService(
    schools.institutions,
    schools.memberships,
  );
  const classroomAccess = new ClassroomAccessService(
    rooms.classrooms,
    rooms.enrollments,
    access,
  );
  const enrollmentService = new EnrollmentService(
    rooms.enrollments,
    rooms.requests,
    schools.memberships,
    membershipService,
    audit,
    clock,
  );
  const profiles = new GetMyProfileUseCase(
    documents,
    consents,
    storage,
    membershipService,
  );
  const sessions = new SessionService(
    refreshTokens,
    accessTokens,
    profiles,
    clock,
  );
  const redeemer = new PasswordLinkRedeemer(
    users,
    links,
    refreshTokens,
    hasher,
    transactions,
    clock,
  );

  return {
    clock,
    db,
    emails,
    verified,
    publish,
    links,
    terms,
    documents,
    register: new RegisterUseCase(
      users,
      terms,
      sessions,
      hasher,
      transactions,
      clock,
    ),
    login: new LoginUseCase(users, sessions, hasher, transactions, 'decoy'),
    refresh: new RefreshSessionUseCase(
      users,
      refreshTokens,
      sessions,
      transactions,
      clock,
    ),
    logout: new LogoutUseCase(users, refreshTokens, transactions, clock),
    authenticate: new AuthenticateUseCase(accessTokens, users),
    getMe: new GetMeUseCase(users, profiles),
    requestReset: new RequestPasswordResetUseCase(users, links, emailSender),
    reset: new ResetPasswordUseCase(redeemer),
    activate: new ActivateAccountUseCase(redeemer, terms),
    files,
    storage,
    images,
    users,
    changePassword: new ChangePasswordUseCase(
      users,
      refreshTokens,
      links,
      sessions,
      hasher,
      transactions,
      clock,
    ),
    accounts: new AccountService(
      users,
      refreshTokens,
      passwordTokens,
      membershipService,
      audit,
      hasher,
      transactions,
      clock,
    ),
    schools: schools.db,
    access,
    rooms: rooms.db,
    classroomAccess,
    classrooms: new ClassroomService(
      rooms.classrooms,
      rooms.enrollments,
      rooms.requests,
      schools.institutions,
      schools.memberships,
      access,
      classroomAccess,
      enrollmentService,
      audit,
      transactions,
      clock,
    ),
    classroomRequests: new ClassroomRequestService(
      rooms.classrooms,
      rooms.enrollments,
      rooms.requests,
      schools.institutions,
      schools.memberships,
      users,
      classroomAccess,
      enrollmentService,
      audit,
      transactions,
      clock,
    ),
    requestRepository: rooms.requests,
    administrators,
    institutions: new InstitutionAdministrationService(
      schools.institutions,
      schools.memberships,
      membershipService,
      administrators,
      audit,
      transactions,
    ),
    teachers: new TeacherService(
      schools.institutions,
      schools.memberships,
      membershipService,
      users,
      emailSender,
      transactions,
    ),
    institutionProfile: new InstitutionProfileService(
      schools.institutions,
      schools.memberships,
      images,
      storage,
      audit,
      transactions,
    ),
    listUsers: new ListUsersUseCase(users),
    profile: new UpdateProfileUseCase(
      users,
      images,
      storage,
      transactions,
      profiles,
    ),
    camera: new CameraConsentUseCase(
      users,
      documents,
      consents,
      terms,
      audit,
      transactions,
      clock,
    ),
  };
}
