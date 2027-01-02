// Keeping Nerdium within reach: its shortcuts, and what Windows has to know to list it as a browser and as an installed app.
//
// The installers (setup/Setup.cs, install.ps1, uninstall.ps1) all run "nerdium.exe --setup" and "nerdium.exe --unsetup", so
// this is the only place that writes any of it. Everything here belongs to your own user account: no administrator, ever.
// Pinning to the taskbar and choosing the usual browser are missing on purpose. Windows leaves those two to you.

using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Text;
using Microsoft.Win32;

namespace nerdium
{
    internal static class Reach
    {
        /// <summary>What the running window calls itself (Program.cs). The shortcuts carry the same name, so Windows knows they're one thing.</summary>
        public const string Id = "nerdium.Browser";
        const string About = "A web browser with its tabs in order", Page = @"Classes\nerdiumPage", Client = @"Clients\StartMenuInternet\nerdium", Entry = @"Microsoft\Windows\CurrentVersion\Uninstall\nerdium";

        // where shortcuts live. Not readonly: the tests point them at a folder of their own
        static string desk = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), start = Environment.GetFolderPath(Environment.SpecialFolder.Programs),
            pins = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), @"Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar");
        static string Exe { get { return Path.Combine(Files.App, "nerdium.exe"); } }
        static bool Plain { get { return Environment.GetEnvironmentVariable("NERDIUM_PLAIN") == "1"; } }

        /// <summary>Is there a desktop shortcut, a taskbar pin, and are we the usual browser? A "don't know" counts as no.</summary>
        public static Map Look() { return new Map { { "os", "windows" }, { "desktop", Ours(Path.Combine(desk, "Nerdium Lite.lnk")) }, { "taskbar", Pinned() }, { "usual", Usual() } }; }
        static bool Pinned() { try { foreach (var f in Directory.GetFiles(pins, "*.lnk")) if (Ours(f)) return true; } catch { } return false; }
        static bool Usual()
        {
            try { using (var k = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\Shell\Associations\UrlAssociations\https\UserChoice")) return k != null && (k.GetValue("ProgId") as string) == "nerdiumPage"; }
            catch { return false; }
        }

        public static void Desktop() { if (!Plain) Link(Path.Combine(desk, "Nerdium Lite.lnk"), Exe); }

        /// <summary>For the installers: "--setup start,desktop" (either, both or neither), and "--unsetup". 0 is good, 1 is not.</summary>
        public static int Setup(string[] args)
        {
            if (Plain) return 0;
            try
            {
                if (args.Length > 0 && args[0] == "--unsetup") Remove();
                else
                {
                    var want = args.Length > 1 ? args[1].Split(',') : new string[0];
                    foreach (var d in new[] { start, desk }) { var was = Path.Combine(d, "Nerdium.lnk"); if (Ours(was)) File.Delete(was); } // it was plain "Nerdium" before the bigger one took that name
                    Register(); // first, so a shortcut that can't be made doesn't leave Windows without a way to uninstall
                    if (Array.IndexOf(want, "start") >= 0) Link(Path.Combine(start, "Nerdium Lite.lnk"), Exe);
                    if (Array.IndexOf(want, "desktop") >= 0) Desktop();
                }
                SHChangeNotify(0x08000000, 0, IntPtr.Zero, IntPtr.Zero); return 0; // so new icons show up straight away
            }
            catch (Exception e) { Console.Error.WriteLine(e.Message); return 1; }
        }

        // ── what Windows needs to know ──
        static void Put(string key, params object[] pairs) { using (var k = Registry.CurrentUser.CreateSubKey(@"Software\" + key)) for (int i = 0; i < pairs.Length; i += 2) k.SetValue((string)pairs[i], pairs[i + 1]); }
        static void Register()
        {
            string exe = Exe, dir = Files.App.TrimEnd('\\'), icon = exe + ",0", ver = Path.Combine(dir, "VERSION");
            // so Settings, Default apps can offer it
            Put(Page, "", "Web page", "FriendlyTypeName", "Web page"); Put(Page + @"\DefaultIcon", "", icon); Put(Page + @"\shell\open\command", "", "\"" + exe + "\" \"%1\"");
            Put(Client, "", "Nerdium Lite"); Put(Client + @"\DefaultIcon", "", icon); Put(Client + @"\shell\open\command", "", "\"" + exe + "\"");
            Put(Client + @"\Capabilities", "ApplicationName", "Nerdium Lite", "ApplicationDescription", About, "ApplicationIcon", icon);
            Put(Client + @"\Capabilities\URLAssociations", "http", "nerdiumPage", "https", "nerdiumPage"); Put(Client + @"\Capabilities\FileAssociations", ".htm", "nerdiumPage", ".html", "nerdiumPage", ".pdf", "nerdiumPage");
            Put("RegisteredApplications", "nerdium", @"Software\" + Client + @"\Capabilities");
            // so Settings, Installed apps can remove it
            long size = 0; foreach (var f in new DirectoryInfo(dir).GetFiles("*", SearchOption.AllDirectories)) size += f.Length;
            Put(Entry, "DisplayName", "Nerdium Lite", "DisplayVersion", File.Exists(ver) ? File.ReadAllText(ver).Trim() : "", "Publisher", "dpatel7-dev", "DisplayIcon", icon, "InstallLocation", dir,
                "UninstallString", "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \"" + dir + "\\uninstall.ps1\" -Window", "NoModify", 1, "NoRepair", 1, "EstimatedSize", (int)(size / 1024));
        }
        /// <summary>Takes back what Setup did. If another copy of Nerdium has put itself there since, that one is left alone.</summary>
        static void Remove()
        {
            foreach (var d in new[] { start, desk }) { var f = Path.Combine(d, "Nerdium Lite.lnk"); if (Ours(f)) File.Delete(f); }
            using (var k = Registry.CurrentUser.OpenSubKey(@"Software\" + Page + @"\shell\open\command")) if (k != null && ("" + k.GetValue("")).IndexOf("\"" + Exe + "\"", StringComparison.OrdinalIgnoreCase) < 0) return;
            foreach (var key in new[] { Page, Client, Entry }) Registry.CurrentUser.DeleteSubKeyTree(@"Software\" + key, false);
            using (var k = Registry.CurrentUser.OpenSubKey(@"Software\RegisteredApplications", true)) if (k != null) k.DeleteValue("nerdium", false);
        }

        // ── shortcuts ──
        /// <summary>Makes a shortcut that carries Nerdium's own name, so a pin made from the open window and this shortcut are the same thing.</summary>
        public static void Link(string lnk, string exe)
        {
            var o = new ShellLink();
            try
            {
                var s = (IShellLinkW)o; s.SetPath(exe); s.SetWorkingDirectory(Path.GetDirectoryName(exe)); s.SetIconLocation(exe, 0); s.SetDescription(About);
                var name = new Variant { Kind = 31, Text = Marshal.StringToCoTaskMemUni(Id) }; var id = new Key { Set = new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3"), Item = 5 }; // System.AppUserModel.ID, as text
                try { var p = (IPropertyStore)o; p.SetValue(ref id, ref name); p.Commit(); } finally { Marshal.FreeCoTaskMem(name.Text); }
                Directory.CreateDirectory(Path.GetDirectoryName(lnk)); ((IPersistFile)o).Save(lnk, true);
            }
            finally { Marshal.FinalReleaseComObject(o); }
        }
        /// <summary>Is this a shortcut to the Nerdium that's running now?</summary>
        static bool Ours(string lnk)
        {
            object o = null;
            try
            {
                if (!File.Exists(lnk)) return false;
                o = new ShellLink(); ((IPersistFile)o).Load(lnk, 0); var b = new StringBuilder(1024); ((IShellLinkW)o).GetPath(b, b.Capacity, IntPtr.Zero, 0);
                return b.Length > 0 && string.Equals(Path.GetFullPath(b.ToString()), Path.GetFullPath(Exe), StringComparison.OrdinalIgnoreCase);
            }
            catch { return false; }
            finally { if (o != null) Marshal.FinalReleaseComObject(o); }
        }

        [DllImport("shell32.dll")] static extern void SHChangeNotify(int what, int how, IntPtr a, IntPtr b);
        [StructLayout(LayoutKind.Sequential, Pack = 4)] struct Key { public Guid Set; public int Item; }
        [StructLayout(LayoutKind.Sequential)] struct Variant { public ushort Kind, a, b, c; public IntPtr Text, d; }
        [ComImport, Guid("00021401-0000-0000-C000-000000000046")] class ShellLink { }
        [ComImport, Guid("000214F9-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        interface IShellLinkW // in Windows' own order, which matters: the ones we don't use hold the place of the ones we do
        {
            void GetPath([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder path, int room, IntPtr find, int how); void GetIDList(out IntPtr p); void SetIDList(IntPtr p);
            void GetDescription([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder s, int room); void SetDescription([MarshalAs(UnmanagedType.LPWStr)] string s);
            void GetWorkingDirectory([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder s, int room); void SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)] string s);
            void GetArguments([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder s, int room); void SetArguments([MarshalAs(UnmanagedType.LPWStr)] string s);
            void GetHotkey(out short k); void SetHotkey(short k); void GetShowCmd(out int c); void SetShowCmd(int c);
            void GetIconLocation([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder s, int room, out int which); void SetIconLocation([MarshalAs(UnmanagedType.LPWStr)] string s, int which);
            void SetRelativePath([MarshalAs(UnmanagedType.LPWStr)] string s, int none); void Resolve(IntPtr window, int how); void SetPath([MarshalAs(UnmanagedType.LPWStr)] string s);
        }
        [ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        interface IPropertyStore { void GetCount(out int n); void GetAt(int i, out Key k); void GetValue(ref Key k, out Variant v); void SetValue(ref Key k, ref Variant v); void Commit(); }
    }
}
