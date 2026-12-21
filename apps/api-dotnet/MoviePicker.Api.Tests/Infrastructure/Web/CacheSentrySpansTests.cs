using System.Diagnostics;
using Moq;
using MoviePicker.Api.Application.Caching;
using MoviePicker.Api.Infrastructure.Web;
using Sentry;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Web;

[Collection(ActivityListenerCollection.Name)]
public sealed class CacheSentrySpansTests : IDisposable
{
    private static readonly AsyncLocal<bool> LookupFromThisTest = new();

    private readonly Mock<IHub> _hub = new();
    private readonly Mock<ISpan> _request = new();
    private readonly CacheSentrySpans _spans;

    public CacheSentrySpansTests()
    {
        _spans = new CacheSentrySpans(_hub.Object);
        _spans.StartAsync(CancellationToken.None).GetAwaiter().GetResult();
    }

    public void Dispose() => _spans.Dispose();

    [Fact]
    public void CacheLookup_InsideATracedRequest_BecomesACacheSpanThatSentryCanCount()
    {
        LookupFromThisTest.Value = true;
        _hub.Setup(hub => hub.GetSpan()).Returns(() => LookupFromThisTest.Value ? _request.Object : null);
        var child = new Mock<ISpan>();
        child.SetupProperty(span => span.Description);
        _request.Setup(span => span.StartChild("cache.get")).Returns(child.Object);
        var key = "tmdb-details:movie:fr-FR:" + Guid.NewGuid();

        CacheTelemetry.RecordLookup(key, hit: true);

        Assert.Equal(key, child.Object.Description);
        child.Verify(span => span.SetData("cache.hit", true));
        child.Verify(span => span.SetData("cache.key", It.Is<string[]>(keys => keys.SequenceEqual(new[] { key }))));
        child.Verify(span => span.Finish(SpanStatus.Ok), Times.Once);
    }

    [Fact]
    public void CacheLookup_OutsideATracedRequest_CostsNoSpan()
    {
        _hub.Setup(hub => hub.GetSpan()).Returns((ISpan?)null);

        CacheTelemetry.RecordLookup("tmdb-details:movie:fr-FR:" + Guid.NewGuid(), hit: false);

        _request.Verify(span => span.StartChild(It.IsAny<string>()), Times.Never);
    }
}
