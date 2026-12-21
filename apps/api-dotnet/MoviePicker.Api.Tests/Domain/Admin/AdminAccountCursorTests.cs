using System.Buffers.Text;
using System.Text;
using MoviePicker.Api.Domain.Admin;
using Xunit;

namespace MoviePicker.Api.Tests.Domain.Admin;

public sealed class AdminAccountCursorTests
{
    private const string Id = "65f0c0ffee0000000000a001";

    private static string Raw(string text) => Base64Url.EncodeToString(Encoding.UTF8.GetBytes(text));

    [Fact]
    public void Decode_ReadsBackWhatEncodeWrote_ToTheTick()
    {
        var cursor = new AdminAccountCursor(AdminAccountSort.Newest, new DateTimeOffset(2026, 12, 21, 18, 0, 0, 123, TimeSpan.Zero), Id);

        Assert.Equal(cursor, AdminAccountCursor.Decode(cursor.Encode()));
    }

    [Fact]
    public void Decode_ALastSeenCursorPastTheAccountsNeverSeen_KeepsItsMissingMoment()
    {
        var cursor = new AdminAccountCursor(AdminAccountSort.LastSeen, null, Id);

        Assert.Equal(cursor, AdminAccountCursor.Decode(cursor.Encode()));
    }

    [Theory]
    [InlineData("not base64 !")]
    [InlineData("")]
    public void Decode_AnUnreadableText_IsNoCursor(string encoded) =>
        Assert.Null(AdminAccountCursor.Decode(encoded));

    [Theory]
    [InlineData("newest|638000000000000000")]
    [InlineData("oldest|638000000000000000|65f0c0ffee0000000000a001")]
    [InlineData("newest||65f0c0ffee0000000000a001")]
    [InlineData("newest|-5|65f0c0ffee0000000000a001")]
    [InlineData("newest|99999999999999999999|65f0c0ffee0000000000a001")]
    [InlineData("newest|638000000000000000|65F0C0FFEE0000000000A001")]
    [InlineData("newest|638000000000000000|{\"$gt\":\"\"}")]
    public void Decode_APayloadThatIsNotACursor_IsRefused(string payload) =>
        Assert.Null(AdminAccountCursor.Decode(Raw(payload)));
}
