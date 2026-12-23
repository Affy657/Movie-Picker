using System.Reflection;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Infrastructure.Persistence.Mongo;
using NetArchTest.Rules;
using Xunit;

namespace MoviePicker.Api.Tests.Architecture;

public sealed class LayerDependencyTests
{
    private const string Domain = "MoviePicker.Api.Domain";
    private const string Application = "MoviePicker.Api.Application";
    private const string Controllers = "MoviePicker.Api.Controllers";
    private const string Infrastructure = "MoviePicker.Api.Infrastructure";
    private const string Persistence = "MoviePicker.Api.Infrastructure.Persistence";
    private const string Host = "MoviePicker.Api";
    private const string Configuration = "MoviePicker.Api.Configuration";
    private const string BaseLibrary = "System";
    private const string AddedByCoverageInstrumentation = "netstandard";
    private const string MongoDriver = "MongoDB";
    private const string AspNetCore = "Microsoft.AspNetCore";

    private static readonly Assembly[] Api = [typeof(Program).Assembly, typeof(MongoRepositoryRegistration).Assembly, typeof(IEventRepository).Assembly, typeof(Errors).Assembly];

    private static readonly string[] SharedWithTheHost =
        [Infrastructure, $"{Infrastructure}.Assistants", $"{Infrastructure}.Development", $"{Infrastructure}.Observability", $"{Infrastructure}.Security", $"{Infrastructure}.Web"];

    [Fact]
    public void Domain_ReferencesTheBaseLibraryOnly()
        => Assert.All(
            ReferencesOf(typeof(Errors).Assembly).Except([AddedByCoverageInstrumentation]),
            name => Assert.StartsWith(BaseLibrary, name, StringComparison.Ordinal));

    [Fact]
    public void Application_ReferencesNeitherTheWebFrameworkNorTheDatabase()
        => Assert.DoesNotContain(ReferencesOf(typeof(IEventRepository).Assembly), IsWebOrDatabase);

    [Fact]
    public void TheReferenceRulesSeeTheAssembliesTheyForbid()
    {
        var references = ReferencesOf(typeof(MongoRepositoryRegistration).Assembly);

        Assert.Contains(references, name => name.StartsWith(MongoDriver, StringComparison.Ordinal));
        Assert.Contains(references, name => name.StartsWith(AspNetCore, StringComparison.Ordinal));
        Assert.Contains(Application, references);
    }

    [Fact]
    public void Controllers_GoThroughAUseCaseNeverThroughPersistence()
    {
        var result = Types.InAssembly(typeof(Program).Assembly)
            .That().ResideInNamespace(Controllers)
            .ShouldNot().HaveDependencyOnAny(MongoDriver, Persistence)
            .GetResult();

        Assert.True(result.IsSuccessful, $"Layer rule broken by: {string.Join(", ", result.FailingTypeNames ?? [])}");
    }

    [Fact]
    public void TheControllerRuleSeesTheControllers()
        => Assert.NotEmpty(Types.InAssembly(typeof(Program).Assembly)
            .That().ResideInNamespace(Controllers)
            .And().HaveDependencyOn(AspNetCore)
            .GetTypes());

    [Fact]
    public void EveryType_LivesInTheProjectItsNamespaceNames()
    {
        var misplaced = Api
            .SelectMany(assembly => assembly.GetTypes())
            .Where(type => !type.IsNested && type.Namespace is not null && type.Namespace.StartsWith(Host, StringComparison.Ordinal))
            .Where(type => !ProjectsOf(type.Namespace!).Contains(type.Assembly.GetName().Name))
            .Select(type => $"{type.FullName} is compiled in {type.Assembly.GetName().Name}")
            .ToArray();

        Assert.True(misplaced.Length == 0, string.Join(Environment.NewLine, misplaced));
    }

    [Theory]
    [InlineData("MoviePicker.Api.Application.UseCases.Admin", Application)]
    [InlineData("MoviePicker.Api.Domain", Domain)]
    [InlineData("MoviePicker.Api.Infrastructure.Persistence.Mongo", Infrastructure)]
    [InlineData("MoviePicker.Api.Controllers", Host)]
    public void ANamespace_NamesASingleProject(string typeNamespace, string project)
        => Assert.Equal([project], ProjectsOf(typeNamespace));

    private static string[] ProjectsOf(string typeNamespace)
    {
        if (SharedWithTheHost.Any(shared => typeNamespace == shared || (shared != Infrastructure && IsUnder(typeNamespace, shared))))
            return [Host, Infrastructure];
        if (IsUnder(typeNamespace, Domain))
            return [Domain];
        if (IsUnder(typeNamespace, Configuration))
            return [Host, Application];
        if (IsUnder(typeNamespace, Application))
            return [Application];
        return IsUnder(typeNamespace, Infrastructure) ? [Infrastructure] : [Host];
    }

    private static bool IsUnder(string typeNamespace, string root)
        => typeNamespace == root || typeNamespace.StartsWith($"{root}.", StringComparison.Ordinal);

    private static string[] ReferencesOf(Assembly assembly)
        => [.. assembly.GetReferencedAssemblies().Select(reference => reference.Name!)];

    private static bool IsWebOrDatabase(string assemblyName)
        => assemblyName.StartsWith(MongoDriver, StringComparison.Ordinal) || assemblyName.StartsWith(AspNetCore, StringComparison.Ordinal);
}
