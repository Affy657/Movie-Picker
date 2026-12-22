using MoviePicker.Api.Application.UseCases.Notifications;
using MoviePicker.Api.Domain.Exceptions;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Notifications;

public sealed class NotificationFailuresTests
{
    private static readonly Dictionary<string, Exception> Failures = new(StringComparer.Ordinal)
    {
        ["timeout"] = new TimeoutException("server selection"),
        ["wrapped timeout"] = new InvalidOperationException("wrapped", new TimeoutException("inner")),
        ["concurrent update"] = Errors.ConcurrentUpdate(),
        ["connection reset"] = new IOException("connection reset"),
        ["wrapped refusal"] = new InvalidOperationException("wrapped", new HttpRequestException("refused")),
        ["anything else"] = new InvalidOperationException("user@example.test")
    };

    [Theory]
    [InlineData("timeout", NotificationFailures.Timeout)]
    [InlineData("wrapped timeout", NotificationFailures.Timeout)]
    [InlineData("concurrent update", NotificationFailures.Conflict)]
    [InlineData("connection reset", NotificationFailures.Unreachable)]
    [InlineData("wrapped refusal", NotificationFailures.Unreachable)]
    [InlineData("anything else", NotificationFailures.Unexpected)]
    public void CodeOf_NamesTheFailureFromAClosedList(string failure, string expected)
    {
        Assert.Equal(expected, NotificationFailures.CodeOf(Failures[failure]));
    }
}
