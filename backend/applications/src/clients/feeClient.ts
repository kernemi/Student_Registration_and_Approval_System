// IFeeCreateAPI (uml-component-diagram-spec.md): the Application service calls
// the Payment service's internal approval hook when a registrar approves. The
// call carries the shared INTERNAL_API_KEY, never a user JWT, and the route is
// not exposed by the gateway.
export interface FeeCreateInput {
  studentId: string;
  applicationId: string;
  amount: number;
  description: string;
}

export interface FeeCreateClient {
  /** Idempotent: an existing fee for the application is returned, not duplicated. */
  createFee(input: FeeCreateInput): Promise<{ id: string }>;
}

export class FeeCreationError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = 'FeeCreationError';
  }
}

interface FeeResponse {
  id?: unknown;
}

export class HttpFeeCreateClient implements FeeCreateClient {
  constructor(
    private readonly baseUrl: string,
    private readonly internalApiKey: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async createFee(input: FeeCreateInput): Promise<{ id: string }> {
    const url = `${this.baseUrl.replace(/\/+$/, '')}/internal/fees`;

    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Internal-API-Key': this.internalApiKey,
        },
        body: JSON.stringify({
          student_id: input.studentId,
          application_id: input.applicationId,
          amount: input.amount,
          description: input.description,
        }),
      });
    } catch (error) {
      throw new FeeCreationError(
        `Could not reach the payment service: ${(error as Error).message}`,
      );
    }

    const payload = (await response.json().catch(() => undefined)) as
      | (FeeResponse & { error?: { message?: string } })
      | undefined;

    if (!response.ok) {
      throw new FeeCreationError(
        payload?.error?.message ?? `Fee creation failed with status ${response.status}`,
        response.status,
      );
    }
    if (!payload || typeof payload.id !== 'string') {
      throw new FeeCreationError('The payment service returned an invalid fee');
    }
    return { id: payload.id };
  }
}
