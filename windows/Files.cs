// Nerdium's own files: settings, history, saved pages. All in one folder, all readable text, and nowhere else. (Passwords are another matter: Vault.cs.)

using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;

namespace nerdium
{
    static class Files
    {
        /// <summary>NERDIUM_HOME moves everything somewhere else, for trying things out without touching the real one.</summary>
        public static readonly string Home = Find();
        static string Find()
        {
            var given = Environment.GetEnvironmentVariable("NERDIUM_HOME"); if (!string.IsNullOrEmpty(given)) return Path.GetFullPath(given);
            string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), home = Path.Combine(local, "nerdium"), before = Path.Combine(local, "wren");
            // it used to be called wren: bring everything along, once. If something still has hold of it, at least the files that matter
            if (!Directory.Exists(home) && Directory.Exists(Path.Combine(before, "data")))
                try { Directory.Move(before, home); }
                catch { try { Directory.CreateDirectory(Path.Combine(home, "data")); foreach (var f in Directory.GetFiles(Path.Combine(before, "data"))) File.Copy(f, Path.Combine(home, "data", Path.GetFileName(f)), true); } catch { } }
            return home;
        }
        public static readonly string App = AppDomain.CurrentDomain.BaseDirectory;
        public static string Mark { get { uint h = 2166136261; foreach (char c in Home.ToLowerInvariant()) h = (h ^ c) * 16777619; return h.ToString("x8"); } }
        static readonly UTF8Encoding Utf8 = new UTF8Encoding(false);

        /// <summary>The interface asks for files by name. Only these shapes of name exist, so it can't reach anything else, and the passwords (Vault.cs) aren't one of them.</summary>
        static string At(string name)
        {
            if (name == null || !Regex.IsMatch(name, @"\A(?!vault)[a-z]{1,20}\.jsonl?\z")) throw new ArgumentException("not one of Nerdium's files");
            Directory.CreateDirectory(Path.Combine(Home, "data")); return Path.Combine(Home, "data", name);
        }
        public static string Read(string name) { var p = At(name); if (!File.Exists(p) && File.Exists(p + ".old")) p += ".old"; return File.Exists(p) ? File.ReadAllText(p, Utf8) : null; }
        /// <summary>Written beside the old one and then swapped, so a power cut can't leave half a file.</summary>
        public static void Write(string name, string text)
        {
            var p = At(name); File.WriteAllText(p + ".new", text ?? "", Utf8);
            if (File.Exists(p)) File.Replace(p + ".new", p, p + ".old"); else File.Move(p + ".new", p);
        }
        public static void Append(string name, string text) { File.AppendAllText(At(name), text, Utf8); }
        public static void Drop(string name) { var p = At(name); File.Delete(p); File.Delete(p + ".old"); }

        /// <summary>The newest lines that have every one of these words in them. Reads a line at a time, so a big file costs no memory.</summary>
        public static List<object> Grep(string name, List<object> words, int max)
        {
            var p = At(name); var found = new List<object>(); if (!File.Exists(p) || words.Count == 0) return found;
            foreach (var line in File.ReadLines(p, Utf8))
            {
                bool all = true; foreach (string w in words) if (line.IndexOf(w, StringComparison.OrdinalIgnoreCase) < 0) { all = false; break; }
                if (all) { found.Add(line); if (found.Count > max) found.RemoveAt(0); }
            }
            return found;
        }

        public static bool IsPage(string path) { return Regex.IsMatch(path, @"\.(html?|xhtml|pdf|svg)\z", RegexOptions.IgnoreCase); }

        // ── bookmarks from the browser you had before (only when you press the button) ──
        static readonly string[,] Others = { { "Chrome", @"Google\Chrome\User Data" }, { "Edge", @"Microsoft\Edge\User Data" }, { "Brave", @"BraveSoftware\Brave-Browser\User Data" }, { "Vivaldi", @"Vivaldi\User Data" } };
        static string Theirs(int i)
        {
            var root = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), Others[i, 1]);
            foreach (var d in new[] { "Default", "Profile 1", "Profile 2" }) { var p = Path.Combine(root, d, "Bookmarks"); if (File.Exists(p)) return p; }
            return null;
        }
        public static List<object> OtherBrowsers() { var l = new List<object>(); for (int i = 0; i < Others.GetLength(0); i++) if (Theirs(i) != null) l.Add(Others[i, 0]); return l; }
        public static string TheirBookmarks(string who) { for (int i = 0; i < Others.GetLength(0); i++) if (Others[i, 0] == who) { var p = Theirs(i); return p == null ? null : File.ReadAllText(p, Utf8); } return null; }
    }
}
