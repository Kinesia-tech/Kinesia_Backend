import type { ClassroomRequestType } from './classroom-request.js';

export const CLASSROOM_LINKS = Symbol('CLASSROOM_LINKS');

/** What `institutions` needs, so a membership never ends leaving someone inside a classroom. */
export interface ClassroomLinks {
  /** Stops teaching and studying everywhere. Returns the classrooms it left. */
  endAllOfMembership(
    membershipId: string,
    at: Date,
  ): Promise<{ taught: string[]; studied: string[] }>;
  /** Without an institution, the pending requests of the person everywhere. */
  cancelPendingRequests(
    filter: {
      userId: string;
      institutionId?: string;
      type?: ClassroomRequestType;
    },
    cancelledBy: string,
    at: Date,
  ): Promise<void>;
}
