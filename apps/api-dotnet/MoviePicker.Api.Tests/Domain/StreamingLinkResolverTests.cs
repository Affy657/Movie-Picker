using MoviePicker.Api.Domain.Streaming;
using Xunit;

namespace MoviePicker.Api.Tests.Domain;

public sealed class StreamingLinkResolverTests
{
    private const string NetflixUrl = "https://www.netflix.com/title/81714133/";
    private const string CanalUrl = "https://www.canalplus.com/cinema/barbie/h/23270429_50001";

    private static StreamingOffer Offer(
        string service,
        StreamingOfferKind kind,
        string url,
        string? addon = null,
        decimal? price = null,
        string? currency = null) =>
        new(service, kind, url, addon, price, currency);

    private static StreamingLinks Resolve(params StreamingOffer[] offers) => StreamingLinkResolver.Resolve(offers);

    [Theory]
    [InlineData("netflix", 8)]
    [InlineData("netflix", 1796)]
    [InlineData("prime", 119)]
    [InlineData("prime", 2100)]
    [InlineData("disney", 337)]
    [InlineData("hbo", 1899)]
    [InlineData("paramount", 531)]
    [InlineData("paramount", 2303)]
    [InlineData("apple", 350)]
    [InlineData("canalplus", 381)]
    [InlineData("tfoneplus", 1754)]
    public void Subscription_LinksEveryTmdbProviderOfItsService(string service, int providerId)
    {
        var links = Resolve(Offer(service, StreamingOfferKind.Subscription, NetflixUrl)).Links;

        Assert.Contains(links, link => link.ProviderId == providerId && link.Access == StreamingAccess.Flatrate && link.Url == NetflixUrl);
    }

    [Fact]
    public void FreeOffer_IsAFlatrateLink()
    {
        var links = Resolve(Offer("tfoneplus", StreamingOfferKind.Free, NetflixUrl)).Links;

        Assert.Equal([new StreamingLink(1754, StreamingAccess.Flatrate, NetflixUrl, null, null)], links);
    }

    [Theory]
    [InlineData("prime", 10)]
    [InlineData("apple", 2)]
    [InlineData("canalplus", 58)]
    [InlineData("rakutentv", 35)]
    public void RentAndBuy_LinkTheStoreOfTheService(string service, int providerId)
    {
        var links = Resolve(
            Offer(service, StreamingOfferKind.Rent, "https://store.example/rent", price: 3.99m, currency: "EUR"),
            Offer(service, StreamingOfferKind.Buy, "https://store.example/buy", price: 9.99m, currency: "EUR")).Links;

        Assert.Equal(
            [
                new StreamingLink(providerId, StreamingAccess.Rent, "https://store.example/rent", 3.99m, "EUR"),
                new StreamingLink(providerId, StreamingAccess.Buy, "https://store.example/buy", 9.99m, "EUR"),
            ],
            links);
    }

    [Theory]
    [InlineData("maxfr", 1825)]
    [InlineData("paramountplusfr", 582)]
    [InlineData("ocsfr", 685)]
    [InlineData("appletvfr", 2243)]
    [InlineData("spcorefr", 2745)]
    public void PrimeChannel_LinksItsAmazonChannelProvider(string addon, int providerId)
    {
        var links = Resolve(Offer("prime", StreamingOfferKind.Addon, "https://www.primevideo.com/detail/x", addon)).Links;

        Assert.Equal([new StreamingLink(providerId, StreamingAccess.Flatrate, "https://www.primevideo.com/detail/x", null, null)], links);
    }

    [Theory]
    [InlineData("hbomax", 1899, "HBO Max")]
    [InlineData("paramountplus", 531, "Paramount+")]
    [InlineData("appletv", 350, "Apple TV")]
    public void CanalPlusOption_BecomesABundle(string addon, int includedProviderId, string includedName)
    {
        var result = Resolve(Offer("canalplus", StreamingOfferKind.Addon, CanalUrl, addon));

        Assert.Equal([new StreamingBundle(StreamingLinkResolver.CanalPlusProviderId, "Canal+", includedProviderId, includedName, CanalUrl)], result.Bundles);
        Assert.Empty(result.Links);
    }

    [Fact]
    public void UnknownServiceOrAddon_IsIgnored()
    {
        var result = Resolve(
            Offer("hayu", StreamingOfferKind.Subscription, NetflixUrl),
            Offer("prime", StreamingOfferKind.Addon, NetflixUrl, "mgmfr"),
            Offer("canalplus", StreamingOfferKind.Addon, NetflixUrl, "polarplus"));

        Assert.Empty(result.Links);
        Assert.Empty(result.Bundles);
    }

    [Theory]
    [InlineData("http://www.netflix.com/title/1")]
    [InlineData("javascript:alert(1)")]
    [InlineData("netflix://title/1")]
    [InlineData("")]
    public void LinkThatIsNotHttps_IsDropped(string url)
    {
        var result = Resolve(
            Offer("netflix", StreamingOfferKind.Subscription, url),
            Offer("canalplus", StreamingOfferKind.Addon, url, "hbomax"));

        Assert.Empty(result.Links);
        Assert.Empty(result.Bundles);
    }

    [Fact]
    public void SeveralOffersForTheSameProviderAndAccess_KeepTheCheapest()
    {
        var links = Resolve(
            Offer("apple", StreamingOfferKind.Rent, "https://tv.apple.com/hd", price: 4.99m, currency: "EUR"),
            Offer("apple", StreamingOfferKind.Rent, "https://tv.apple.com/sd", price: 3.99m, currency: "EUR"),
            Offer("apple", StreamingOfferKind.Rent, "https://tv.apple.com/4k", price: 5.99m, currency: "EUR")).Links;

        Assert.Equal([new StreamingLink(2, StreamingAccess.Rent, "https://tv.apple.com/sd", 3.99m, "EUR")], links);
    }

    [Fact]
    public void SeveralFlatrateOffers_KeepTheFirst()
    {
        var links = Resolve(
            Offer("hbo", StreamingOfferKind.Subscription, "https://play.hbomax.com/movie/a"),
            Offer("hbo", StreamingOfferKind.Subscription, "https://play.hbomax.com/movie/b")).Links;

        Assert.Equal([new StreamingLink(1899, StreamingAccess.Flatrate, "https://play.hbomax.com/movie/a", null, null)], links);
    }

    [Fact]
    public void SameBundleTwice_IsListedOnce()
    {
        var bundles = Resolve(
            Offer("canalplus", StreamingOfferKind.Addon, CanalUrl, "hbomax"),
            Offer("canalplus", StreamingOfferKind.Addon, "https://www.canalplus.com/other", "hbomax")).Bundles;

        Assert.Single(bundles);
        Assert.Equal(CanalUrl, bundles[0].Url);
    }

    [Fact]
    public void Links_AreOrderedByProviderThenAccess()
    {
        var links = Resolve(
            Offer("prime", StreamingOfferKind.Buy, "https://www.primevideo.com/buy", price: 13.99m, currency: "EUR"),
            Offer("netflix", StreamingOfferKind.Subscription, NetflixUrl),
            Offer("prime", StreamingOfferKind.Rent, "https://www.primevideo.com/rent", price: 4.99m, currency: "EUR")).Links;

        Assert.Equal(
            [(8, StreamingAccess.Flatrate), (10, StreamingAccess.Rent), (10, StreamingAccess.Buy), (1796, StreamingAccess.Flatrate)],
            links.Select(link => (link.ProviderId, link.Access)));
    }

    [Fact]
    public void NoOffer_GivesNothing()
    {
        var result = Resolve();

        Assert.Empty(result.Links);
        Assert.Empty(result.Bundles);
    }
}
