using CsCheck;
using MoviePicker.Api.Domain;
using Xunit;

namespace MoviePicker.Api.Tests.Domain;

public sealed class UserTextPropertyTests
{
    private static readonly char[] DirectionalControls = ['\u202A', '\u202B', '\u202C', '\u202D', '\u202E', '\u2066', '\u2067', '\u2068', '\u2069'];

    private static readonly Gen<string> GenTyped =
        Gen.Frequency(
                (6, Gen.Char['\0', '\u007F']),
                (2, Gen.OneOf(DirectionalControls)),
                (2, Gen.OneOf('\t', '\n', '\r', '\u000B', '\u0085', '\u00A0', '\u2028', '\u3000', '\u200B', '\u3164', 'é', "🍿"[0], "🍿"[1])),
                (1, Gen.Char))
            .Array[0, 40]
            .Select(characters => new string(characters));

    [Fact]
    public void Clean_CleaningTwice_ChangesNothingMore() =>
        GenTyped.Sample(typed =>
        {
            var cleaned = UserText.Clean(typed);

            Assert.Equal(cleaned, UserText.Clean(cleaned));
        });

    [Fact]
    public void Clean_AnyText_KeepsNoControlCharacterNorDirectionOverride_AndNoSurroundingSpace() =>
        GenTyped.Sample(typed =>
        {
            var cleaned = UserText.Clean(typed);

            Assert.DoesNotContain(cleaned, char.IsControl);
            Assert.DoesNotContain(cleaned, character => DirectionalControls.Contains(character));
            Assert.Equal(cleaned.Trim(), cleaned);
        });

    [Fact]
    public void Clean_TextWithoutControlCharacters_OnlyLosesItsSurroundingSpace() =>
        GenTyped.Select(typed => new string(typed.Where(character => !char.IsControl(character) && !DirectionalControls.Contains(character)).ToArray()))
            .Sample(plain => Assert.Equal(plain.Trim(), UserText.Clean(plain)));
}
