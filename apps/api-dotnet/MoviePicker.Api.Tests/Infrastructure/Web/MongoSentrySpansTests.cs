using System.Diagnostics;
using MongoDB.Driver;
using Moq;
using MoviePicker.Api.Infrastructure.Web;
using Sentry;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Web;

[Collection(ActivityListenerCollection.Name)]
public sealed class MongoSentrySpansTests : IDisposable
{
    private readonly ActivitySource _driver = new(MongoTelemetry.ActivitySourceName);
    private readonly Mock<IHub> _hub = new();
    private readonly Mock<ISpan> _request = new();
    private readonly MongoSentrySpans _spans;

    public MongoSentrySpansTests()
    {
        _spans = new MongoSentrySpans(_hub.Object);
        _spans.StartAsync(CancellationToken.None).GetAwaiter().GetResult();
    }

    public void Dispose()
    {
        _spans.Dispose();
        _driver.Dispose();
    }

    private static Mock<ISpan> ChildOf(Mock<ISpan> parent)
    {
        var child = new Mock<ISpan>();
        child.SetupProperty(span => span.Description);
        parent.Setup(span => span.StartChild("db")).Returns(child.Object);
        return child;
    }

    [Fact]
    public void DriverOperation_InsideATracedRequest_BecomesADatabaseSpanOfThatRequest()
    {
        _hub.Setup(hub => hub.GetSpan()).Returns(_request.Object);
        var child = ChildOf(_request);

        using (var activity = _driver.StartActivity("find events"))
        {
            Assert.NotNull(activity);
            activity.SetTag("db.collection.name", "events");
        }

        Assert.Equal("find events", child.Object.Description);
        child.Verify(span => span.SetData("db.system", "mongodb"));
        child.Verify(span => span.SetData("db.collection.name", "events"));
        child.Verify(span => span.Finish(SpanStatus.Ok), Times.Once);
    }

    [Fact]
    public void DriverCommand_NestsUnderTheOperationThatSentIt()
    {
        _hub.Setup(hub => hub.GetSpan()).Returns(_request.Object);
        var operation = ChildOf(_request);
        var command = ChildOf(operation);

        using (_driver.StartActivity("find events"))
        using (_driver.StartActivity("find"))
        {
        }

        Assert.Equal("find", command.Object.Description);
        command.Verify(span => span.Finish(SpanStatus.Ok), Times.Once);
        _request.Verify(span => span.StartChild("db"), Times.Once);
    }

    [Fact]
    public void FailedDriverOperation_FinishesItsSpanAsAnError()
    {
        _hub.Setup(hub => hub.GetSpan()).Returns(_request.Object);
        var child = ChildOf(_request);

        using (var activity = _driver.StartActivity("insert events"))
            activity!.SetStatus(ActivityStatusCode.Error);

        child.Verify(span => span.Finish(SpanStatus.InternalError), Times.Once);
    }

    [Fact]
    public void DriverOperation_OutsideATracedRequest_CostsNoActivity()
    {
        _hub.Setup(hub => hub.GetSpan()).Returns((ISpan?)null);

        using var activity = _driver.StartActivity("find events");

        Assert.Null(activity);
    }
}
