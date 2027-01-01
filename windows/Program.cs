// Nerdium: a small web browser where tabs hang from a wire. This is the Windows side.
//
// The interface and everything Nerdium knows is in ui/, shared with Linux. This side only does what a page can't:
// hold the window, hold the tabs, and read and write Nerdium's own few files.

using System;
using System.Collections.Generic;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("Nerdium")]
[assembly: AssemblyProduct("Nerdium")]
[assembly: AssemblyDescription("Nerdium")]
[assembly: AssemblyCopyright("MIT licence")]

namespace nerdium
{
    static class Program
    {
        [STAThread]
        static int Main(string[] args)
        {
            if (args.Length > 0 && (args[0] == "--setup" || args[0] == "--unsetup")) return Reach.Setup(args); // the installer asks, no window
            var urls = Addresses(args);
            bool first;
            using (var one = new Mutex(true, @"Local\nerdium." + Files.Mark, out first))
            {
                if (!first) { Ear.Tell(urls); return 0; }
                Native.SetCurrentProcessExplicitAppUserModelID("nerdium.Browser");
                Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false);
                Application.Run(new Window(urls));
                GC.KeepAlive(one);
            }
            return 0;
        }

        /// <summary>Only web addresses, and pages or PDFs that are really on this PC.</summary>
        public static List<string> Addresses(IEnumerable<string> args)
        {
            var l = new List<string>();
            foreach (var a in args)
            {
                Uri u;
                try { if (File.Exists(a) && Files.IsPage(a)) { l.Add(new Uri(Path.GetFullPath(a)).AbsoluteUri); continue; } } catch { }
                if (!Uri.TryCreate(a, UriKind.Absolute, out u)) continue;
                if (u.Scheme == "http" || u.Scheme == "https" || (u.IsFile && Files.IsPage(u.LocalPath))) l.Add(u.AbsoluteUri);
            }
            return l;
        }
    }

    /// <summary>Opening a link while Nerdium is already running: the second Nerdium tells the first one, and leaves.</summary>
    class Ear : NativeWindow
    {
        readonly Action<List<string>> heard;
        static string Name { get { return "nerdium.ear." + Files.Mark; } }
        public Ear(Action<List<string>> heard) { this.heard = heard; CreateHandle(new CreateParams { Caption = Name, Parent = (IntPtr)(-3) }); }

        public static void Tell(List<string> urls)
        {
            IntPtr h = IntPtr.Zero;
            for (int i = 0; i < 40 && h == IntPtr.Zero; i++) { h = Native.FindWindowEx((IntPtr)(-3), IntPtr.Zero, null, Name); if (h == IntPtr.Zero) Thread.Sleep(100); }
            if (h == IntPtr.Zero) return;
            int pid; Native.GetWindowThreadProcessId(h, out pid); Native.AllowSetForegroundWindow(pid);
            var text = string.Join("\n", urls.ToArray()); var p = Marshal.StringToHGlobalUni(text);
            var c = new Native.CopyData { Kind = (IntPtr)1, Size = text.Length * 2, Data = p }; var cp = Marshal.AllocHGlobal(Marshal.SizeOf(c));
            try { Marshal.StructureToPtr(c, cp, false); Native.SendMessage(h, 0x4A, IntPtr.Zero, cp); }
            finally { Marshal.FreeHGlobal(cp); Marshal.FreeHGlobal(p); }
        }
        protected override void WndProc(ref Message m)
        {
            if (m.Msg == 0x4A)
            {
                var c = (Native.CopyData)Marshal.PtrToStructure(m.LParam, typeof(Native.CopyData));
                var text = c.Size > 0 && c.Size < 1 << 20 ? Marshal.PtrToStringUni(c.Data, c.Size / 2) : "";
                heard(Program.Addresses(text.Split('\n'))); m.Result = (IntPtr)1; return;
            }
            base.WndProc(ref m);
        }
    }
}
