import { pathToFileURL } from 'node:url';

const HOST = 'https://sonarcloud.io';
const PROJECT = 'Affy657_Movie-Picker';

export function scopeQuery({ branch, pullRequest }) {
  return pullRequest
    ? `&pullRequest=${encodeURIComponent(pullRequest)}`
    : `&branch=${encodeURIComponent(branch)}`;
}

export function failingConditionLines(project) {
  return (project.conditions ?? [])
    .filter((condition) => condition.status !== 'OK')
    .map(
      (condition) =>
        `::error::${condition.metricKey} = ${condition.actualValue} ` +
        `(threshold ${condition.comparator} ${condition.errorThreshold})`
    );
}

export function issueLines(issues) {
  return issues.map(
    (issue) =>
      `::error::${issue.rule} ${issue.type ?? ''} ${issue.severity ?? ''} ` +
      `${issue.component}:${issue.line ?? '?'} ${issue.message}`
  );
}

function measureOf(component, key) {
  const measure = (component.measures ?? []).find((m) => m.metricKey === key);
  if (!measure) return null;
  return measure.value ?? measure.period?.value ?? measure.periods?.[0]?.value ?? null;
}

export function duplicatedFiles(tree) {
  return (tree.components ?? [])
    .map((component) => ({
      path: component.path,
      fresh: measureOf(component, 'new_duplicated_lines'),
      total: measureOf(component, 'duplicated_lines'),
      density: measureOf(component, 'duplicated_lines_density'),
    }))
    .filter((row) => row.fresh !== null || row.total !== null)
    .map(
      (row) => `  ${row.fresh ?? '-'} / ${row.total ?? '-'} / ${row.density ?? '-'}%  ${row.path}`
    );
}

async function readJson(url, headers) {
  const body = await (await fetch(url, { headers })).text();
  try {
    return JSON.parse(body);
  } catch {
    console.log(`Unreadable SonarCloud response: ${body.slice(0, 500)}`);
    return null;
  }
}

async function explainFailure() {
  const scope = scopeQuery({
    branch: process.env.BRANCH_NAME ?? '',
    pullRequest: process.env.PR_NUMBER ?? '',
  });
  const headers = {
    Authorization: `Basic ${Buffer.from(`${process.env.SONAR_TOKEN ?? ''}:`).toString('base64')}`,
  };

  const status = await readJson(
    `${HOST}/api/qualitygates/project_status?projectKey=${PROJECT}${scope}`,
    headers
  );
  const project = status?.projectStatus;
  if (!project) {
    console.log(`No projectStatus: ${JSON.stringify(status).slice(0, 500)}`);
    return;
  }
  console.log(`Quality Gate: ${project.status}`);

  const failing = failingConditionLines(project);
  if (failing.length === 0) {
    console.log('No failing condition: the failure is probably technical.');
    return;
  }
  failing.forEach((line) => console.log(line));

  const issues = await readJson(
    `${HOST}/api/issues/search?componentKeys=${PROJECT}${scope}&resolved=false&inNewCodePeriod=true&ps=50`,
    headers
  );
  issueLines(issues?.issues ?? []).forEach((line) => console.log(line));

  if (
    !(project.conditions ?? []).some((c) => c.status !== 'OK' && c.metricKey.includes('duplicated'))
  ) {
    return;
  }
  const tree = await readJson(
    `${HOST}/api/measures/component_tree?component=${PROJECT}${scope}` +
      '&metricKeys=new_duplicated_lines,duplicated_lines,duplicated_lines_density' +
      '&qualifiers=FIL&s=metric&metricSort=duplicated_lines&asc=false&ps=20',
    headers
  );
  const rows = duplicatedFiles(tree ?? {});
  if (rows.length === 0) {
    console.log('No per-file measure.');
    return;
  }
  console.log('Most duplicated files (new / total / density):');
  rows.forEach((line) => console.log(line));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await explainFailure();
