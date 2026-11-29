export type PasskeyFailure = 'cancelled' | 'alreadyRegistered' | 'unsupported' | 'failed';

export class PasskeyCeremonyError extends Error {
  readonly failure: PasskeyFailure;

  constructor(failure: PasskeyFailure) {
    super(`passkey_${failure}`);
    this.name = 'PasskeyCeremonyError';
    this.failure = failure;
  }

  static is(error: unknown, failure?: PasskeyFailure): error is PasskeyCeremonyError {
    return (
      error instanceof PasskeyCeremonyError && (failure === undefined || error.failure === failure)
    );
  }
}

type CredentialDescriptorJson = { type?: string; id: string; transports?: string[] };

type CreationOptionsJson = {
  rp: PublicKeyCredentialRpEntity;
  user: { id: string; name: string; displayName: string };
  challenge: string;
  pubKeyCredParams: PublicKeyCredentialParameters[];
  timeout?: number;
  attestation?: AttestationConveyancePreference;
  authenticatorSelection?: AuthenticatorSelectionCriteria;
  excludeCredentials?: CredentialDescriptorJson[];
};

type RequestOptionsJson = {
  challenge: string;
  timeout?: number;
  rpId?: string;
  allowCredentials?: CredentialDescriptorJson[];
  userVerification?: UserVerificationRequirement;
};

type ConditionalCheck = { isConditionalMediationAvailable?: () => Promise<boolean> };

type UnknownCredentialSignal = {
  signalUnknownCredential?: (credential: { rpId: string; credentialId: string }) => Promise<void>;
};

export function passkeysSupported(): boolean {
  return (
    typeof globalThis.PublicKeyCredential === 'function' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.credentials?.create === 'function' &&
    typeof navigator.credentials.get === 'function'
  );
}

export async function passkeyAutofillAvailable(): Promise<boolean> {
  if (!passkeysSupported()) return false;
  const check = (globalThis.PublicKeyCredential as unknown as ConditionalCheck)
    .isConditionalMediationAvailable;
  if (typeof check !== 'function') return false;
  try {
    return await check.call(globalThis.PublicKeyCredential);
  } catch {
    return false;
  }
}

export function fromBase64Url(value: string): ArrayBuffer {
  const base64 = value.replaceAll('-', '+').replaceAll('_', '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.codePointAt(i) ?? 0;
  return bytes.buffer;
}

export function toBase64Url(buffer: ArrayBuffer | ArrayBufferView): string {
  const bytes =
    buffer instanceof ArrayBuffer
      ? new Uint8Array(buffer)
      : new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  let binary = '';
  for (const byte of bytes) binary += String.fromCodePoint(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function toDescriptor(descriptor: CredentialDescriptorJson): PublicKeyCredentialDescriptor {
  return {
    type: 'public-key',
    id: fromBase64Url(descriptor.id),
    ...(descriptor.transports
      ? { transports: descriptor.transports as AuthenticatorTransport[] }
      : {}),
  };
}

function failureOf(error: unknown, creating: boolean): PasskeyFailure {
  const name = error instanceof Error || error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError' || name === 'AbortError') return 'cancelled';
  if (creating && name === 'InvalidStateError') return 'alreadyRegistered';
  return 'failed';
}

function extensionResults(credential: PublicKeyCredential): AuthenticationExtensionsClientOutputs {
  try {
    return credential.getClientExtensionResults();
  } catch {
    return {};
  }
}

export async function createPasskey(optionsJson: string): Promise<string> {
  if (!passkeysSupported()) throw new PasskeyCeremonyError('unsupported');
  const options = JSON.parse(optionsJson) as CreationOptionsJson;
  const publicKey: PublicKeyCredentialCreationOptions = {
    rp: options.rp,
    user: { ...options.user, id: fromBase64Url(options.user.id) },
    challenge: fromBase64Url(options.challenge),
    pubKeyCredParams: options.pubKeyCredParams,
    timeout: options.timeout,
    attestation: options.attestation,
    authenticatorSelection: options.authenticatorSelection,
    excludeCredentials: (options.excludeCredentials ?? []).map(toDescriptor),
  };
  let credential: PublicKeyCredential | null;
  try {
    credential = (await navigator.credentials.create({ publicKey })) as PublicKeyCredential | null;
  } catch (error) {
    throw new PasskeyCeremonyError(failureOf(error, true));
  }
  if (!credential) throw new PasskeyCeremonyError('cancelled');
  const response = credential.response as AuthenticatorAttestationResponse;
  return JSON.stringify({
    id: credential.id,
    rawId: toBase64Url(credential.rawId),
    type: credential.type,
    response: {
      clientDataJSON: toBase64Url(response.clientDataJSON),
      attestationObject: toBase64Url(response.attestationObject),
      transports: typeof response.getTransports === 'function' ? response.getTransports() : [],
    },
    clientExtensionResults: extensionResults(credential),
  });
}

type GetPasskeyOptions = { conditional?: boolean; signal?: AbortSignal };

export async function getPasskey(
  optionsJson: string,
  { conditional = false, signal }: GetPasskeyOptions = {}
): Promise<string> {
  if (!passkeysSupported()) throw new PasskeyCeremonyError('unsupported');
  const options = JSON.parse(optionsJson) as RequestOptionsJson;
  const publicKey: PublicKeyCredentialRequestOptions = {
    challenge: fromBase64Url(options.challenge),
    timeout: options.timeout,
    rpId: options.rpId,
    allowCredentials: (options.allowCredentials ?? []).map(toDescriptor),
    userVerification: options.userVerification,
  };
  let credential: PublicKeyCredential | null;
  try {
    credential = (await navigator.credentials.get({
      publicKey,
      signal,
      ...(conditional ? { mediation: 'conditional' as CredentialMediationRequirement } : {}),
    })) as PublicKeyCredential | null;
  } catch (error) {
    throw new PasskeyCeremonyError(failureOf(error, false));
  }
  if (!credential) throw new PasskeyCeremonyError('cancelled');
  const response = credential.response as AuthenticatorAssertionResponse;
  return JSON.stringify({
    id: credential.id,
    rawId: toBase64Url(credential.rawId),
    type: credential.type,
    response: {
      clientDataJSON: toBase64Url(response.clientDataJSON),
      authenticatorData: toBase64Url(response.authenticatorData),
      signature: toBase64Url(response.signature),
      userHandle: response.userHandle ? toBase64Url(response.userHandle) : null,
    },
    clientExtensionResults: extensionResults(credential),
  });
}

export async function forgetUnknownPasskey(optionsJson: string, credentialJson: string) {
  const signal = (globalThis.PublicKeyCredential as unknown as UnknownCredentialSignal | undefined)
    ?.signalUnknownCredential;
  if (typeof signal !== 'function') return;
  try {
    const { rpId } = JSON.parse(optionsJson) as RequestOptionsJson;
    const { id } = JSON.parse(credentialJson) as { id: string };
    if (rpId) await signal.call(globalThis.PublicKeyCredential, { rpId, credentialId: id });
  } catch {
    return;
  }
}
