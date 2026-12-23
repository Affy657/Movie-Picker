using System.Text;

namespace MoviePicker.Api.Infrastructure.Security;

public sealed class AccountCipher
{
    private readonly byte[] _key;
    private readonly string _accountId;

    internal AccountCipher(byte[] key, string accountId)
    {
        _key = key;
        _accountId = accountId;
    }

    public byte[] Seal(string field, string value) =>
        SealedPayload.Seal(_key, Encoding.UTF8.GetBytes(value), ContextOf(field));

    public string Open(string field, byte[] payload) =>
        Encoding.UTF8.GetString(SealedPayload.Open(_key, payload, ContextOf(field)));

    private string ContextOf(string field) => $"MoviePicker.AccountData.v1|{_accountId}|{field}";
}
