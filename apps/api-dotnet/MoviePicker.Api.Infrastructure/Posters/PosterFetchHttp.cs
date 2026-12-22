namespace MoviePicker.Api.Infrastructure.Posters;

public static class PosterFetchHttp
{
    public const string ClientName = "poster-fetch";

    public static readonly TimeSpan AttemptTimeout = TimeSpan.FromSeconds(8);
}
