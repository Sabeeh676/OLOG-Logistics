export type ApiSuccessResponse<T> = {
  success: true;
  data: T;
};

export type ApiErrorResponse = {
  error: string;
  details?: unknown;
};

export type PaginatedQuery = {
  page?: number;
  limit?: number;
};
