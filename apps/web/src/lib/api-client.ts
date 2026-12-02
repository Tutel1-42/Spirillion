import type {
  ApiError,
  ArchiveListResponse,
  DailyPuzzleResponse,
  GuessResponse,
  NextRoundResponse,
  RevealResponse,
  SessionState,
  StartSessionRequest,
  SubmitFeedbackRequest,
  SubmitFeedbackResponse,
} from "@spirillion/shared";

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `key-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    credentials: "same-origin",
  });

  if (!response.ok) {
    let parsedError: ApiError | null = null;
    try {
      parsedError = (await response.json()) as ApiError;
    } catch {
      parsedError = null;
    }

    if (parsedError?.error) {
      throw new ApiClientError(
        response.status,
        parsedError.error.code,
        parsedError.error.message,
        parsedError.error.details,
      );
    }

    throw new ApiClientError(
      response.status,
      "HTTP_ERROR",
      `Request failed with status ${response.status}`,
    );
  }

  return (await response.json()) as T;
}

export function fetchDailyPuzzle(): Promise<DailyPuzzleResponse> {
  return requestJson<DailyPuzzleResponse>("/api/v1/puzzles/daily", {
    method: "GET",
    cache: "no-store",
  });
}

export function fetchArchivePuzzles(): Promise<ArchiveListResponse> {
  return requestJson<ArchiveListResponse>("/api/v1/puzzles/archive", {
    method: "GET",
    cache: "no-store",
  });
}

export function startSession(payload: StartSessionRequest): Promise<SessionState> {
  return requestJson<SessionState>("/api/v1/sessions", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function submitGuess(
  sessionId: string,
  input: string,
  idempotencyKey: string,
): Promise<GuessResponse> {
  return requestJson<GuessResponse>(
    `/api/v1/sessions/${encodeURIComponent(sessionId)}/guess`,
    {
      method: "POST",
      body: JSON.stringify({ input, idempotencyKey }),
    },
  );
}

export function submitTimeout(
  sessionId: string,
  skip: boolean,
  idempotencyKey: string,
): Promise<GuessResponse> {
  return requestJson<GuessResponse>(
    `/api/v1/sessions/${encodeURIComponent(sessionId)}/timeout`,
    {
      method: "POST",
      body: JSON.stringify({ skip, idempotencyKey }),
    },
  );
}

export function advanceNextRound(sessionId: string): Promise<NextRoundResponse> {
  return requestJson<NextRoundResponse>(
    `/api/v1/sessions/${encodeURIComponent(sessionId)}/next-round`,
    {
      method: "POST",
      body: JSON.stringify({}),
    },
  );
}

export function fetchReveal(sessionId: string): Promise<RevealResponse> {
  return requestJson<RevealResponse>(
    `/api/v1/sessions/${encodeURIComponent(sessionId)}/reveal`,
    {
      method: "GET",
      cache: "no-store",
    },
  );
}

export function submitRunFeedback(
  sessionId: string,
  payload: SubmitFeedbackRequest,
): Promise<SubmitFeedbackResponse> {
  return requestJson<SubmitFeedbackResponse>(
    `/api/v1/sessions/${encodeURIComponent(sessionId)}/feedback`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}
