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
    private const string MongoDriver = "MongoDB";
    private const string AspNetCore = "Microsoft.AspNetCore";
    private const string CompilerGeneratedHelpersNamespace = "";
    private const string CoverageInstrumentation = "Coverlet.Core.Instrumentation.Tracker";

    private static readonly Assembly[] Api = [typeof(Program).Assembly, typeof(MongoRepositoryRegistration).Assembly, typeof(IEventRepository).Assembly, typeof(Errors).Assembly];

    private static readonly string[] SharedWithTheHost =
        [Infrastructure, $"{Infrastructure}.Assistants", $"{Infrastructure}.Development", $"{Infrastructure}.Observability", $"{Infrastructure}.Security", $"{Infrastructure}.Web"];

    private static readonly string[] DomainAllowedDependencies = [BaseLibrary, Domain, CompilerGeneratedHelpersNamespace, CoverageInstrumentation];

    [Fact]
    public void Domain_DependsOnTheBaseLibraryAndItselfOnly()
    {
        var result = Types.InAssemblies(Api)
            .That().ResideInNamespace(Domain)
            .Should().OnlyHaveDependenciesOn(DomainAllowedDependencies)
            .GetResult();

        AssertKept(result);
    }

    [Fact]
    public void Application_KnowsNeitherTheWebFrameworkNorTheDatabaseNorTheAdapters()
    {
        var result = Types.InAssemblies(Api)
            .That().ResideInNamespace(Application)
            .ShouldNot().HaveDependencyOnAny(MongoDriver, AspNetCore, Infrastructure, Controllers)
            .GetResult();

        AssertKept(result);
    }

    [Fact]
    public void Controllers_GoThroughAUseCaseNeverThroughPersistence()
    {
        var result = Types.InAssemblies(Api)
            .That().ResideInNamespace(Controllers)
            .ShouldNot().HaveDependencyOnAny(MongoDriver, Persistence)
            .GetResult();

        AssertKept(result);
    }

    [Fact]
    public void TheRulesSeeTheDependenciesTheyForbid()
    {
        var mongoAdapters = Types.InAssemblies(Api)
            .That().ResideInNamespace(Persistence)
            .And().HaveDependencyOn(MongoDriver)
            .GetTypes();
        var webControllers = Types.InAssemblies(Api)
            .That().ResideInNamespace(Controllers)
            .And().HaveDependencyOn(AspNetCore)
            .GetTypes();
        var adaptersHeldToTheDomainRule = Types.InAssemblies(Api)
            .That().ResideInNamespace(Persistence)
            .Should().OnlyHaveDependenciesOn(DomainAllowedDependencies)
            .GetResult();

        Assert.NotEmpty(mongoAdapters);
        Assert.NotEmpty(webControllers);
        Assert.False(adaptersHeldToTheDomainRule.IsSuccessful);
    }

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

    private static void AssertKept(TestResult result)
    {
        var offenders = result.FailingTypeNames ?? [];
        Assert.True(result.IsSuccessful, $"Layer rule broken by: {string.Join(", ", offenders)}");
    }
}
