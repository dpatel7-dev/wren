// nerdium-setup.exe: one small window that puts Nerdium on this PC. No administrator password, and nothing outside your own
// user folder. Nerdium itself is packed inside this file, so it needs no internet.
//
// It unpacks into %LOCALAPPDATA%\Programs\nerdium, and then "nerdium.exe --setup" (windows/Reach.cs) does the rest: Start,
// the desktop shortcut, and what Windows needs to know. Run it again to update.
//
// For testing: NERDIUM_DIR (another place to put it), NERDIUM_PLAIN=1 (only the files), and "--quiet" (no window).

using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("Nerdium setup")]
[assembly: AssemblyProduct("Nerdium")]
[assembly: AssemblyDescription("Nerdium setup")]
[assembly: AssemblyCopyright("MIT licence")]

namespace nerdium
{
    static class Put
    {
        public static string Dir { get { var d = Environment.GetEnvironmentVariable("NERDIUM_DIR"); return Path.GetFullPath(string.IsNullOrEmpty(d) ? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "nerdium") : d); } }
        static string Exe(string dir) { return Path.Combine(dir, "nerdium.exe"); }

        /// <summary>Is Nerdium open? Asks it to close, and gives it ten seconds to write down your tabs.</summary>
        static void Close(string dir)
        {
            foreach (var p in Process.GetProcessesByName("nerdium"))
                using (p)
                {
                    string at; try { at = p.MainModule.FileName; } catch { continue; } // somebody else's
                    if (!string.Equals(at, Exe(dir), StringComparison.OrdinalIgnoreCase)) continue;
                    p.CloseMainWindow(); if (!p.WaitForExit(10000)) throw new Exception("Nerdium is still open. Close it, then try again.");
                }
        }

        public static void In(bool desktop)
        {
            string dir = Dir, fresh = dir + ".new", old = dir + ".old";
            // an existing folder is only ever replaced when it's Nerdium's own
            foreach (var d in new[] { dir, fresh, old }) if (Directory.Exists(d) && !File.Exists(Exe(d)) && Directory.GetFileSystemEntries(d).Length > 0) throw new Exception("There’s something else in " + d + " already, so nothing was changed.");
            Close(dir);
            foreach (var d in new[] { fresh, old }) if (Directory.Exists(d)) Directory.Delete(d, true);
            Directory.CreateDirectory(fresh);
            using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("nerdium.zip"))
            {
                if (s == null) throw new Exception("This file is incomplete. Download it again.");
                using (var z = new ZipArchive(s, ZipArchiveMode.Read))
                {
                    // nerdium.exe goes last: a folder that has it is a whole one
                    ZipArchiveEntry exe = null; foreach (var e in z.Entries) { if (e.FullName == "nerdium.exe") exe = e; else Unpack(e, fresh); }
                    if (exe == null) throw new Exception("This file is incomplete. Download it again."); Unpack(exe, fresh);
                }
            }
            if (Directory.Exists(dir)) Move(dir, old);
            try { Move(fresh, dir); } catch { if (Directory.Exists(old) && !Directory.Exists(dir)) Directory.Move(old, dir); throw; }
            try { if (Directory.Exists(old)) Directory.Delete(old, true); } catch { /* next time */ }
            if (Environment.GetEnvironmentVariable("NERDIUM_PLAIN") == "1") return;
            // it used to be called wren: take that one off. What it kept is brought along the first time Nerdium opens
            var was = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "wren", "uninstall.ps1");
            if (File.Exists(was)) try { using (var p = Process.Start(new ProcessStartInfo("powershell.exe", "-NoProfile -ExecutionPolicy Bypass -File \"" + was + "\"") { UseShellExecute = false, CreateNoWindow = true })) p.WaitForExit(30000); } catch { }
            using (var p = Process.Start(new ProcessStartInfo(Exe(dir), "--setup " + (desktop ? "start,desktop" : "start")) { UseShellExecute = false }))
                if (!p.WaitForExit(30000) || p.ExitCode != 0) throw new Exception("Nerdium is in " + dir + ", but its shortcuts couldn’t be made. Open nerdium.exe there.");
        }
        static void Unpack(ZipArchiveEntry e, string root)
        {
            var to = Path.GetFullPath(Path.Combine(root, e.FullName.Replace('/', Path.DirectorySeparatorChar)));
            if (!to.StartsWith(root + Path.DirectorySeparatorChar, StringComparison.Ordinal)) throw new Exception("This file is damaged. Download it again.");
            if (e.Name == "") { Directory.CreateDirectory(to); return; }
            Directory.CreateDirectory(Path.GetDirectoryName(to)); using (var a = e.Open()) using (var b = File.Create(to)) a.CopyTo(b);
        }
        /// <summary>Windows can hold on to a program's files for a moment after it closes.</summary>
        static void Move(string a, string b)
        {
            for (int i = 0; ; i++) try { Directory.Move(a, b); return; } catch (Exception) { if (i == 12) throw new Exception("Windows is still using Nerdium’s files. Restart the PC, then try again."); Thread.Sleep(250); }
        }
        public static void Open() { Process.Start(new ProcessStartInfo(Exe(Dir)) { UseShellExecute = true }); }
    }

    class Setup : Form
    {
        static readonly Color Blue = Color.FromArgb(0x23, 0x4f, 0x8f), Ink = Color.FromArgb(0x14, 0x20, 0x2b), Soft = Color.FromArgb(0x4b, 0x5c, 0x6b), Sky = Color.FromArgb(0x9f, 0xcb, 0xe6);
        // Nert, standing (ui/nert.js)
        static readonly string[] Nert = { ".............####...", "............#ooo##..", "............ooowo#..", "............##ooo#>.", "...........=####....", ".........===####-...", ".......=====###--...", ".....======###--....", "...======.----......", ".###==...---........", "##..#.....|.|.......", "#....#....|.|......." };
        readonly Label title, text; readonly CheckBox desk; readonly Button go; bool done;

        Setup()
        {
            SuspendLayout(); AutoScaleDimensions = new SizeF(96, 96); AutoScaleMode = AutoScaleMode.Dpi;
            Text = "Nerdium"; ClientSize = new Size(460, 330); FormBorderStyle = FormBorderStyle.FixedSingle; MaximizeBox = false; StartPosition = FormStartPosition.CenterScreen; BackColor = Color.White; ForeColor = Ink; Font = new Font("Segoe UI", 9.5f); DoubleBuffered = true;
            try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }
            title = new Label { Text = File.Exists(Path.Combine(Put.Dir, "nerdium.exe")) ? "Update Nerdium" : "Put Nerdium on this PC", Font = new Font("Segoe UI Semibold", 15f), Bounds = new Rectangle(28, 130, 404, 34) };
            text = new Label { Text = "It only goes in your own user folder, so there’s no administrator password. You can take it off again in Settings, Apps.", ForeColor = Soft, Bounds = new Rectangle(30, 168, 400, 48) };
            desk = new CheckBox { Text = "Put a shortcut on my &desktop", Checked = true, Bounds = new Rectangle(32, 222, 390, 26) };
            go = new Button { Text = "&Install", Bounds = new Rectangle(302, 274, 130, 36), BackColor = Blue, ForeColor = Color.White, FlatStyle = FlatStyle.Flat }; go.FlatAppearance.BorderSize = 0; go.Click += Go;
            Controls.AddRange(new Control[] { title, text, desk, go }); AcceptButton = go; ResumeLayout(false);
        }

        void Go(object o, EventArgs e)
        {
            if (done) { try { Put.Open(); } catch (Exception x) { MessageBox.Show(this, x.Message, "Nerdium"); } Close(); return; }
            bool d = desk.Checked; go.Enabled = desk.Enabled = ControlBox = false; go.Text = "A moment…"; Exception bad = null;
            var t = new Thread(() =>
            {
                try { Put.In(d); } catch (Exception x) { bad = x; }
                BeginInvoke((Action)(() =>
                {
                    go.Enabled = ControlBox = true;
                    if (bad != null) { desk.Enabled = true; title.Text = "That didn’t work"; text.Text = bad.Message; go.Text = "&Try again"; return; }
                    done = true; desk.Visible = false; title.Text = "It’s in"; text.Text = "Nerdium is in your Start menu" + (d ? " and on your desktop" : "") + ". Nert will show you round."; go.Text = "&Open Nerdium";
                }));
            }); t.SetApartmentState(ApartmentState.STA); t.IsBackground = true; t.Start();
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            base.OnPaint(e); var g = e.Graphics; float k = ClientSize.Width / 460f; int dot = Math.Max(1, (int)Math.Round(4 * k)), x0 = (int)(150 * k), y0 = (int)(112 * k) - 12 * dot;
            using (var b = new SolidBrush(Sky)) g.FillRectangle(b, 0, 0, ClientSize.Width, 112 * k);
            using (var b = new SolidBrush(Blue)) g.FillRectangle(b, 30 * k, 18 * k, 78 * k, 78 * k);
            using (var big = new Font("Segoe UI Semibold", 27f)) using (var small = new Font("Consolas", 8.5f)) { g.DrawString("Nr", big, Brushes.White, 35 * k, 36 * k); g.DrawString("119", small, Brushes.White, 35 * k, 22 * k); }
            for (int y = 0; y < Nert.Length; y++) for (int x = 0; x < Nert[y].Length; x++)
                {
                    char c = Nert[y][x]; if (c == '.') continue;
                    using (var b = new SolidBrush(c == '#' ? Blue : c == '=' ? Color.FromArgb(0x1b, 0x3e, 0x6f) : c == '-' ? Color.FromArgb(0xb4, 0xc3, 0xd9) : c == 'w' ? Color.White : Color.FromArgb(0x0b, 0x15, 0x23))) g.FillRectangle(b, x0 + x * dot, y0 + y * dot, dot, dot);
                }
        }

        [STAThread]
        static int Main(string[] args)
        {
            if (args.Length > 0 && args[0] == "--quiet") try { Put.In(true); return 0; } catch (Exception x) { Console.Error.WriteLine(x.Message); return 1; }
            Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false); Application.Run(new Setup()); return 0;
        }
    }
}
