using CsCheck;
using MoviePicker.Api.Domain.TwoFactor;
using Xunit;

namespace MoviePicker.Api.Tests.Domain;

public sealed class Base32PropertyTests
{
    private static readonly Gen<byte[]> GenSecret = Gen.Byte.Array[0, 64];

    [Fact]
    public void Decode_OfAnEncodedSecret_GivesBackTheSameBytes() =>
        GenSecret.Sample(secret => Assert.Equal(secret, Base32.Decode(Base32.Encode(secret))));

    [Fact]
    public void Decode_SecretTypedInLowerCaseWithSpaces_GivesBackTheSameBytes() =>
        Gen.Select(GenSecret, Gen.Int[1, 8]).Sample((secret, groupSize) =>
        {
            var encoded = Base32.Encode(secret).ToLowerInvariant();
            var typed = string.Join(' ', encoded.Chunk(groupSize).Select(group => new string(group)));

            Assert.Equal(secret, Base32.Decode(typed));
        });

    [Fact]
    public void Encode_AnySecret_WritesOnlyTheRfc4648AlphabetWithoutPadding() =>
        GenSecret.Sample(secret =>
        {
            var encoded = Base32.Encode(secret);

            Assert.Equal(((secret.Length * 8) + 4) / 5, encoded.Length);
            Assert.All(encoded, symbol => Assert.Contains(symbol, "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"));
        });
}
