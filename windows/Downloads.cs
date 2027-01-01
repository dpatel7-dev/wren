// Things Nerdium is fetching.

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

namespace nerdium
{
    class Downloads
    {
        class One { public CoreWebView2DownloadOperation Op; public long Told; }
        readonly Dictionary<string, One> all = new Dictionary<string, One>(); readonly Window win; int next;
        readonly string run = DateTime.UtcNow.Ticks.ToString("x");
        public bool Ask; public string Folder;
        public Downloads(Window w) { win = w; if (Window.Testing) { Test = Path.Combine(Files.Home, "downloads"); Directory.CreateDirectory(Test); } }
        readonly string Test; string Place { get { return Test ?? Folder; } }

        public void Start(Page from, CoreWebView2DownloadStartingEventArgs e)
        {
            e.Handled = true; // Nerdium shows them, not the engine's own bubble
            if (!string.IsNullOrEmpty(Place) && Directory.Exists(Place)) e.ResultFilePath = Free(Path.Combine(Place, Path.GetFileName(e.ResultFilePath)));
            var op = e.DownloadOperation; var id = run + "-" + ++next;
            if (Ask)
            {
                var wait = e.GetDeferral(); var path = e.ResultFilePath;
                win.Later(1, () =>
                {
                    using (var d = new SaveFileDialog { FileName = Path.GetFileName(path), InitialDirectory = Path.GetDirectoryName(path), Filter = "All files|*.*" })
                        if (d.ShowDialog(win) == DialogResult.OK) { e.ResultFilePath = d.FileName; Follow(id, from, op, d.FileName); } else e.Cancel = true;
                    wait.Complete();
                });
            }
            else Follow(id, from, op, e.ResultFilePath);
        }
        static string Free(string p)
        {
            if (!File.Exists(p)) return p; string d = Path.GetDirectoryName(p), n = Path.GetFileNameWithoutExtension(p), x = Path.GetExtension(p);
            for (int i = 1; ; i++) { var q = Path.Combine(d, n + " (" + i + ")" + x); if (!File.Exists(q)) return q; }
        }
        void Follow(string id, Page from, CoreWebView2DownloadOperation op, string path)
        {
            var one = new One { Op = op }; all[id] = one;
            Action tell = () => win.Post(new Map { { "on", "dl" }, { "dl", id }, { "tab", from.Id }, { "name", Path.GetFileName(path) }, { "path", path }, { "url", from.Private ? null : op.Uri }, { "private", from.Private },
                { "got", op.BytesReceived }, { "size", op.TotalBytesToReceive.HasValue ? (double)op.TotalBytesToReceive.Value : 0 }, { "state", op.State.ToString() }, { "why", op.State == CoreWebView2DownloadState.Interrupted ? op.InterruptReason.ToString() : null } });
            op.BytesReceivedChanged += (o, e) => { var now = Environment.TickCount; if (now - one.Told < 400 && now >= one.Told) return; one.Told = now; tell(); };
            op.StateChanged += (o, e) => tell();
            tell();
        }
        public void Do(string what, string id, string path)
        {
            One o; all.TryGetValue(id ?? "", out o);
            if (what == "stop" && o != null) o.Op.Cancel();
            else if (what == "pause" && o != null) o.Op.Pause();
            else if (what == "go" && o != null) o.Op.Resume();
            else if (what == "open" && path != null && File.Exists(path)) Process.Start(new ProcessStartInfo(path) { UseShellExecute = true });
            else if (what == "folder" && path != null) { if (File.Exists(path)) Process.Start("explorer.exe", "/select,\"" + path + "\""); else if (Directory.Exists(Path.GetDirectoryName(path))) Process.Start("explorer.exe", "\"" + Path.GetDirectoryName(path) + "\""); }
        }
        public bool Busy { get { foreach (var o in all.Values) if (o.Op.State == CoreWebView2DownloadState.InProgress) return true; return false; } }
    }
}
