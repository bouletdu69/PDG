export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
  };
}

export function createApiError(code: string, message: string): ApiErrorPayload {
  return {
    error: {
      code,
      message,
    },
  };
}
