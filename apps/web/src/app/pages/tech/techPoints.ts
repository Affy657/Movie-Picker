import { ROUTES } from '@/app/routes';

export type TechFact =
  'problem' | 'solution' | 'check' | 'principle' | 'guards' | 'rollback' | 'control';

export type TechPointId =
  'concurrency' | 'hexagonal' | 'contract' | 'deletion' | 'delivery' | 'agents';

export type TechPoint = {
  id: TechPointId;
  facts: readonly TechFact[];
  code: readonly string[];
  page?: string;
};

const PROBLEM_SOLUTION_CHECK = ['problem', 'solution', 'check'] as const;

export const TECH_POINTS: readonly TechPoint[] = [
  {
    id: 'concurrency',
    facts: PROBLEM_SOLUTION_CHECK,
    code: [
      'apps/api-dotnet/MoviePicker.Api.IntegrationTests/EventCapacityRaceTests.cs',
      'apps/api-dotnet/MoviePicker.Api.Application/UseCases/EventViewTag/EventViewTagHandler.cs',
    ],
  },
  {
    id: 'hexagonal',
    facts: PROBLEM_SOLUTION_CHECK,
    code: [
      'docs/adr/0016-un-projet-par-couche.md',
      'apps/api-dotnet/MoviePicker.Api.Tests/Architecture/LayerDependencyTests.cs',
      'scripts/architecture/',
    ],
  },
  {
    id: 'contract',
    facts: PROBLEM_SOLUTION_CHECK,
    page: ROUTES.apiDocs,
    code: [
      'apps/api-dotnet/MoviePicker.Api.IntegrationTests/OpenApiContractTests.cs',
      'apps/web/src/shared/api/apiRoutes.ts',
      'scripts/check-contract-compat.mjs',
    ],
  },
  {
    id: 'deletion',
    facts: PROBLEM_SOLUTION_CHECK,
    code: [
      'apps/api-dotnet/MoviePicker.Api.Tests/Infrastructure/Persistence/Mongo/PersistedReferenceInventoryTests.cs',
      'apps/api-dotnet/MoviePicker.Api.IntegrationTests/DeleteAccountRollbackTests.cs',
    ],
  },
  {
    id: 'delivery',
    facts: ['principle', 'guards', 'rollback'],
    code: [
      '.github/workflows/ci-cd.yml',
      '.github/workflows/deploy.yml',
      '.github/workflows/rollback.yml',
    ],
  },
  {
    id: 'agents',
    facts: ['principle', 'control'],
    code: ['AGENTS.md', '.claude/skills/dev-feature/'],
  },
];
