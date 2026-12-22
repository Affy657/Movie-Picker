using MoviePicker.Api.Domain.Admin;

namespace MoviePicker.Api.Application.Ports;

public interface IAdminAuditRepository
{
    Task<AdminAuditHead?> GetHeadAsync(CancellationToken ct = default);

    Task AppendAsync(AdminAuditEntry entry, CancellationToken ct = default);

    Task<IReadOnlyList<AdminAuditEntry>> ListNewestFirstAsync(long? beforeSeq, int limit, CancellationToken ct = default);

    IAsyncEnumerable<AdminAuditEntry> StreamOldestFirstAsync(long upToSeq, CancellationToken ct = default);
}
