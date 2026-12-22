namespace MoviePicker.Api.Domain;

public static class AvatarCatalog
{
    public static readonly IReadOnlyList<string> Characters =
    [
        "sheriff", "outlaw", "pioneer", "gambler", "bounty-hunter", "prospector", "saloon-owner", "rider",
        "astronaut", "android", "alien", "pilot", "cyborg", "time-traveler", "captain", "mechanic",
        "vampire", "witch", "mummy", "werewolf", "ghost", "zombie", "white-lady", "mad-scientist",
        "detective", "femme-fatale", "gangster", "inspector", "reporter", "singer", "spy", "burglar",
        "wizard", "elf", "knight", "dwarf", "fairy", "orc", "queen", "bard",
        "explorer", "pirate", "musketeer", "diver", "aviator", "archer", "castaway", "sea-captain",
        "masked-hero", "heroine", "villain", "sidekick", "speedster", "strongwoman", "inventor", "vigilante",
        "gladiator", "nile-queen", "emperor", "hoplite", "pharaoh", "priestess", "centurion", "oracle",
        "tap-dancer", "showgirl", "crooner", "silent-star", "mime", "conductor", "starlet", "sailor",
        "samurai", "ninja", "kunoichi", "old-master", "monk", "fighter", "ronin", "swordswoman",
        "action-hero", "punk", "skater", "aerobics", "rocker", "gamer", "cop", "breakdancer",
        "fox", "rabbit", "bear", "cat", "owl", "panda", "mouse", "penguin"
    ];

    public static readonly IReadOnlyList<string> LegacyGenerated =
    [
        "alpha", "beta", "bolt", "byte", "crux", "delta", "flux", "forge", "gamma",
        "jolt", "kilo", "laser", "dex", "sigma", "droid", "theta", "chip", "vibe",
        "cute", "wink", "hero", "halo", "grin", "cool", "keen", "jazz", "fizz",
        "zest", "bold", "epic", "bask", "nod", "glow", "zoom", "snap", "luxe"
    ];

    public static readonly IReadOnlyList<string> Selectable = [.. Characters, .. LegacyGenerated];

    private static readonly HashSet<string> SelectableIds = new(Selectable, StringComparer.Ordinal);

    public static bool IsSelectable(string avatarId) => SelectableIds.Contains(avatarId);
}
