using System.Reflection;
using System.Reflection.Emit;

namespace MoviePicker.Api.Infrastructure.Web.OpenApi;

internal static class IlMethodReader
{
    private const byte TwoByteOpCodePrefix = 0xFE;
    private const int SwitchTargetSize = 4;

    private static readonly Dictionary<short, OpCode> OpCodesByValue = typeof(OpCodes)
        .GetFields(BindingFlags.Public | BindingFlags.Static)
        .Select(field => (OpCode)field.GetValue(null)!)
        .ToDictionary(opCode => opCode.Value);

    public static IEnumerable<(OperandType Kind, int Token)> TokensOf(MethodBase method)
    {
        var il = SafeIl(method);
        var position = 0;
        while (position < il.Length)
        {
            var opCode = ReadOpCode(il, ref position);
            if (opCode.OperandType is OperandType.InlineMethod or OperandType.InlineString)
                yield return (opCode.OperandType, BitConverter.ToInt32(il, position));
            position += OperandSize(opCode.OperandType, il, position);
        }
    }

    private static byte[] SafeIl(MethodBase method)
    {
        try
        {
            return method.GetMethodBody()?.GetILAsByteArray() ?? [];
        }
        catch (InvalidOperationException)
        {
            return [];
        }
    }

    private static OpCode ReadOpCode(byte[] il, ref int position)
    {
        var first = il[position++];
        if (first != TwoByteOpCodePrefix)
            return OpCodesByValue[first];
        var second = il[position++];
        return OpCodesByValue[unchecked((short)((TwoByteOpCodePrefix << 8) | second))];
    }

    private static int OperandSize(OperandType kind, byte[] il, int position) => kind switch
    {
        OperandType.InlineNone => 0,
        OperandType.ShortInlineBrTarget or OperandType.ShortInlineI or OperandType.ShortInlineVar => 1,
        OperandType.InlineVar => 2,
        OperandType.InlineI8 or OperandType.InlineR => 8,
        OperandType.InlineSwitch => SwitchTargetSize + (SwitchTargetSize * BitConverter.ToInt32(il, position)),
        _ => 4
    };
}
