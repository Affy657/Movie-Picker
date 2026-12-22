using MoviePicker.Api.Domain;
using MoviePicker.Api.Domain.Entities;
using Xunit;

namespace MoviePicker.Api.Tests.Domain;

public sealed class UserSupporterTests
{
    private static readonly DateTimeOffset Donation = AddressConfirmation.RequiredSince.AddDays(17);

    [Fact]
    public void IsSupporter_WithoutADonation_IsFalse() =>
        Assert.False(new User { EmailVerifiedAt = Donation }.IsSupporter);

    [Fact]
    public void IsSupporter_DonationFromAnUnconfirmedAddress_WaitsForTheConfirmation()
    {
        var donor = new User { SupporterSince = Donation };

        Assert.False(donor.IsSupporter);
        Assert.True((donor with { EmailVerifiedAt = Donation.AddDays(3) }).IsSupporter);
    }

    [Fact]
    public void IsSupporter_DonationOlderThanAddressConfirmation_KeepsItsBadge() =>
        Assert.True(new User { SupporterSince = AddressConfirmation.RequiredSince.AddTicks(-1) }.IsSupporter);
}
