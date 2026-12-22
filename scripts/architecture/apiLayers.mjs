const USING_PREFIX = String.raw`^\s*(?:global\s+)?using\s+(?:static\s+)?`;
const NAMESPACE = String.raw`(?:global::)?([A-Za-z_][\w.]*)`;
const USING_RE = new RegExp(String.raw`${USING_PREFIX}${NAMESPACE}\s*;`, 'gm');
const USING_ALIAS_RE = new RegExp(String.raw`${USING_PREFIX}[A-Za-z_]\w*\s*=\s*${NAMESPACE}`, 'gm');
const USING_LINE_RE = new RegExp(String.raw`${USING_PREFIX}.*$`, 'gm');
const CSHARP_STRING_RE = /"(?:[^"\\\n]|\\.)*"/g;
const QUALIFIED_NAME_RE = /(?<![\w.])(?:global::)?([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)+)/g;

const FORBIDDEN_IN_A_CONTROLLER = [
  /^MongoDB(\.|$)/,
  /^MoviePicker\.Api\.Infrastructure\.Persistence(\.|$)/,
];
const MESSAGE = 'a controller goes through a use case, never through persistence';

function usingsIn(text) {
  return [...text.matchAll(USING_RE), ...text.matchAll(USING_ALIAS_RE)].map((m) => m[1]);
}

function codeOf(text) {
  return text.replace(CSHARP_STRING_RE, '""').replace(USING_LINE_RE, '');
}

function qualifiedNamesIn(code) {
  return [...code.matchAll(QUALIFIED_NAME_RE)].map((m) => m[1]);
}

export function controllerLayerViolations(path, text) {
  const isForbidden = (ns) => FORBIDDEN_IN_A_CONTROLLER.some((re) => re.test(ns));
  const usings = usingsIn(text)
    .filter(isForbidden)
    .map((ns) => `${path}: using ${ns}, ${MESSAGE}`);
  const qualified = qualifiedNamesIn(codeOf(text))
    .filter(isForbidden)
    .map((name) => `${path}: ${name}, ${MESSAGE}`);
  return [...usings, ...qualified];
}
