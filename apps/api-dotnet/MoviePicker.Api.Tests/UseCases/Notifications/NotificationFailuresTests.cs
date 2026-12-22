using System.Net;
using System.Net.Sockets;
using MongoDB.Driver;
using MongoDB.Driver.Core.Clusters;
using MongoDB.Driver.Core.Connections;
using MongoDB.Driver.Core.Servers;
using MoviePicker.Api.Application.UseCases.Notifications;
using MoviePicker.Api.Domain.Exceptions;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Notifications;

public sealed class NotificationFailuresTests
{
    private static readonly ConnectionId Connection =
        new(new ServerId(new ClusterId(1), new DnsEndPoint("localhost", 27017)));

    private static readonly Dictionary<string, Exception> Failures = new(StringComparer.Ordinal)
    {
        ["timeout"] = new TimeoutException("server selection"),
        ["wrapped timeout"] = new InvalidOperationException("wrapped", new TimeoutException("inner")),
        ["query over its time limit"] = new MongoExecutionTimeoutException(Connection, "operation exceeded time limit"),
        ["concurrent update"] = Errors.ConcurrentUpdate(),
        ["connection reset"] = new IOException("connection reset"),
        ["wrapped refusal"] = new InvalidOperationException("wrapped", new HttpRequestException("refused")),
        ["database connection lost"] = new MongoConnectionException(Connection, "connection lost"),
        ["database connection closed"] = new MongoConnectionClosedException(Connection),
        ["wrapped socket refusal"] = new InvalidOperationException("wrapped", new SocketException((int)SocketError.ConnectionRefused)),
        ["anything else"] = new InvalidOperationException("user@example.test")
    };

    [Theory]
    [InlineData("timeout", NotificationFailures.Timeout)]
    [InlineData("wrapped timeout", NotificationFailures.Timeout)]
    [InlineData("query over its time limit", NotificationFailures.Timeout)]
    [InlineData("concurrent update", NotificationFailures.Conflict)]
    [InlineData("connection reset", NotificationFailures.Unreachable)]
    [InlineData("wrapped refusal", NotificationFailures.Unreachable)]
    [InlineData("database connection lost", NotificationFailures.Unreachable)]
    [InlineData("database connection closed", NotificationFailures.Unreachable)]
    [InlineData("wrapped socket refusal", NotificationFailures.Unreachable)]
    [InlineData("anything else", NotificationFailures.Unexpected)]
    public void CodeOf_NamesTheFailureFromAClosedList(string failure, string expected)
    {
        Assert.Equal(expected, NotificationFailures.CodeOf(Failures[failure]));
    }
}
