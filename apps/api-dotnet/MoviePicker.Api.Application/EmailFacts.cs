using System.Globalization;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain;

namespace MoviePicker.Api.Application;

public static class EmailFacts
{
    private sealed record Wording(
        CultureInfo Culture,
        string DayFormat,
        string TimeFormat,
        string DayAtTime,
        string BrowserOnSystem,
        string SystemOnly,
        string UnrecognisedDevice);

    private static readonly Wording French = new(
        new CultureInfo("fr-FR"),
        "d MMMM yyyy",
        "HH:mm",
        ServerCopy.NewSignInEmail.DayAtTime,
        ServerCopy.NewSignInEmail.BrowserOnSystem,
        ServerCopy.NewSignInEmail.SystemOnly,
        ServerCopy.NewSignInEmail.UnrecognisedDevice);

    private static readonly Wording English = new(
        new CultureInfo("en-US"),
        "MMMM d, yyyy",
        "h:mm tt",
        ServerCopy.English.NewSignInAlert.DayAtTime,
        ServerCopy.English.NewSignInAlert.BrowserOnSystem,
        ServerCopy.English.NewSignInAlert.SystemOnly,
        ServerCopy.English.NewSignInAlert.UnrecognisedDevice);

    public static string DateAndTime(DateTimeOffset at, CatalogLanguage language)
    {
        var wording = WordingOf(language);
        var paris = TimeZoneInfo.ConvertTime(at, EventSchedule.ParisTimeZone);
        return string.Format(
            CultureInfo.InvariantCulture,
            wording.DayAtTime,
            paris.ToString(wording.DayFormat, wording.Culture),
            paris.ToString(wording.TimeFormat, wording.Culture));
    }

    public static string DeviceName(UserAgentDevice device, CatalogLanguage language)
    {
        var wording = WordingOf(language);
        return (device.Browser, device.OperatingSystem) switch
        {
            ({ } browser, { } system) => string.Format(CultureInfo.InvariantCulture, wording.BrowserOnSystem, browser, system),
            ({ } browser, null) => browser,
            (null, { } system) => string.Format(CultureInfo.InvariantCulture, wording.SystemOnly, system),
            _ => wording.UnrecognisedDevice
        };
    }

    private static Wording WordingOf(CatalogLanguage language) => language == CatalogLanguage.English ? English : French;
}
