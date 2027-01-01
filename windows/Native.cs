// The few things only Windows itself can do.

using System;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Text;

namespace nerdium
{
    static class Native
    {
        [DllImport("user32.dll")] public static extern bool ReleaseCapture();
        [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr h, int m, IntPtr w, IntPtr l);
        [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, int m, IntPtr w, IntPtr l);
        [DllImport("user32.dll")] public static extern short GetKeyState(int vk);
        [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int vk);
        [DllImport("user32.dll")] public static extern bool AllowSetForegroundWindow(int pid);
        [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
        [DllImport("user32.dll")] static extern int GetSystemMetricsForDpi(int i, uint dpi);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string cls, string title);
        [DllImport("user32.dll")] public static extern int GetWindowThreadProcessId(IntPtr h, out int pid);
        [DllImport("gdi32.dll")] static extern IntPtr CreateRoundRectRgn(int l, int t, int r, int b, int w, int h);
        [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr o);
        [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h, int attr, ref int v, int size);
        [DllImport("shell32.dll", CharSet = CharSet.Unicode)] public static extern int SetCurrentProcessExplicitAppUserModelID(string id);
        [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(int access, bool inherit, int pid);
        [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
        [DllImport("kernel32.dll", EntryPoint = "K32GetProcessMemoryInfo")] static extern bool GetProcessMemoryInfo(IntPtr h, ref Counters c, int size);

        [DllImport("user32.dll")] static extern uint GetClipboardSequenceNumber();
        /// <summary>Goes up each time anything is copied, so we know whether what's there is still ours.</summary>
        public static uint ClipboardTurn() { return GetClipboardSequenceNumber(); }
        /// <summary>Copy something that shouldn't stay: Windows is asked to leave it out of its clipboard history, and not to send it to your other devices.</summary>
        public static void Secret(string text)
        {
            var d = new System.Windows.Forms.DataObject(); d.SetText(text); foreach (var no in new[] { "CanIncludeInClipboardHistory", "CanUploadToCloudClipboard", "ExcludeClipboardContentFromMonitorProcessing" }) d.SetData(no, new System.IO.MemoryStream(new byte[4]));
            System.Windows.Forms.Clipboard.SetDataObject(d, true, 5, 60);
        }

        [StructLayout(LayoutKind.Sequential)]
        struct Counters // PROCESS_MEMORY_COUNTERS_EX2
        {
            public int cb, PageFaultCount; public UIntPtr PeakWorkingSet, WorkingSet, a, b, c, d, Pagefile, PeakPagefile, PrivateUsage, PrivateWorkingSet; public ulong SharedCommit;
        }
        /// <summary>What Task Manager calls a program's memory: what only it is using, right now.</summary>
        public static long Memory(int pid)
        {
            var h = OpenProcess(0x1000, false, pid); if (h == IntPtr.Zero) return 0;
            try
            {
                var c = new Counters(); c.cb = Marshal.SizeOf(typeof(Counters));
                if (GetProcessMemoryInfo(h, ref c, c.cb)) return (long)c.PrivateWorkingSet.ToUInt64();
                c.cb = c.cb - 16; return GetProcessMemoryInfo(h, ref c, c.cb) ? (long)c.PrivateUsage.ToUInt64() : 0; // older Windows 10
            }
            finally { CloseHandle(h); }
        }

        /// <summary>How far a maximised window hangs over the edge of the screen, at the top.</summary>
        public static int Overhang(int dpi) { return GetSystemMetricsForDpi(33, (uint)dpi) + GetSystemMetricsForDpi(92, (uint)dpi); }

        public static Region Round(Rectangle r, int radius)
        {
            if (radius <= 0) return new Region(r);
            var h = CreateRoundRectRgn(r.Left, r.Top, r.Right + 1, r.Bottom + 1, radius * 2, radius * 2);
            try { return Region.FromHrgn(h); } finally { DeleteObject(h); }
        }
        public static void Dark(IntPtr h, bool dark, Color edge)
        {
            int d = dark ? 1 : 0, e = edge.R | edge.G << 8 | edge.B << 16;
            DwmSetWindowAttribute(h, 20, ref d, 4); DwmSetWindowAttribute(h, 34, ref e, 4);
        }

        [StructLayout(LayoutKind.Sequential)] public struct MinMax { public Point Reserved, MaxSize, MaxPosition, MinTrack, MaxTrack; }
        [StructLayout(LayoutKind.Sequential)] struct AppBar { public int cb; public IntPtr h; public int msg, edge; public Rect r; public IntPtr l; }
        [DllImport("shell32.dll")] static extern IntPtr SHAppBarMessage(int what, ref AppBar a);
        public static bool TaskbarHides() { var a = new AppBar(); a.cb = Marshal.SizeOf(typeof(AppBar)); return ((long)SHAppBarMessage(4, ref a) & 1) != 0; }
        [StructLayout(LayoutKind.Sequential)] public struct Rect { public int L, T, R, B; }
        [StructLayout(LayoutKind.Sequential)] public struct CopyData { public IntPtr Kind; public int Size; public IntPtr Data; }
    }
}
