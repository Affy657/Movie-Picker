import { vi } from 'vitest';

export type FakeWebAuthn = {
  create: ReturnType<typeof vi.fn>;
  get: ReturnType<typeof vi.fn>;
  restore: () => void;
};

function buffer(...values: number[]): ArrayBuffer {
  return new Uint8Array(values).buffer;
}

export function fakeAttestation(id = 'Cg') {
  return {
    id,
    rawId: buffer(10),
    type: 'public-key',
    response: {
      clientDataJSON: buffer(1),
      attestationObject: buffer(2),
      getTransports: () => ['internal'],
    },
    getClientExtensionResults: () => ({}),
  };
}

export function fakeAssertion(id = 'Cg') {
  return {
    id,
    rawId: buffer(10),
    type: 'public-key',
    response: {
      clientDataJSON: buffer(1),
      authenticatorData: buffer(2),
      signature: buffer(3),
      userHandle: buffer(4),
    },
    getClientExtensionResults: () => ({}),
  };
}

export function browserRefusal(name = 'NotAllowedError'): DOMException {
  return new DOMException('The operation either timed out or was not allowed.', name);
}

export const PASSKEY_REQUEST_OPTIONS = JSON.stringify({
  challenge: 'AAAA',
  rpId: 'localhost',
  allowCredentials: [],
  userVerification: 'required',
});

export const PASSKEY_CREATION_OPTIONS = JSON.stringify({
  rp: { id: 'localhost', name: 'Movie Picker' },
  user: { id: 'AQID', name: 'lea@test.local', displayName: 'Léa' },
  challenge: 'AAAA',
  pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
  authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
  excludeCredentials: [],
});

export function installFakeWebAuthn(
  statics: Record<string, unknown> = {}
): FakeWebAuthn {
  const create = vi.fn();
  const get = vi.fn();
  class FakePublicKeyCredential {}
  Object.assign(FakePublicKeyCredential, statics);
  vi.stubGlobal('PublicKeyCredential', FakePublicKeyCredential);
  Object.defineProperty(navigator, 'credentials', {
    configurable: true,
    value: { create, get },
  });
  return {
    create,
    get,
    restore: () => {
      vi.unstubAllGlobals();
      Object.defineProperty(navigator, 'credentials', { configurable: true, value: undefined });
    },
  };
}
