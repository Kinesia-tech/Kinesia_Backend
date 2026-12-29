import type { AdministratorView } from '../application/institution-administrators.service.js';
import type { InstitutionView } from '../application/institution-profile.service.js';
import type { Member } from '../domain/membership.repository.js';
import type {
  AdministratorDto,
  InstitutionDto,
  MemberDto,
} from './institutions.dto.js';

export function toInstitutionDto(view: InstitutionView): InstitutionDto {
  return { ...view, createdAt: view.createdAt.toISOString() };
}

export function toMemberDto(member: Member): MemberDto {
  return { ...member, joinedAt: member.joinedAt.toISOString() };
}

export function toAdministratorDto(view: AdministratorView): AdministratorDto {
  return { ...view, joinedAt: view.joinedAt.toISOString() };
}
