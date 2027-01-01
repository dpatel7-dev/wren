// Your passwords, locked up. One file, data\vault.json, and nothing in it can be read without the key.
//
//   What's in it is sealed with AES-256, and signed with HMAC-SHA256, so a changed file is noticed instead of believed.
//   The key is random. Windows keeps it for your account (DPAPI), or your own main password does (PBKDF2, 600,000 rounds).
//   Nothing here ever writes a password down any other way, and the interface is only told names and sites.

using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;

namespace nerdium
{
    class Login { public string Id, Site, User, Pass; public double At; public bool Leaked; }

    class Vault
    {
        const int Rounds = 600000;
        static readonly byte[] Salt = Encoding.UTF8.GetBytes("wren.vault") /* its first name: changing this would lock people out */; static readonly UTF8Encoding Utf8 = new UTF8Encoding(false);
        readonly string file = Path.Combine(Files.Home, "data", "vault.json");
        byte[] key; Map head = new Map(); List<Login> all = new List<Login>(); HashSet<string> never = new HashSet<string>(); Login dropped; string why;
        readonly Dictionary<string, Login> asks = new Dictionary<string, Login>(); int asked;

        public Vault() { Load(); }
        bool Locked { get { return head.Str("lock") == "password"; } }
        public bool Open { get { return key != null; } }

        void Load()
        {
            key = null; why = null; all.Clear(); never.Clear(); head = new Map { { "lock", "windows" } };
            try
            {
                if (!File.Exists(file)) { if (File.Exists(file + ".old")) File.Copy(file + ".old", file); else { key = Random(64); return; } }
                head = Json.Read(File.ReadAllText(file, Utf8)); if (head.Str("data") == null) throw new FormatException();
                if (!Locked) { key = ProtectedData.Unprotect(Convert.FromBase64String(head.Str("key")), Salt, DataProtectionScope.CurrentUser); Fill(); }
            }
            catch (Exception) { key = null; why = "The file with your passwords can’t be opened. That happens when it was made by another Windows account or on another PC, or when it’s damaged. Nothing has been deleted."; }
        }
        void Fill()
        {
            var m = Json.Read(Utf8.GetString(Unseal(Convert.FromBase64String(head.Str("data")), key))); all.Clear(); never.Clear();
            foreach (var o in m.List("logins")) { var l = (Map)o; all.Add(new Login { Id = l.Str("id"), Site = l.Str("site"), User = l.Str("user", ""), Pass = l.Str("pass", ""), At = l.Num("at"), Leaked = l.Yes("leaked") }); }
            foreach (var o in m.List("never")) if (o is string) never.Add((string)o);
        }
        void Save()
        {
            Need(); var m = new Map { { "logins", all.Select(l => (object)new Map { { "id", l.Id }, { "site", l.Site }, { "user", l.User }, { "pass", l.Pass }, { "at", l.At }, { "leaked", l.Leaked } }).ToList() }, { "never", never.Cast<object>().ToList() } };
            if (!Locked) head["key"] = Convert.ToBase64String(ProtectedData.Protect(key, Salt, DataProtectionScope.CurrentUser));
            head["v"] = 1.0; head["data"] = Convert.ToBase64String(Seal(Utf8.GetBytes(Json.Write(m)), key));
            Directory.CreateDirectory(Path.GetDirectoryName(file)); File.WriteAllText(file + ".new", Json.Write(head), Utf8);
            if (File.Exists(file)) File.Replace(file + ".new", file, file + ".old"); else File.Move(file + ".new", file);
        }
        void Need() { if (why != null) throw new Exception(why); if (key == null) throw new Exception("your passwords are locked"); }
        /// <summary>When the file can't be opened, put it aside (not away) and begin a new one.</summary>
        public void Fresh()
        {
            if (why == null) return; var aside = file + ".unreadable-" + DateTime.Now.ToString("yyyyMMdd-HHmmss"); if (File.Exists(file)) File.Move(file, aside); if (File.Exists(file + ".old")) File.Move(file + ".old", aside + ".old"); Load();
        }

        // ── locking and unlocking ──
        static byte[] Random(int n) { var b = new byte[n]; using (var r = RandomNumberGenerator.Create()) r.GetBytes(b); return b; }
        static byte[] Mac(byte[] k, byte[] what) { using (var h = new HMACSHA256(k)) return h.ComputeHash(what); }
        static byte[] Part(byte[] k, int half) { var b = new byte[32]; Buffer.BlockCopy(k, half * 32, b, 0, 32); return b; }
        static byte[] Join(params byte[][] l) { var b = new byte[l.Sum(x => x.Length)]; int at = 0; foreach (var x in l) { Buffer.BlockCopy(x, 0, b, at, x.Length); at += x.Length; } return b; }
        /// <summary>Sealed: 16 bytes that are different every time, the scrambled part, and a signature over both.</summary>
        static byte[] Seal(byte[] plain, byte[] k)
        {
            using (var a = Aes.Create()) { a.KeySize = 256; a.Mode = CipherMode.CBC; a.Padding = PaddingMode.PKCS7; a.Key = Part(k, 0); a.IV = Random(16); using (var t = a.CreateEncryptor()) { var body = Join(a.IV, t.TransformFinalBlock(plain, 0, plain.Length)); return Join(body, Mac(Part(k, 1), body)); } }
        }
        static byte[] Unseal(byte[] all, byte[] k)
        {
            if (all.Length < 64) throw new CryptographicException(); var body = new byte[all.Length - 32]; Buffer.BlockCopy(all, 0, body, 0, body.Length); var mac = Mac(Part(k, 1), body);
            int off = 0; for (int i = 0; i < 32; i++) off |= mac[i] ^ all[body.Length + i]; if (off != 0) throw new CryptographicException(); // checked before anything is unscrambled
            using (var a = Aes.Create()) { a.KeySize = 256; a.Mode = CipherMode.CBC; a.Padding = PaddingMode.PKCS7; a.Key = Part(k, 0); var iv = new byte[16]; Buffer.BlockCopy(body, 0, iv, 0, 16); a.IV = iv; using (var t = a.CreateDecryptor()) return t.TransformFinalBlock(body, 16, body.Length - 16); }
        }
        static byte[] FromPassword(string pass, byte[] salt, int rounds)
        {
            using (var d = new Rfc2898DeriveBytes(Utf8.GetBytes(pass.Normalize(NormalizationForm.FormKC)), salt, rounds, HashAlgorithmName.SHA256)) { var k = d.GetBytes(32); return Join(Mac(k, new byte[] { 1 }), Mac(k, new byte[] { 2 })); }
        }
        public async Task Unlock(string pass)
        {
            if (why != null) throw new Exception(why); if (!Locked || key != null) return; var salt = Convert.FromBase64String(head.Str("salt")); int rounds = Math.Max(100000, Math.Min(10000000, (int)head.Num("rounds", Rounds)));
            var k = await Task.Run(() => FromPassword(pass ?? "", salt, rounds)); byte[] got;
            try { got = Unseal(Convert.FromBase64String(head.Str("key")), k); } catch (CryptographicException) { throw new Exception("That isn’t it. Try again."); }
            key = got; try { Fill(); } catch { key = null; throw new Exception("That’s right, but the file is damaged."); }
        }
        public void Lock() { if (!Locked) return; key = null; all.Clear(); never.Clear(); dropped = null; }
        /// <summary>Set a main password, or take it off with an empty one. The key is made new, so an old copy of the file is no way around it.</summary>
        public async Task Password(string pass)
        {
            Need(); if (!string.IsNullOrEmpty(pass) && pass.Length < 10) throw new Exception("At least ten letters, please"); var k = Random(64); var h = new Map();
            if (string.IsNullOrEmpty(pass)) h["lock"] = "windows";
            else { var salt = Random(16); var from = await Task.Run(() => FromPassword(pass, salt, Rounds)); h["lock"] = "password"; h["salt"] = Convert.ToBase64String(salt); h["rounds"] = (double)Rounds; h["key"] = Convert.ToBase64String(Seal(k, from)); }
            Need(); var was = head; var had = key; head = h; key = k; try { Save(); } catch { head = was; key = had; throw; }
            try { File.Delete(file + ".old"); } catch { }
        }

        // ── what's in it ──
        public static string SiteOf(string s)
        {
            s = (s ?? "").Trim(); Uri u; if (!s.Contains("://")) s = "https://" + s; if (!Uri.TryCreate(s, UriKind.Absolute, out u) || (u.Scheme != "https" && u.Scheme != "http") || u.Host == "") return null;
            var h = u.IdnHost.ToLowerInvariant().TrimEnd('.'); return h.StartsWith("www.") ? h.Substring(4) : h;
        }
        static double Now { get { return (DateTime.UtcNow - new DateTime(1970, 1, 1)).TotalMilliseconds; } }
        public Map State(bool hello) { return new Map { { "state", why != null ? "off" : key != null ? "open" : "locked" }, { "lock", Locked ? "password" : "windows" }, { "count", (double)all.Count }, { "sites", all.Select(l => (object)l.Site).Distinct().ToList() }, { "hello", hello }, { "why", why }, { "broken", why != null } }; }
        public List<object> List()
        {
            Need(); var times = all.GroupBy(l => l.Pass).ToDictionary(g => g.Key, g => g.Count());
            return all.OrderBy(l => l.Site, StringComparer.OrdinalIgnoreCase).ThenBy(l => l.User).Select(l => (object)new Map { { "id", l.Id }, { "site", l.Site }, { "user", l.User }, { "at", l.At }, { "weak", Weak(l) }, { "again", times[l.Pass] > 1 }, { "leaked", l.Leaked } }).ToList();
        }
        static bool Weak(Login l)
        {
            var p = l.Pass; int kinds = (Regex.IsMatch(p, "[a-z]") ? 1 : 0) + (Regex.IsMatch(p, "[A-Z]") ? 1 : 0) + (Regex.IsMatch(p, @"\d") ? 1 : 0) + (Regex.IsMatch(p, @"[^A-Za-z0-9]") ? 1 : 0); var low = p.ToLowerInvariant();
            return p.Length < 8 || (p.Length < 12 && kinds < 3) || p.Distinct().Count() < 5 || Regex.IsMatch(low, "password|qwerty|12345|letmein|iloveyou|abc123") || (l.User.Length > 3 && low.Contains(l.User.ToLowerInvariant().Split('@')[0]));
        }
        public Login Get(string id) { Need(); var l = all.Find(x => x.Id == id); if (l == null) throw new Exception("That one isn’t here any more"); return l; }
        public List<Login> For(string site) { return key == null || site == null ? new List<Login>() : all.Where(l => l.Site == site).OrderByDescending(l => l.At).ToList(); }
        public void Used(Login l) { l.At = Now; try { Save(); } catch { /* only the order they're offered in */ } }
        public void Put(string id, string where, string user, string pass)
        {
            Need(); var site = SiteOf(where); user = user ?? ""; if (site == null || !Regex.IsMatch(site, @"^(localhost|[\w-]+(\.[\w-]+)+|\[[0-9a-f:]+\])$")) throw new Exception("That doesn’t look like a site. Something like example.com");
            var l = id != null ? Get(id) : all.Find(x => x.Site == site && string.Equals(x.User, user, StringComparison.OrdinalIgnoreCase)); if (string.IsNullOrEmpty(pass) && l == null) throw new Exception("There’s no password to keep");
            if (l == null) all.Add(l = new Login { Id = Guid.NewGuid().ToString("N").Substring(0, 12) }); l.Site = site; l.User = user; if (!string.IsNullOrEmpty(pass) && pass != l.Pass) { l.Pass = pass; l.Leaked = false; } l.At = Now; Save();
        }
        public void Drop(string id) { var l = Get(id); all.Remove(l); dropped = l; Save(); }
        public void Undrop() { Need(); if (dropped != null) { all.Add(dropped); dropped = null; Save(); } }

        // ── somebody just signed in ──
        /// <summary>Is this worth asking about? Gives { ask, kind, site, user }, or null if it's saved already or not wanted.</summary>
        public Map Offer(string site, string user, string pass)
        {
            if (why != null || never.Contains(site)) return null; var mine = For(site); var same = mine.Find(l => string.Equals(l.User, user, StringComparison.OrdinalIgnoreCase)) ?? (user == "" && mine.Count == 1 ? mine[0] : null);
            if (same != null && same.Pass == pass || user == "" && mine.Exists(l => l.Pass == pass)) { if (same != null) Used(same); return null; }
            foreach (var old in asks.Where(a => a.Value.Site == site || Now - a.Value.At > 6e5).Select(a => a.Key).ToList()) asks.Remove(old);
            var id = "a" + ++asked; asks[id] = new Login { Id = same == null ? null : same.Id, Site = site, User = same == null ? user : same.User, Pass = pass, At = Now }; return new Map { { "ask", id }, { "kind", same == null ? "new" : "changed" }, { "site", site }, { "user", asks[id].User } };
        }
        Login Take(string ask) { Login l; if (ask == null || !asks.TryGetValue(ask, out l)) throw new Exception("That was too long ago. Sign in again and I’ll ask once more"); return l; }
        public void Keep(string ask) { Need(); var l = Take(ask); Put(l.Id != null && all.Exists(x => x.Id == l.Id) ? l.Id : null, l.Site, l.User, l.Pass); asks.Remove(ask); }
        public void Forget(string ask) { asks.Remove(ask ?? ""); }
        public void Never(string ask) { Login l; if (!asks.TryGetValue(ask ?? "", out l)) return; asks.Remove(ask); if (key != null) { never.Add(l.Site); Save(); } }

        // ── bringing them over, and checking them ──
        string from;
        /// <summary>A CSV file from another browser. It's read here, and nothing of it is written down unsealed.</summary>
        public Map Import(string path)
        {
            Need(); var rows = Csv(File.ReadAllText(path, Encoding.UTF8)); if (rows.Count < 2) throw new Exception("There’s nothing in that file I can read"); var top = rows[0].Select(c => c.Trim().Trim('\uFEFF').ToLowerInvariant()).ToList();
            Func<string[], int> at = names => top.FindIndex(c => names.Contains(c)); int u = at(new[] { "url", "website", "login_uri", "hostname", "web site" }), n = at(new[] { "username", "login_username", "user", "login", "email" }), p = at(new[] { "password", "login_password" });
            if (u < 0 || p < 0) throw new Exception("That doesn’t look like a file of passwords. It should start with a line that says url, username, password");
            int added = 0, same = 0;
            foreach (var r in rows.Skip(1).Take(20000))
            {
                if (r.Count <= Math.Max(u, p)) continue; var site = SiteOf(r[u]); var pass = r[p]; var user = n >= 0 && n < r.Count ? r[n] : ""; if (site == null || pass == "" || Regex.IsMatch(r[u], "^android://")) continue;
                if (all.Exists(l => l.Site == site && string.Equals(l.User, user, StringComparison.OrdinalIgnoreCase))) { same++; continue; }
                all.Add(new Login { Id = Guid.NewGuid().ToString("N").Substring(0, 12), Site = site, User = user, Pass = pass, At = Now }); added++;
            }
            if (added > 0) Save(); from = path; return new Map { { "added", (double)added }, { "same", (double)same }, { "name", Path.GetFileName(path) } };
        }
        /// <summary>Only ever the file that was just brought in.</summary>
        public void Shred() { if (from == null) return; var p = from; from = null; if (File.Exists(p)) { try { using (var s = File.OpenWrite(p)) { var z = new byte[s.Length]; s.Write(z, 0, z.Length); } } catch (IOException) { } File.Delete(p); } }
        static List<List<string>> Csv(string s)
        {
            var rows = new List<List<string>>(); var row = new List<string>(); var b = new StringBuilder(); bool q = false; int i = 0;
            for (; i < s.Length; i++)
            {
                char c = s[i]; if (q) { if (c == '"') { if (i + 1 < s.Length && s[i + 1] == '"') { b.Append('"'); i++; } else q = false; } else b.Append(c); continue; }
                if (c == '"' && b.Length == 0) q = true; else if (c == ',') { row.Add(b.ToString()); b.Clear(); } else if (c == '\n' || c == '\r') { if (c == '\r' && i + 1 < s.Length && s[i + 1] == '\n') i++; row.Add(b.ToString()); b.Clear(); if (row.Count > 1 || row[0] != "") rows.Add(row); row = new List<string>(); } else b.Append(c);
            }
            if (b.Length > 0 || row.Count > 0) { row.Add(b.ToString()); rows.Add(row); } return rows;
        }
        /// <summary>Asks haveibeenpwned.com. It hears five letters of a scrambled code, which hundreds of passwords share, and answers with
        /// all of those; the matching happens here. It never learns the password, the site, or whether there was a match.</summary>
        public async Task<double> Leaks()
        {
            Need(); var codes = all.ToDictionary(l => l.Id, l => Code(l.Pass)); var lists = new Dictionary<string, HashSet<string>>();
            foreach (var five in codes.Values.Select(c => c.Substring(0, 5)).Distinct().ToList())
                using (var w = new WebClient()) { ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12; w.Headers["User-Agent"] = "nerdium-browser"; w.Headers["Add-Padding"] = "true"; string got; try { got = await w.DownloadStringTaskAsync("https://api.pwnedpasswords.com/range/" + five); } catch (WebException) { throw new Exception("I couldn’t reach haveibeenpwned.com. Try again in a while"); } lists[five] = new HashSet<string>(got.Split('\n').Select(x => x.Trim().Split(':')).Where(x => x.Length == 2 && x[1] != "0").Select(x => x[0])); }
            Need(); foreach (var l in all) { string c; if (codes.TryGetValue(l.Id, out c) && c == Code(l.Pass)) l.Leaked = lists[c.Substring(0, 5)].Contains(c.Substring(5)); } Save(); return all.Count(l => l.Leaked);
        }
        static string Code(string p) { using (var h = SHA1.Create()) return BitConverter.ToString(h.ComputeHash(Utf8.GetBytes(p))).Replace("-", ""); }
    }
}
