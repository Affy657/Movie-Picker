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
    private readonly IUnitOfWork _unitOfWork;
    private readonly TimeProvider _clock;

    public ListAdminAuditHandler(IAdminAuditRepository audit, IUnitOfWork unitOfWork, TimeProvider clock)
    {
        _audit = audit;
        _unitOfWork = unitOfWork;
        _clock = clock;
    }

    public async Task<AdminAuditPageResponse> HandleAsync(long? beforeSeq, int limit, CancellationToken ct = default)
    {
        IReadOnlyList<AdminAuditEntry> page = [];
        var verification = AdminAuditVerification.Intact;
        await _unitOfWork.ExecuteAsync(async token =>
        {
            page = await _audit.ListNewestFirstAsync(beforeSeq, limit + 1, token);
            var head = await _audit.GetHeadAsync(token);
            var all = await _audit.ListOldestFirstAsync(token);
            verification = AdminAuditChain.Verify(all, head, _clock.GetUtcNow());
        }, ct);

        var items = page.Take(limit).ToList();
        return new AdminAuditPageResponse
        {
            Items = items.Select(AdminAuditEntryResponse.From).ToList(),
            NextBefore = page.Count > limit ? items[^1].Seq : null,
            Chain = verification.IsIntact ? AdminAuditPageResponse.IntactChain : AdminAuditPageResponse.BrokenChain,
            BrokenAtSeq = verification.BrokenAtSeq
        };
    }
}
