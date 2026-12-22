using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;

namespace MoviePicker.Api.Infrastructure.Web;

public sealed class CachedAuthTicketStore : ITicketStore
{
    private readonly ITicketStore _inner;
    private readonly AuthTicketCache _cache;

    public CachedAuthTicketStore(ITicketStore inner, AuthTicketCache cache)
    {
        _inner = inner;
        _cache = cache;
    }

    public async Task<string> StoreAsync(AuthenticationTicket ticket)
    {
        var key = await _inner.StoreAsync(ticket);
        _cache.Set(key, ticket);
        return key;
    }

    public async Task<string> StoreAsync(AuthenticationTicket ticket, HttpContext httpContext, CancellationToken cancellationToken)
    {
        var key = await _inner.StoreAsync(ticket, httpContext, cancellationToken);
        _cache.Set(key, ticket);
        return key;
    }

    public async Task RenewAsync(string key, AuthenticationTicket ticket)
    {
        await _inner.RenewAsync(key, ticket);
        _cache.Set(key, ticket);
    }

    public async Task<AuthenticationTicket?> RetrieveAsync(string key, HttpContext httpContext, CancellationToken cancellationToken)
    {
        var ticket = await RetrieveAsync(key, () => _inner.RetrieveAsync(key, httpContext, cancellationToken));
        if (ticket is not null)
            AuthSessionKey.Remember(httpContext, key);
        return ticket;
    }

    public Task<AuthenticationTicket?> RetrieveAsync(string key) =>
        RetrieveAsync(key, () => _inner.RetrieveAsync(key));

    private async Task<AuthenticationTicket?> RetrieveAsync(string key, Func<Task<AuthenticationTicket?>> load)
    {
        var cached = _cache.TryGet(key);
        if (cached is not null)
            return cached;
        if (_cache.IsKnownMissing(key))
            return null;

        var ticket = await load();
        if (ticket is not null)
            _cache.Set(key, ticket);
        else
            _cache.SetMissing(key);
        return ticket;
    }

    public async Task RemoveAsync(string key)
    {
        _cache.Remove(key);
        await _inner.RemoveAsync(key);
    }
}
