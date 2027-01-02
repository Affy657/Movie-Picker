export const CSP_REPORTS_PER_PAGE = 5;

const INJECTED_BY_THE_BROWSER =
  /^(?:(?:chrome|moz|safari|safari-web|ms-browser)-extension:|webkit-masked-url:|https:\/\/connect\.facebook\.net(?:\/|$))/;

type ViolationDetails = Pick<
  SecurityPolicyViolationEvent,
  'effectiveDirective' | 'blockedURI' | 'disposition' | 'sourceFile'
>;

class ContentSecurityPolicyViolation extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ContentSecurityPolicyViolation';
  }
}

function blockedSource(blockedURI: string): string {
  try {
    return new URL(blockedURI).origin;
  } catch {
    return blockedURI;
  }
}

export function describeViolation(violation: ViolationDetails): string | null {
  if (violation.disposition === 'report') return null;
  const blocked = violation.blockedURI ?? '';
  if (
    [blocked, violation.sourceFile ?? ''].some((address) => INJECTED_BY_THE_BROWSER.test(address))
  )
    return null;
  return `${violation.effectiveDirective} blocked ${blockedSource(blocked) || 'inline'}`;
}

export function reportContentSecurityPolicyViolations(
  target: Pick<EventTarget, 'addEventListener'>,
  report: (error: Error) => void
): void {
  const reported = new Set<string>();
  target.addEventListener('securitypolicyviolation', (event) => {
    if (reported.size >= CSP_REPORTS_PER_PAGE) return;
    const message = describeViolation(event as SecurityPolicyViolationEvent);
    if (message === null || reported.has(message)) return;
    reported.add(message);
    report(new ContentSecurityPolicyViolation(message));
  });
}
