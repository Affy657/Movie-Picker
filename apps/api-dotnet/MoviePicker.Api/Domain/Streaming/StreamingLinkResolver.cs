namespace MoviePicker.Api.Domain.Streaming;

public static class StreamingLinkResolver
{
    public const int CanalPlusProviderId = 381;
    private const string CanalPlusName = "Canal+";
    private const string CanalPlusService = "canalplus";
    private const string PrimeService = "prime";

    private static readonly Dictionary<string, int[]> FlatrateProviders = new(StringComparer.Ordinal)
    {
        ["netflix"] = [8, 1796],
        [PrimeService] = [119, 2100],
        ["disney"] = [337],
        ["hbo"] = [1899],
        ["paramount"] = [531, 2303],
        ["apple"] = [350],
        [CanalPlusService] = [CanalPlusProviderId],
        ["tfoneplus"] = [1754],
    };

    private static readonly Dictionary<string, int> StoreProviders = new(StringComparer.Ordinal)
    {
        [PrimeService] = 10,
        ["apple"] = 2,
        [CanalPlusService] = 58,
        ["rakutentv"] = 35,
    };

    private static readonly Dictionary<string, int> PrimeChannelProviders = new(StringComparer.Ordinal)
    {
        ["maxfr"] = 1825,
        ["paramountplusfr"] = 582,
        ["ocsfr"] = 685,
        ["appletvfr"] = 2243,
        ["spcorefr"] = 2745,
    };

    private static readonly Dictionary<string, (int ProviderId, string Name)> CanalPlusPartners = new(StringComparer.Ordinal)
    {
        ["hbomax"] = (1899, "HBO Max"),
        ["paramountplus"] = (531, "Paramount+"),
        ["appletv"] = (350, "Apple TV"),
    };

    public static StreamingLinks Resolve(IEnumerable<StreamingOffer> offers)
    {
        var usable = offers.Where(offer => IsHttps(offer.Url)).ToList();
        var links = usable
            .SelectMany(ToLinks)
            .GroupBy(link => (link.ProviderId, link.Access))
            .Select(PreferredLink)
            .OrderBy(link => link.ProviderId)
            .ThenBy(link => link.Access)
            .ToList();
        var bundles = usable
            .Select(ToBundle)
            .OfType<StreamingBundle>()
            .DistinctBy(bundle => bundle.IncludedProviderId)
            .ToList();
        return new StreamingLinks(links, bundles);
    }

    private static IEnumerable<StreamingLink> ToLinks(StreamingOffer offer) =>
        ProvidersOf(offer).Select(providerId => new StreamingLink(providerId, AccessOf(offer.Kind), offer.Url, offer.Price, offer.Currency));

    private static int[] ProvidersOf(StreamingOffer offer) => offer.Kind switch
    {
        StreamingOfferKind.Subscription or StreamingOfferKind.Free =>
            FlatrateProviders.GetValueOrDefault(offer.ServiceId) ?? [],
        StreamingOfferKind.Rent or StreamingOfferKind.Buy =>
            StoreProviders.TryGetValue(offer.ServiceId, out var store) ? [store] : [],
        _ => offer.ServiceId == PrimeService && offer.AddonId is { } addon && PrimeChannelProviders.TryGetValue(addon, out var channel)
            ? [channel]
            : [],
    };

    private static StreamingAccess AccessOf(StreamingOfferKind kind) => kind switch
    {
        StreamingOfferKind.Rent => StreamingAccess.Rent,
        StreamingOfferKind.Buy => StreamingAccess.Buy,
        _ => StreamingAccess.Flatrate,
    };

    private static StreamingLink PreferredLink(IEnumerable<StreamingLink> sameProviderAndAccess) =>
        sameProviderAndAccess
            .Select((link, index) => (link, index))
            .OrderBy(entry => entry.link.Price ?? decimal.MaxValue)
            .ThenBy(entry => entry.index)
            .First()
            .link;

    private static StreamingBundle? ToBundle(StreamingOffer offer) =>
        offer is { ServiceId: CanalPlusService, Kind: StreamingOfferKind.Addon, AddonId: { } addon }
        && CanalPlusPartners.TryGetValue(addon, out var partner)
            ? new StreamingBundle(CanalPlusProviderId, CanalPlusName, partner.ProviderId, partner.Name, offer.Url)
            : null;

    private static bool IsHttps(string url) =>
        Uri.TryCreate(url, UriKind.Absolute, out var uri) && uri.Scheme == Uri.UriSchemeHttps;
}
