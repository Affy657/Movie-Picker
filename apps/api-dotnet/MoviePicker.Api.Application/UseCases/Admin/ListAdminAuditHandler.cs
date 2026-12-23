using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Admin;

namespace MoviePicker.Api.Application.UseCases.Admin;

public interface IListAdminAuditHandler
{
    Task<AdminAuditPageResponse> HandleAsync(long? beforeSeq, int limit, CancellationToken ct = default);
}

public sealed class ListAdminAuditHandler : IListAdminAuditHandler
{
    public const int DefaultLimit = 20;
    public const int MaxLimit = 100;

    private readonly IAdminAuditRepository _audit;
    private readonly IUserRepository _users;
    private readonly TimeProvider _clock;

    public ListAdminAuditHandler(IAdminAuditRepository audit, IUserRepository users, TimeProvider clock)
    {
        _audit = audit;
        _users = users;
        _clock = clock;
    }

    public async Task<AdminAuditPageResponse> HandleAsync(long? beforeSeq, int limit, CancellationToken ct = default)
    {
        var head = await _audit.GetHeadAsync(ct);
        var page = await _audit.ListNewestFirstAsync(beforeSeq, limit + 1, ct);
        var verification = await VerifyAsync(head, ct);

        var items = page.Take(limit).ToList();
        var targets = await TargetsOfAsync(items, ct);
        return new AdminAuditPageResponse
        {
            Items = items.Select(entry => AdminAuditEntryResponse.From(entry, targets.GetValueOrDefault(entry.TargetUserId ?? string.Empty))).ToList(),
            NextBefore = page.Count > limit ? items[^1].Seq : null,
            Chain = verification.IsIntact ? AdminAuditPageResponse.IntactChain : AdminAuditPageResponse.BrokenChain,
            BrokenAtSeq = verification.BrokenAtSeq
        };
    }

    private async Task<IReadOnlyDictionary<string, UserCard>> TargetsOfAsync(IEnumerable<AdminAuditEntry> entries, CancellationToken ct)
    {
        var ids = entries.Select(entry => entry.TargetUserId).OfType<string>().Distinct(StringComparer.Ordinal).ToList();
        return (await _users.ListCardsByIdsAsync(ids, ct)).ToDictionary(card => card.Id, StringComparer.Ordinal);
    }

    private async Task<AdminAuditVerification> VerifyAsync(AdminAuditHead? head, CancellationToken ct)
    {
        var verifier = new AdminAuditChainVerifier(_clock.GetUtcNow());
        await foreach (var entry in _audit.StreamOldestFirstAsync(head?.LastSeq ?? 0, ct))
            verifier.Add(entry);
        return verifier.Complete(head);
    }
}
