using System.Net.Http.Headers;

namespace MoviePicker.Api.Infrastructure.Observability;

internal sealed class OtlpMetricsBatchingHandler : DelegatingHandler
{
    internal const int MaxDataPointsPerRequest = 200;

    protected override HttpResponseMessage Send(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        if (request.Content is null || request.Content.Headers.ContentEncoding.Count > 0)
            return base.Send(request, cancellationToken);
        using var body = new MemoryStream();
        request.Content.ReadAsStream(cancellationToken).CopyTo(body);
        HttpResponseMessage? last = null;
        foreach (var part in Parts(request, body.ToArray()))
        {
            last?.Dispose();
            last = base.Send(part, cancellationToken);
            if (!last.IsSuccessStatusCode)
                break;
        }

        return last!;
    }

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        if (request.Content is null || request.Content.Headers.ContentEncoding.Count > 0)
            return await base.SendAsync(request, cancellationToken);
        var body = await request.Content.ReadAsByteArrayAsync(cancellationToken);
        HttpResponseMessage? last = null;
        foreach (var part in Parts(request, body))
        {
            last?.Dispose();
            last = await base.SendAsync(part, cancellationToken);
            if (!last.IsSuccessStatusCode)
                break;
        }

        return last!;
    }

    private static IEnumerable<HttpRequestMessage> Parts(HttpRequestMessage request, byte[] body)
    {
        var parts = SplitOrKeep(body);
        request.Content = WithHeadersOf(request.Content!.Headers, parts[0]);
        yield return request;
        foreach (var part in parts.Skip(1))
        {
            var copy = new HttpRequestMessage(request.Method, request.RequestUri)
            {
                Version = request.Version,
                VersionPolicy = request.VersionPolicy,
                Content = WithHeadersOf(request.Content.Headers, part),
            };
            foreach (var header in request.Headers)
                copy.Headers.TryAddWithoutValidation(header.Key, header.Value);
            yield return copy;
        }
    }

    private static IReadOnlyList<byte[]> SplitOrKeep(byte[] body)
    {
        try
        {
            return OtlpMetricsRequest.SplitByDataPoints(body, MaxDataPointsPerRequest);
        }
        catch (FormatException)
        {
            return [body];
        }
    }

    private static ByteArrayContent WithHeadersOf(HttpContentHeaders headers, byte[] body)
    {
        var content = new ByteArrayContent(body);
        foreach (var header in headers.Where(h => h.Key != "Content-Length"))
            content.Headers.TryAddWithoutValidation(header.Key, header.Value);
        return content;
    }
}
