using System.Reflection;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Infrastructure.Web.OpenApi;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Web.OpenApi;

public sealed class ReachableErrorsTests
{
    private static readonly ReachableErrors Analysis = new(typeof(ReachableErrorsTests).Assembly);

    private static IReadOnlySet<ErrorReason> ReasonsOf(string action) =>
        Analysis.From(typeof(ReachableErrorsFixtureController).GetMethod(action)!);

    [Fact]
    public void ReadsTheFactoryCalledDirectly_WithTheStatusOfItsException()
    {
        Assert.Equal([new ErrorReason(404, ErrorCodes.MovieNotFound)], ReasonsOf(nameof(ReachableErrorsFixtureController.Direct)));
    }

    [Fact]
    public void FollowsAnInterfaceToEveryImplementation()
    {
        Assert.Equal(
            new HashSet<ErrorReason> { new(403, ErrorCodes.HostOnly), new(409, ErrorCodes.EventFinished) },
            ReasonsOf(nameof(ReachableErrorsFixtureController.ThroughInterface)));
    }

    [Fact]
    public void FollowsAsyncMethodsLambdasAndIterators()
    {
        Assert.Contains(new ErrorReason(409, ErrorCodes.EventFinished), ReasonsOf(nameof(ReachableErrorsFixtureController.Awaited)));
        Assert.Contains(new ErrorReason(404, ErrorCodes.MovieNotFound), ReasonsOf(nameof(ReachableErrorsFixtureController.InLambda)));
        Assert.Contains(new ErrorReason(403, ErrorCodes.HostOnly), ReasonsOf(nameof(ReachableErrorsFixtureController.InIterator)));
    }

    [Fact]
    public void FollowsAnAbstractMethodToItsOverrides()
    {
        Assert.Equal([new ErrorReason(404, ErrorCodes.MovieNotFound)], ReasonsOf(nameof(ReachableErrorsFixtureController.ThroughOverride)));
    }

    [Fact]
    public void ReportsNothingForCodeThatRaisesNoBusinessError()
    {
        Assert.Empty(ReasonsOf(nameof(ReachableErrorsFixtureController.Quiet)));
    }

    [Fact]
    public void ResolvesEveryFactoryOfTheApi()
    {
        var factories = typeof(Errors).GetMethods(BindingFlags.Public | BindingFlags.Static);
        var unresolved = factories
            .Where(factory => new ReachableErrors(typeof(Errors).Assembly).ReasonOfFactory(factory) is null)
            .Select(factory => factory.Name)
            .ToList();

        Assert.Empty(unresolved);
    }
}

public interface IReachableErrorsFixtureGuard
{
    void Check();
}

public sealed class ReachableErrorsHostGuard : IReachableErrorsFixtureGuard
{
    public void Check() => throw Errors.HostOnly();
}

public sealed class ReachableErrorsFinishedGuard : IReachableErrorsFixtureGuard
{
    public void Check() => throw Errors.EventFinished();
}

public abstract class ReachableErrorsFixtureLookup
{
    public abstract void Find();
}

public sealed class ReachableErrorsMovieLookup : ReachableErrorsFixtureLookup
{
    public override void Find() => throw Errors.MovieNotFound();
}

public sealed class ReachableErrorsFixtureController
{
    private readonly IReachableErrorsFixtureGuard _guard = new ReachableErrorsHostGuard();
    private readonly ReachableErrorsFixtureLookup _lookup = new ReachableErrorsMovieLookup();

    public void Direct() => throw Errors.MovieNotFound();

    public void ThroughInterface() => _guard.Check();

    public void ThroughOverride() => _lookup.Find();

    public async Task Awaited()
    {
        await Task.Yield();
        throw Errors.EventFinished();
    }

    public Action InLambda() => () => throw Errors.MovieNotFound();

    public IEnumerable<int> InIterator()
    {
        yield return 1;
        throw Errors.HostOnly();
    }

    public int Quiet() => 1;
}
