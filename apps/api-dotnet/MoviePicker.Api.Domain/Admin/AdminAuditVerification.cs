namespace MoviePicker.Api.Domain.Admin;

public sealed record AdminAuditVerification(long? BrokenAtSeq)
{
    public static readonly AdminAuditVerification Intact = new((long?)null);

    public bool IsIntact => BrokenAtSeq is null;
}
