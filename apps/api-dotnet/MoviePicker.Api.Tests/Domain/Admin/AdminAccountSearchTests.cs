using MoviePicker.Api.Domain.Admin;
using Xunit;

namespace MoviePicker.Api.Tests.Domain.Admin;

public sealed class AdminAccountSearchTests
{
    [Theory]
    [InlineData("  Lea.Moreau@Example.FR ", "lea.moreau@example.fr", null)]
    [InlineData("@leamoreau", null, "leamoreau")]
    [InlineData(" @ Léa ", null, "Léa")]
    [InlineData("Léa Moreau", null, "Léa Moreau")]
    public void Parse_AnAddressIsAnExactEmailLookup_ALeadingAtOrPlainWordsAreAText(string raw, string? email, string? text)
    {
        var search = AdminAccountSearch.Parse(raw);

        Assert.NotNull(search);
        Assert.Equal((email, text), (search.Email, search.Text));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("   ")]
    [InlineData(" @ ")]
    public void Parse_NothingToLookFor_IsNoSearch(string? raw) =>
        Assert.Null(AdminAccountSearch.Parse(raw));
}
