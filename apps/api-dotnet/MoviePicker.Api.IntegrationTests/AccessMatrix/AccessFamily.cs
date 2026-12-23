namespace MoviePicker.Api.IntegrationTests.AccessMatrix;

internal sealed record AccessFamily(
    Func<AccessWorld, Task<AccessScene>> OpenSceneAsync,
    IReadOnlyDictionary<string, AccessProbe> Probes)
{
    private static readonly Dictionary<string, AccessFamily> ByTitle =
        new Dictionary<string, AccessFamily>(StringComparer.Ordinal)
        {
            ["Pages et catalogue"] = CatalogProbes.Family,
            ["Connexion"] = SignInProbes.Family,
            ["Mon compte"] = AccountProbes.Family,
            ["Ce qui appartient à un compte"] = BelongingProbes.Family,
            ["Profils"] = ProfileProbes.Family,
            ["Soirées"] = NightProbes.Family,
            ["Groupes d'amis"] = GroupProbes.Family,
            ["Listes de films"] = ListProbes.Family,
            ["Console d'administration"] = AdminProbes.Family,
            ["Services signés"] = MachineProbes.Family,
            ["Assistants"] = AssistantProbes.Family
        };

    public static IEnumerable<AccessFamily> All => ByTitle.Values;

    public static AccessFamily Of(AccessCase entry) => ByTitle[entry.Family];

    public AccessProbe ProbeOf(AccessCase entry) => Probes.GetValueOrDefault(entry.Key, AccessProbe.Plain);

    public static Task<AccessScene> EmptySceneAsync(AccessWorld world) => Task.FromResult(new AccessScene(world));
}
