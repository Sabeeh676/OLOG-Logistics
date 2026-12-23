export type AccountDeletionRequestView = {
  id: string;
  userId: string;
  employeeId: string | null;
  displayName: string;
  email: string;
  requestedAt: string;
};