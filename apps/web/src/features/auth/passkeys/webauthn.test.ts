import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PasskeyCeremonyError,
  createPasskey,
  forgetUnknownPasskey,
  fromBase64Url,
  getPasskey,
  passkeyAutofillAvailable,
  passkeysSupported,
  toBase64Url,
} from '@/features/auth/passkeys/webauthn';

const CREATION = JSON.stringify({
  rp: { id: 'movie-picker.fr', name: 'Movie Picker' },
  user: { id: 'AQID', name: 'lea@example.com', displayName: 'Léa' },
  challenge: 'ZpAUr5ab102yUCTxwNN1tw',
  pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
  timeout: 300000,
  attestation: 'none',
  authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
  excludeCredentials: [{ type: 'public-key', id: 'CQk' }],
  hints: [],
  attestationFormats: [],
});

const REQUEST = JSON.stringify({
  challenge: 'Mgp363xs4SXXvjmfw20Www',
  timeout: 300000,
  rpId: 'movie-picker.fr',
  allowCredentials: [],
  userVerification: 'required',
});

function bytes(...values: number[]): ArrayBuffer {
  return new Uint8Array(values).buffer;
}

function domError(name: string): DOMException {
  return new DOMException('browser said no', name);
}

const create = vi.fn();
const get = vi.fn();

function firstArg<T>(mock: ReturnType<typeof vi.fn>): T {
  return mock.mock.calls.at(0)?.at(0) as T;
}

class FakePublicKeyCredential {}

function installWebAuthn(extra: Record<string, unknown> = {}) {
  Object.assign(FakePublicKeyCredential, extra);
  vi.stubGlobal('PublicKeyCredential', FakePublicKeyCredential);
  Object.defineProperty(navigator, 'credentials', {
    configurable: true,
    value: { create, get },
  });
}

describe('webauthn', () => {
  beforeEach(() => {
    create.mockReset();
    get.mockReset();
    installWebAuthn();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    for (const key of Object.keys(FakePublicKeyCredential))
      delete (FakePublicKeyCredential as unknown as Record<string, unknown>)[key];
    Object.defineProperty(navigator, 'credentials', { configurable: true, value: undefined });
  });

  it('round-trips base64url without padding', () => {
    const buffer = bytes(0xfb, 0xff, 0x00, 0x10);

    expect(toBase64Url(buffer)).toBe('-_8AEA');
    expect(new Uint8Array(fromBase64Url('-_8AEA'))).toEqual(new Uint8Array(buffer));
  });

  it('knows when the browser has no passkeys', () => {
    vi.stubGlobal('PublicKeyCredential', undefined);

    expect(passkeysSupported()).toBe(false);
  });

  it('offers the autofill only when the browser says so', async () => {
    expect(await passkeyAutofillAvailable()).toBe(false);

    installWebAuthn({ isConditionalMediationAvailable: () => Promise.resolve(true) });
    expect(await passkeyAutofillAvailable()).toBe(true);

    installWebAuthn({ isConditionalMediationAvailable: () => Promise.reject(new Error('x')) });
    expect(await passkeyAutofillAvailable()).toBe(false);
  });

  it('creates a passkey from the server options and sends it back as JSON', async () => {
    create.mockResolvedValue({
      id: 'Cg',
      rawId: bytes(10),
      type: 'public-key',
      response: {
        clientDataJSON: bytes(1),
        attestationObject: bytes(2),
        getTransports: () => ['internal', 'hybrid'],
      },
      getClientExtensionResults: () => ({ credProps: { rk: true } }),
    });

    const credential = JSON.parse(await createPasskey(CREATION));

    const { publicKey } = firstArg<{ publicKey: PublicKeyCredentialCreationOptions }>(create);
    expect(new Uint8Array(publicKey.user.id as ArrayBuffer)).toEqual(new Uint8Array([1, 2, 3]));
    expect(publicKey.rp).toEqual({ id: 'movie-picker.fr', name: 'Movie Picker' });
    expect(publicKey.authenticatorSelection?.residentKey).toBe('required');
    expect(new Uint8Array(publicKey.excludeCredentials?.at(0)?.id as ArrayBuffer)).toEqual(
      new Uint8Array([9, 9])
    );
    expect(publicKey).not.toHaveProperty('hints');
    expect(credential).toEqual({
      id: 'Cg',
      rawId: 'Cg',
      type: 'public-key',
      response: {
        clientDataJSON: 'AQ',
        attestationObject: 'Ag',
        transports: ['internal', 'hybrid'],
      },
      clientExtensionResults: { credProps: { rk: true } },
    });
  });

  it.each([
    ['NotAllowedError', 'cancelled'],
    ['AbortError', 'cancelled'],
    ['InvalidStateError', 'alreadyRegistered'],
    ['SecurityError', 'failed'],
  ])('tells a %s apart when creating', async (name, failure) => {
    create.mockRejectedValue(domError(name));

    const error = await createPasskey(CREATION).catch((e: unknown) => e);

    expect(PasskeyCeremonyError.is(error, failure as never)).toBe(true);
  });

  it('refuses to create a passkey without WebAuthn', async () => {
    vi.stubGlobal('PublicKeyCredential', undefined);

    await expect(createPasskey(CREATION)).rejects.toSatisfy((e) =>
      PasskeyCeremonyError.is(e, 'unsupported')
    );
  });

  it('reads an assertion, with its user handle, in the autofill mode when asked', async () => {
    const controller = new AbortController();
    get.mockResolvedValue({
      id: 'Cg',
      rawId: bytes(10),
      type: 'public-key',
      response: {
        clientDataJSON: bytes(1),
        authenticatorData: bytes(2),
        signature: bytes(3),
        userHandle: bytes(4),
      },
      getClientExtensionResults: () => ({}),
    });

    const assertion = JSON.parse(
      await getPasskey(REQUEST, { conditional: true, signal: controller.signal })
    );

    const request = firstArg<CredentialRequestOptions>(get);
    expect(request.mediation).toBe('conditional');
    expect(request.signal).toBe(controller.signal);
    expect(request.publicKey?.rpId).toBe('movie-picker.fr');
    expect(request.publicKey?.userVerification).toBe('required');
    expect(assertion.response).toEqual({
      clientDataJSON: 'AQ',
      authenticatorData: 'Ag',
      signature: 'Aw',
      userHandle: 'BA',
    });
  });

  it('asks for a modal assertion by default and treats a dismissal as a cancel', async () => {
    get.mockRejectedValue(domError('NotAllowedError'));

    const error = await getPasskey(REQUEST).catch((e: unknown) => e);

    expect(firstArg<CredentialRequestOptions>(get).mediation).toBeUndefined();
    expect(PasskeyCeremonyError.is(error, 'cancelled')).toBe(true);
  });

  it('asks the manager to forget a passkey the server no longer knows, when it can', async () => {
    const signalUnknownCredential = vi.fn().mockResolvedValue(undefined);
    installWebAuthn({ signalUnknownCredential });

    await forgetUnknownPasskey(REQUEST, JSON.stringify({ id: 'Cg' }));

    expect(signalUnknownCredential).toHaveBeenCalledWith({
      rpId: 'movie-picker.fr',
      credentialId: 'Cg',
    });
  });

  it('says nothing when the browser cannot forget a passkey', async () => {
    await expect(forgetUnknownPasskey(REQUEST, '{"id":"Cg"}')).resolves.toBeUndefined();
  });
});
