// A very small JSON reader and writer. The one that comes with .NET drags in all of ASP.NET; this one is a page long.

using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.Text;

namespace nerdium
{
    /// <summary>A JSON object. Asking for something that isn't there gives null (or your fallback), never an error.</summary>
    public class Map : Dictionary<string, object>
    {
        public string Str(string k, string or = null) { object v; return TryGetValue(k, out v) && v is string ? (string)v : or; }
        public double Num(string k, double or = 0) { object v; if (!TryGetValue(k, out v) || v == null) return or; return v is double ? (double)v : v is int ? (int)v : v is long ? (long)v : or; }
        public bool Yes(string k) { object v; return TryGetValue(k, out v) && v is bool && (bool)v; }
        public Map Sub(string k) { object v; return TryGetValue(k, out v) && v is Map ? (Map)v : new Map(); }
        public List<object> List(string k) { object v; return TryGetValue(k, out v) && v is List<object> ? (List<object>)v : new List<object>(); }
    }

    public static class Json
    {
        public static Map Read(string s) { int i = 0; return Value(s, ref i, 0) as Map ?? new Map(); }

        static void Gap(string s, ref int i) { while (i < s.Length && s[i] <= ' ') i++; }
        static object Value(string s, ref int i, int deep)
        {
            if (deep > 200) throw new FormatException("JSON is too deep");
            Gap(s, ref i); if (i >= s.Length) throw new FormatException("JSON ended early");
            char c = s[i];
            if (c == '{')
            {
                var m = new Map(); i++; Gap(s, ref i); if (s[i] == '}') { i++; return m; }
                for (; ; )
                {
                    Gap(s, ref i); var k = Text(s, ref i); Gap(s, ref i); if (s[i++] != ':') throw new FormatException("JSON needs a colon");
                    m[k] = Value(s, ref i, deep + 1); Gap(s, ref i);
                    if (s[i] == ',') { i++; continue; }
                    if (s[i++] == '}') return m; throw new FormatException("JSON object isn't closed");
                }
            }
            if (c == '[')
            {
                var l = new List<object>(); i++; Gap(s, ref i); if (s[i] == ']') { i++; return l; }
                for (; ; )
                {
                    l.Add(Value(s, ref i, deep + 1)); Gap(s, ref i);
                    if (s[i] == ',') { i++; continue; }
                    if (s[i++] == ']') return l; throw new FormatException("JSON list isn't closed");
                }
            }
            if (c == '"') return Text(s, ref i);
            if (string.CompareOrdinal(s, i, "true", 0, 4) == 0) { i += 4; return true; }
            if (string.CompareOrdinal(s, i, "false", 0, 5) == 0) { i += 5; return false; }
            if (string.CompareOrdinal(s, i, "null", 0, 4) == 0) { i += 4; return null; }
            int from = i; while (i < s.Length && "+-.eE0123456789".IndexOf(s[i]) >= 0) i++;
            return double.Parse(s.Substring(from, i - from), NumberStyles.Float, CultureInfo.InvariantCulture);
        }
        static string Text(string s, ref int i)
        {
            if (s[i] != '"') throw new FormatException("JSON needs a quote"); i++;
            int from = i; while (s[i] != '"' && s[i] != '\\') i++;
            if (s[i] == '"') return s.Substring(from, i++ - from);
            var b = new StringBuilder(s, from, i - from, Math.Max(64, (i - from) * 2));
            for (; ; )
            {
                char c = s[i++];
                if (c == '"') return b.ToString();
                if (c != '\\') { b.Append(c); continue; }
                c = s[i++];
                switch (c)
                {
                    case 'n': b.Append('\n'); break; case 't': b.Append('\t'); break; case 'r': b.Append('\r'); break;
                    case 'b': b.Append('\b'); break; case 'f': b.Append('\f'); break;
                    case 'u': b.Append((char)int.Parse(s.Substring(i, 4), NumberStyles.HexNumber, CultureInfo.InvariantCulture)); i += 4; break;
                    default: b.Append(c); break;
                }
            }
        }

        public static string Write(object o) { var b = new StringBuilder(); Put(b, o); return b.ToString(); }
        static void Put(StringBuilder b, object o)
        {
            if (o == null) b.Append("null");
            else if (o is string) Quote(b, (string)o);
            else if (o is bool) b.Append((bool)o ? "true" : "false");
            else if (o is double) { var d = (double)o; b.Append(double.IsNaN(d) || double.IsInfinity(d) ? "0" : d.ToString("R", CultureInfo.InvariantCulture)); }
            else if (o is IDictionary)
            {
                b.Append('{'); bool first = true;
                foreach (DictionaryEntry e in (IDictionary)o) { if (!first) b.Append(','); first = false; Quote(b, (string)e.Key); b.Append(':'); Put(b, e.Value); }
                b.Append('}');
            }
            else if (o is IEnumerable) { b.Append('['); bool first = true; foreach (var e in (IEnumerable)o) { if (!first) b.Append(','); first = false; Put(b, e); } b.Append(']'); }
            else b.Append(Convert.ToString(o, CultureInfo.InvariantCulture));
        }
        static void Quote(StringBuilder b, string s)
        {
            b.Append('"');
            foreach (char c in s)
                if (c == '"' || c == '\\') b.Append('\\').Append(c);
                else if (c == '\n') b.Append("\\n"); else if (c == '\r') b.Append("\\r"); else if (c == '\t') b.Append("\\t");
                else if (c < ' ' || c == '\u2028' || c == '\u2029') b.Append("\\u").Append(((int)c).ToString("x4")); else b.Append(c);
            b.Append('"');
        }
    }
}
