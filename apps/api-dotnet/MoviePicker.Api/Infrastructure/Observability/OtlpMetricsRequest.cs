namespace MoviePicker.Api.Infrastructure.Observability;

internal static class OtlpMetricsRequest
{
    private const int ResourceMetricsField = 1;
    private const int ScopeMetricsField = 2;
    private const int MetricsField = 2;
    private const int DataPointsField = 1;
    private const int VarintWireType = 0;
    private const int Fixed64WireType = 1;
    private const int LengthDelimitedWireType = 2;
    private const int Fixed32WireType = 5;

    private static readonly int[] MetricDataFields = [5, 7, 9, 10, 11];

    private readonly record struct Field(int Number, ReadOnlyMemory<byte> Encoded, ReadOnlyMemory<byte> Payload);

    private sealed class Envelope(byte[] header)
    {
        public byte[] Header { get; } = header;
    }

    private sealed class MetricShape(byte[] header, int dataField, byte[] dataHeader)
    {
        public byte[] Header { get; } = header;

        public int DataField { get; } = dataField;

        public byte[] DataHeader { get; } = dataHeader;
    }

    private sealed record DataPoint(Envelope Resource, Envelope Scope, MetricShape Metric, ReadOnlyMemory<byte> Encoded);

    internal static int DataPointCount(ReadOnlyMemory<byte> request) => DataPoints(request).Count;

    internal static IReadOnlyList<byte[]> SplitByDataPoints(ReadOnlyMemory<byte> request, int maxDataPoints)
    {
        var points = DataPoints(request);
        if (points.Count <= maxDataPoints)
            return [request.ToArray()];
        return [.. points.Chunk(maxDataPoints).Select(Encode)];
    }

    private static List<DataPoint> DataPoints(ReadOnlyMemory<byte> request)
    {
        var points = new List<DataPoint>();
        foreach (var resourceMetrics in Fields(request).Where(f => f.Number == ResourceMetricsField))
        {
            var resource = new Envelope(HeaderWithout(resourceMetrics.Payload, ScopeMetricsField));
            foreach (var scopeMetrics in Fields(resourceMetrics.Payload).Where(f => f.Number == ScopeMetricsField))
            {
                var scope = new Envelope(HeaderWithout(scopeMetrics.Payload, MetricsField));
                foreach (var metric in Fields(scopeMetrics.Payload).Where(f => f.Number == MetricsField))
                    points.AddRange(DataPointsOf(resource, scope, metric.Payload));
            }
        }

        return points;
    }

    private static IEnumerable<DataPoint> DataPointsOf(Envelope resource, Envelope scope, ReadOnlyMemory<byte> metric)
    {
        var fields = Fields(metric);
        var header = Concat(fields.Where(f => !MetricDataFields.Contains(f.Number)));
        foreach (var data in fields.Where(f => MetricDataFields.Contains(f.Number)))
        {
            var shape = new MetricShape(header, data.Number, HeaderWithout(data.Payload, DataPointsField));
            foreach (var point in Fields(data.Payload).Where(f => f.Number == DataPointsField))
                yield return new DataPoint(resource, scope, shape, point.Encoded);
        }
    }

    private static byte[] Encode(DataPoint[] points)
    {
        using var request = new MemoryStream();
        foreach (var byResource in points.GroupBy(p => p.Resource))
        {
            using var resourceMetrics = new MemoryStream();
            resourceMetrics.Write(byResource.Key.Header);
            foreach (var byScope in byResource.GroupBy(p => p.Scope))
            {
                using var scopeMetrics = new MemoryStream();
                scopeMetrics.Write(byScope.Key.Header);
                foreach (var byMetric in byScope.GroupBy(p => p.Metric))
                    WriteLengthDelimited(scopeMetrics, MetricsField, EncodeMetric(byMetric.Key, byMetric));
                WriteLengthDelimited(resourceMetrics, ScopeMetricsField, scopeMetrics.ToArray());
            }

            WriteLengthDelimited(request, ResourceMetricsField, resourceMetrics.ToArray());
        }

        return request.ToArray();
    }

    private static byte[] EncodeMetric(MetricShape shape, IEnumerable<DataPoint> points)
    {
        using var data = new MemoryStream();
        data.Write(shape.DataHeader);
        foreach (var point in points)
            data.Write(point.Encoded.Span);
        using var metric = new MemoryStream();
        metric.Write(shape.Header);
        WriteLengthDelimited(metric, shape.DataField, data.ToArray());
        return metric.ToArray();
    }

    private static byte[] HeaderWithout(ReadOnlyMemory<byte> message, int repeatedField) =>
        Concat(Fields(message).Where(f => f.Number != repeatedField));

    private static byte[] Concat(IEnumerable<Field> fields)
    {
        using var bytes = new MemoryStream();
        foreach (var field in fields)
            bytes.Write(field.Encoded.Span);
        return bytes.ToArray();
    }

    private static List<Field> Fields(ReadOnlyMemory<byte> message)
    {
        var fields = new List<Field>();
        var position = 0;
        while (position < message.Length)
        {
            var start = position;
            var tag = ReadVarint(message.Span, ref position);
            var number = checked((int)(tag >> 3));
            var payload = ReadOnlyMemory<byte>.Empty;
            switch ((int)(tag & 7))
            {
                case VarintWireType:
                    ReadVarint(message.Span, ref position);
                    break;
                case Fixed64WireType:
                    position += sizeof(ulong);
                    break;
                case LengthDelimitedWireType:
                    var length = checked((int)ReadVarint(message.Span, ref position));
                    if (length > message.Length - position)
                        throw new FormatException("Truncated OTLP metrics request.");
                    payload = message.Slice(position, length);
                    position += length;
                    break;
                case Fixed32WireType:
                    position += sizeof(uint);
                    break;
                default:
                    throw new FormatException("Unsupported protobuf wire type in an OTLP metrics request.");
            }

            if (number <= 0 || position > message.Length)
                throw new FormatException("Truncated OTLP metrics request.");
            fields.Add(new Field(number, message[start..position], payload));
        }

        return fields;
    }

    private static ulong ReadVarint(ReadOnlySpan<byte> message, ref int position)
    {
        ulong value = 0;
        for (var shift = 0; shift < 64; shift += 7)
        {
            if (position >= message.Length)
                throw new FormatException("Truncated OTLP metrics request.");
            var current = message[position++];
            value |= (ulong)(current & 0x7F) << shift;
            if ((current & 0x80) == 0)
                return value;
        }

        throw new FormatException("Malformed varint in an OTLP metrics request.");
    }

    private static void WriteLengthDelimited(Stream destination, int fieldNumber, ReadOnlySpan<byte> payload)
    {
        WriteVarint(destination, ((ulong)fieldNumber << 3) | LengthDelimitedWireType);
        WriteVarint(destination, (ulong)payload.Length);
        destination.Write(payload);
    }

    private static void WriteVarint(Stream destination, ulong value)
    {
        while (value >= 0x80)
        {
            destination.WriteByte((byte)(value | 0x80));
            value >>= 7;
        }

        destination.WriteByte((byte)value);
    }
}
