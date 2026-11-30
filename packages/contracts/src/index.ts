/** Only infrastructure contracts are implemented in the foundation. */
export type LivenessResponse = { status: 'ok' };
export type ReadinessResponse = { status: 'ready' | 'not_ready' };
