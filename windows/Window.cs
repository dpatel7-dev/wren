// The window. Two layers: the interface on top, the web page under it. The interface's layer is cut to shape, so it's
// only really there where there's something to see (the sidebar, the bar, an open menu), and the page gets the rest.

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

namespace nerdium
{
    class Window : Form
    {
        public const string Here = "https://nerdium.example/";
        class Pane : Control { public Pane() { SetStyle(ControlStyles.Selectable, false); SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint, true); } }

        readonly Pane top = new Pane(), under = new Pane();
        readonly Dictionary<string, Task<Page>> pages = new Dictionary<string, Task<Page>>();
        readonly List<string> first; readonly Ear ear; readonly Timer clock = new Timer { Interval = 50 };
        readonly List<KeyValuePair<DateTime, Action>> later = new List<KeyValuePair<DateTime, Action>>();
        CoreWebView2Controller ui; Page active; string wanted; int popups; bool ready, leaving, full; FormWindowState was; Rectangle before; HashSet<string> keys = new HashSet<string>();
        public CoreWebView2Environment Env; public readonly Downloads Downloads; public readonly Vault Vault = new Vault(); public bool InPage;
        // how careful to be: the interface says (Settings, Safety)
        public bool Https = true, Smart = true, Keep = true; public CoreWebView2TrackingPreventionLevel Track = CoreWebView2TrackingPreventionLevel.Balanced; public readonly HashSet<string> Plain = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        public readonly Dictionary<string, Action<bool>> Perms = new Dictionary<string, Action<bool>>(); public readonly Dictionary<string, KeyValuePair<DateTime, string>> Names = new Dictionary<string, KeyValuePair<DateTime, string>>();
        public HashSet<string> Blocked = new HashSet<string>(), Allowed = new HashSet<string>(); public CoreWebView2WebResourceResponse No;
        public Color Paper = Color.White; Map shape = new Map { { "cover", true } };
        double K { get { return Pretend > 0 ? Pretend : DeviceDpi / 96.0; } }
        public static void Scaled(CoreWebView2Controller c) { if (Pretend > 0) { c.ShouldDetectMonitorScaleChanges = false; c.RasterizationScale = Pretend; } }

        public Window(List<string> urls)
        {
            first = urls; Text = "Nerdium"; AutoScaleMode = AutoScaleMode.None; StartPosition = FormStartPosition.Manual; KeyPreview = false;
            try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }
            Downloads = new Downloads(this);
            Controls.Add(top); Controls.Add(under); top.BringToFront();
            bool dark = SystemDark(); Paper = dark ? Color.FromArgb(0x1b, 0x1c, 0x1e) : Color.White; BackColor = top.BackColor = under.BackColor = Paper;
            MinimumSize = new Size((int)(520 * K), (int)(400 * K)); Place();
            Native.Dark(Handle, dark, dark ? Color.FromArgb(0x3a, 0x3b, 0x3e) : Color.FromArgb(0xc9, 0xca, 0xcd));
            ear = new Ear(l => { Front(); if (l.Count > 0) Post(new Map { { "on", "open" }, { "urls", l } }); });
            clock.Tick += (s, e) => Tick(); Load += async (s, e) => await Begin();
            Microsoft.Win32.SystemEvents.UserPreferenceChanged += Look;
        }
        /// <summary>A test run stays off the screen and the taskbar, and never takes the keyboard.</summary>
        public static readonly bool Testing = !string.IsNullOrEmpty(Environment.GetEnvironmentVariable("NERDIUM_TEST_PORT"));
        /// <summary>For tests: act as if the screen is scaled this much.</summary>
        static readonly double Pretend = Testing ? Convert.ToDouble(Environment.GetEnvironmentVariable("NERDIUM_TEST_SCALE") ?? "0", System.Globalization.CultureInfo.InvariantCulture) : 0;
        protected override bool ShowWithoutActivation { get { return Testing; } }
        protected override CreateParams CreateParams { get { var p = base.CreateParams; if (Testing) p.ExStyle |= 0x08000080; return p; } }
        static bool SystemDark() { try { return 0.Equals(Microsoft.Win32.Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", "AppsUseLightTheme", 1)); } catch { return false; } }
        void Look(object s, Microsoft.Win32.UserPreferenceChangedEventArgs e) { if (e.Category == Microsoft.Win32.UserPreferenceCategory.General) BeginInvoke((Action)(() => Post(new Map { { "on", "look" }, { "dark", SystemDark() } }))); }

        async Task Begin()
        {
            try
            {
                var args = "--process-per-site --disable-features=SpareRendererForSitePerProcess";
                args += Lookups();
                var port = Environment.GetEnvironmentVariable("NERDIUM_TEST_PORT"); if (Testing) args = args.Replace("SpareRenderer", "CalculateNativeWinOcclusion,SpareRenderer") + " --remote-debugging-port=" + int.Parse(port);
                var o = new CoreWebView2EnvironmentOptions { AdditionalBrowserArguments = args, ScrollBarStyle = CoreWebView2ScrollbarStyle.FluentOverlay };
                Env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Files.Home, "engine"), o);
                ui = await Env.CreateCoreWebView2ControllerAsync(top.Handle); Scaled(ui);
            }
            catch (WebView2RuntimeNotFoundException)
            {
                if (MessageBox.Show(this, "Nerdium shows pages with Microsoft Edge WebView2, and this PC doesn't have it yet. It's free, from Microsoft.\n\nOpen the download page?", "Nerdium", MessageBoxButtons.YesNo) == DialogResult.Yes) Process.Start("https://developer.microsoft.com/microsoft-edge/webview2/");
                leaving = true; Close(); return;
            }
            catch (Exception e) { MessageBox.Show(this, "Nerdium couldn't start.\n\n" + e.Message, "Nerdium"); leaving = true; Close(); return; }

            No = Env.CreateWebResourceResponse(null, 403, "Blocked", "Access-Control-Allow-Origin: *");
            ui.DefaultBackgroundColor = Paper; var v = ui.CoreWebView2; var s = v.Settings;
            s.AreBrowserAcceleratorKeysEnabled = s.AreDefaultContextMenusEnabled = s.IsStatusBarEnabled = s.IsZoomControlEnabled = s.IsPinchZoomEnabled = s.IsPasswordAutosaveEnabled = s.IsGeneralAutofillEnabled = s.IsSwipeNavigationEnabled = s.AreHostObjectsAllowed = false;
            s.AreDevToolsEnabled = Testing;
            v.SetVirtualHostNameToFolderMapping("nerdium.example", Path.Combine(Files.App, "ui"), CoreWebView2HostResourceAccessKind.Deny);
            v.NavigationStarting += (x, e) => { if (!e.Uri.StartsWith(Here, StringComparison.OrdinalIgnoreCase)) e.Cancel = true; };
            v.NewWindowRequested += (x, e) => e.Handled = true;
            v.PermissionRequested += (x, e) => e.State = CoreWebView2PermissionState.Deny;
            v.WebMessageReceived += (x, e) => { if (e.Source.StartsWith(Here, StringComparison.OrdinalIgnoreCase)) Hear(e.TryGetWebMessageAsString()); };
            v.ProcessFailed += (x, e) =>
            {
                if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) { DropAll(); v.Reload(); }
                else if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.BrowserProcessExited) { leaving = true; BeginInvoke((Action)(() => { Close(); })); }
            };
            ui.GotFocus += (x, e) => InPage = false;
            // always the interface that came with this version, never one the engine kept from the last
            await v.CallDevToolsProtocolMethodAsync("Network.enable", "{}"); await v.CallDevToolsProtocolMethodAsync("Network.setCacheDisabled", "{\"cacheDisabled\":true}");
            ready = true; Arrange(); v.Navigate(Here + "index.html");
        }
        /// <summary>Names of sites looked up over an encrypted line, if you chose that. The engine only takes this when it starts.</summary>
        static string Lookups()
        {
            string at = null; try { var d = Json.Read(Files.Read("settings.json") ?? "{}").Str("dns"); at = d == "cloudflare" ? "https://cloudflare-dns.com/dns-query" : d == "quad9" ? "https://dns.quad9.net/dns-query" : null; } catch { }
            return at == null ? "" : " --enable-features=\"DnsOverHttps<Nerdium\" --force-fieldtrials=Nerdium/On --force-fieldtrial-params=Nerdium.On:Fallback/false/Templates/" + Uri.EscapeDataString(at).Replace(".", "%2E");
        }
        void DropAll() { foreach (var p in pages.Values) if (p.IsCompleted && !p.IsFaulted) p.Result.Close(); pages.Clear(); active = null; wanted = null; }

        // ── talking with the interface ──
        public void Post(Map m) { if (ready && !IsDisposed) try { ui.CoreWebView2.PostWebMessageAsJson(Json.Write(m)); } catch { /* it's closing */ } }
        async void Hear(string text)
        {
            var m = Json.Read(text); object n; m.TryGetValue("n", out n);
            try { var r = await Do(m.Str("do"), m); if (n != null) Post(new Map { { "re", n }, { "ok", r } }); }
            catch (Exception e) { if (Testing) try { File.AppendAllText(Path.Combine(Files.Home, "errors.txt"), m.Str("do") + ": " + e + "\n\n"); } catch { } if (n != null) Post(new Map { { "re", n }, { "err", e.Message } }); }
        }
        /// <summary>Everything the interface can ask for. If it isn't in this list, it can't be done.</summary>
        async Task<object> Do(string what, Map m)
        {
            var id = m.Str("id");
            switch (what)
            {
                case "hello": return new Map { { "os", "windows" }, { "version", Version() }, { "dark", SystemDark() }, { "urls", first }, { "max", WindowState == FormWindowState.Maximized }, { "engine", Env.BrowserVersionString } };
                case "file.read": return Files.Read(m.Str("name"));
                case "file.write": Files.Write(m.Str("name"), m.Str("text")); return true;
                case "file.append": Files.Append(m.Str("name"), m.Str("text")); return true;
                case "file.drop": Files.Drop(m.Str("name")); return true;
                case "file.grep": { var nm = m.Str("name"); var w = m.List("words"); return await Task.Run(() => Files.Grep(nm, w, 40)); }
                case "keys": keys = Set(m.List("keys")); return true;
                case "guard": Blocked = Set(m.List("hosts")); Allowed = Set(m.List("allow")); if (m.Yes("again")) foreach (var p in Awake()) p.Guard(); return true;
                case "safety":
                    Https = m.Yes("https"); Smart = m.Yes("smart"); Keep = m.Yes("keep"); Track = m.Str("track") == "strict" ? CoreWebView2TrackingPreventionLevel.Strict : m.Str("track") == "basic" ? CoreWebView2TrackingPreventionLevel.Basic : CoreWebView2TrackingPreventionLevel.Balanced;
                    foreach (var p in Awake()) p.Careful(); return true;
                case "perm.answer": { Action<bool> f; var k = m.Str("perm", ""); if (Perms.TryGetValue(k, out f)) { Perms.Remove(k); f(m.Yes("yes")); } return true; }
                case "site.forget": await (await Get(id)).ForgetSite(m.Str("host", "")); return true;

                case "vault.state": return Vault.State(await Hello.Can());
                case "vault.list": return Vault.List();
                case "vault.see": { var l = Vault.Get(m.Str("login")); await Hello.Check(Handle, "To show your password for " + l.Site); return Vault.Get(l.Id).Pass; }
                case "vault.copy": { var l = Vault.Get(m.Str("login")); await Hello.Check(Handle, "To copy your password for " + l.Site); Native.Secret(Vault.Get(l.Id).Pass); var was = Native.ClipboardTurn(); Later(40000, () => { if (Native.ClipboardTurn() == was) try { Clipboard.Clear(); } catch { } }); return true; }
                case "vault.fill": { var l = Vault.Get(m.Str("login")); var ok = await (await Get(id)).FillIn(l); if (ok) Vault.Used(l); return ok; }
                case "vault.use": return await (await Get(id)).MadeUp(m.Str("pass", ""));
                case "vault.keep": Vault.Keep(m.Str("ask")); return true;
                case "vault.forget": Vault.Forget(m.Str("ask")); return true;
                case "vault.never": Vault.Never(m.Str("ask")); return true;
                case "vault.put": Vault.Put(m.Str("login"), m.Str("site"), m.Str("user"), m.Str("pass")); return true;
                case "vault.drop": Vault.Drop(m.Str("login")); return true;
                case "vault.undrop": Vault.Undrop(); return true;
                case "vault.lock": Vault.Lock(); return true;
                case "vault.unlock": await Vault.Unlock(m.Str("pass")); return true;
                case "vault.password": await Hello.Check(Handle, "To change how your passwords are locked"); await Vault.Password(m.Str("pass")); return true;
                case "vault.fresh": Vault.Fresh(); return true;
                case "vault.import": using (var d = new OpenFileDialog { Title = "Choose the file of passwords", Filter = "Passwords from a browser (*.csv)|*.csv" }) return d.ShowDialog(this) == DialogResult.OK ? Vault.Import(d.FileName) : null;
                case "vault.shred": Vault.Shred(); return true;
                case "vault.leaks": return await Vault.Leaks();

                case "reach": return Reach.Look();
                case "reach.desktop": Reach.Desktop(); return true;
                case "paint": Paint_(m); return true;
                case "layout": shape = m; Arrange(); return true;

                case "tab.new": { var p = await New(id, m.Yes("private")); var u = m.Str("url"); if (u != null) p.V.Navigate(u); return true; }
                case "tab.show": await Show(id); return true;
                case "tab.close": { Task<Page> t; if (!pages.TryGetValue(id ?? "", out t)) return false; pages.Remove(id); var p = await t; if (active == p) active = null; p.Close(); return true; }
                case "tab.go": (await Get(id)).V.Navigate(m.Str("url")); return true;
                case "tab.plain": (await Get(id)).GoPlain(m.Str("url")); return true;
                case "tab.back": (await Get(id)).V.GoBack(); return true;
                case "tab.fwd": (await Get(id)).V.GoForward(); return true;
                case "tab.reload": { var p = await Get(id); if (m.Yes("hard")) await p.V.CallDevToolsProtocolMethodAsync("Page.reload", "{\"ignoreCache\":true}"); else p.V.Reload(); return true; }
                case "tab.stop": (await Get(id)).V.Stop(); return true;
                case "tab.zoom": (await Get(id)).C.ZoomFactor = Math.Max(0.25, Math.Min(5, m.Num("zoom", 1))); return true;
                case "tab.mute": (await Get(id)).V.IsMuted = m.Yes("yes"); return true;
                case "tab.find": await (await Get(id)).Find(m.Str("text"), m.Yes("back"), m.Yes("again")); return true;
                case "tab.eval": return await (await Get(id)).Eval(m.Str("code"), m.Yes("hand"));
                case "accounts": return await Accounts();
                case "tab.past": return await (await Get(id)).Past();
                case "tab.rest": return await (await Get(id)).Rest();
                case "tab.print": (await Get(id)).V.ShowPrintUI(CoreWebView2PrintDialogKind.Browser); return true;
                case "tab.tools": (await Get(id)).V.OpenDevToolsWindow(); return true;
                case "focus": Focus_(m.Yes("page")); return true;

                case "win.min": WindowState = FormWindowState.Minimized; return true;
                case "win.max": WindowState = WindowState == FormWindowState.Maximized ? FormWindowState.Normal : FormWindowState.Maximized; return true;
                case "win.close": Close(); return true;
                case "win.quit": leaving = true; Close(); return true;
                case "win.full": if (active != null || m.Yes("off")) Full(active, !m.Yes("off")); return true;
                case "win.drag": Drag(2); return true;
                case "win.size": Drag(12); return true; // the top edge: Windows does the other three itself
                case "win.title": Text = m.Str("title", "Nerdium"); return true;

                case "dl.set": Downloads.Ask = m.Yes("ask"); Downloads.Folder = m.Str("folder"); return true;
                case "dl": Downloads.Do(m.Str("what"), m.Str("dl"), m.Str("path")); return true;
                case "dl.pick": using (var d = new FolderBrowserDialog { Description = "Where should Nerdium put downloads?" }) return d.ShowDialog(this) == DialogResult.OK ? d.SelectedPath : null;
                case "memory": return await Memory();
                case "clear": await Clear(m.List("what")); return true;
                case "others": return Files.OtherBrowsers();
                case "others.take": return Files.TheirBookmarks(m.Str("who"));
                case "default": Process.Start(new ProcessStartInfo("ms-settings:defaultapps?registeredAppUser=nerdium") { UseShellExecute = true }); return true;
                case "copy": { var t = m.Str("text", ""); if (t != "") Clipboard.SetText(t); return true; }
            }
            throw new Exception("Nerdium doesn't know how to " + what);
        }
        /// <summary>Signed in to Google? To GitHub? Yes or no, going by whether their "you're in" cookie is there. What's in it stays here.</summary>
        async Task<object> Accounts()
        {
            var c = ui.CoreWebView2.CookieManager; bool google = false, github = false;
            foreach (var x in await c.GetCookiesAsync("https://accounts.google.com/")) if (x.Name == "SID") google = true;
            foreach (var x in await c.GetCookiesAsync("https://github.com/")) if (x.Name == "logged_in" && x.Value == "yes") github = true;
            return new Map { { "google", google }, { "github", github } };
        }
        static HashSet<string> Set(List<object> l) { var s = new HashSet<string>(StringComparer.OrdinalIgnoreCase); foreach (var o in l) if (o is string) s.Add((string)o); return s; }
        static string Version() { try { return File.ReadAllText(Path.Combine(Files.App, "VERSION")).Trim(); } catch { return "0"; } }

        // ── tabs ──
        IEnumerable<Page> Awake() { var l = new List<Page>(); foreach (var t in pages.Values) if (t.IsCompleted && !t.IsFaulted) l.Add(t.Result); return l; }
        Task<Page> Get(string id) { Task<Page> t; if (id == null || !pages.TryGetValue(id, out t)) throw new Exception("that tab is asleep"); return t; }
        Task<Page> New(string id, bool priv) { return pages[id] = Page.Make(this, Env, under.Handle, id, priv); }
        async Task Show(string id)
        {
            wanted = id; Page p = null;
            if (id != null) { p = await Get(id); if (wanted != id) return; } // you were quicker than the tab
            var old = active; active = p; Arrange();
            if (p != null) p.Show(true);
            if (old != null && old != p) old.Show(false);
        }
        public async Task<Page> Popup(Page from, bool behind, string url)
        {
            var id = "p" + ++popups + "-" + Environment.TickCount.ToString("x");
            Post(new Map { { "on", "tab.opened" }, { "id", id }, { "from", from.Id }, { "behind", behind }, { "private", from.Private }, { "url", url } });
            return await New(id, from.Private);
        }
        void Focus_(bool page) { InPage = page; if (!ready) return; try { if (page && active != null) active.C.MoveFocus(CoreWebView2MoveFocusReason.Programmatic); else ui.MoveFocus(CoreWebView2MoveFocusReason.Programmatic); } catch { } }

        /// <summary>A shortcut pressed while a page has the keyboard. The interface said which ones it wants.</summary>
        public bool Key(uint vk)
        {
            Func<int, bool> down = k => Native.GetKeyState(k) < 0; string n;
            if (vk >= 'A' && vk <= 'Z' || vk >= '0' && vk <= '9') n = ((char)vk).ToString().ToLowerInvariant();
            else if (vk >= 0x70 && vk <= 0x7B) n = "f" + (vk - 0x6F);
            else switch (vk) { case 0x09: n = "tab"; break; case 0x1B: n = "escape"; break; case 0x20: n = "space"; break; case 0xBB: case 0x6B: n = "="; break; case 0xBD: case 0x6D: n = "-"; break; case 0x60: n = "0"; break; case 0x21: n = "pageup"; break; case 0x22: n = "pagedown"; break; case 0xBC: n = ","; break; default: return false; }
            var combo = (down(0x11) ? "ctrl+" : "") + (down(0x12) ? "alt+" : "") + (down(0x10) ? "shift+" : "") + n;
            if (full && n == "escape" && active != null && !active.V.ContainsFullScreenElement) { Later(1, () => Full(active, false)); return true; }
            if (combo == "escape") { if (keys.Contains(combo)) Post(new Map { { "on", "key" }, { "key", combo } }); return false; } // the page may want it too
            if (!keys.Contains(combo)) return false;
            Post(new Map { { "on", "key" }, { "key", combo } }); return true;
        }

        // ── shape ──
        void Arrange()
        {
            if (!ready || WindowState == FormWindowState.Minimized) return;
            int w = ClientSize.Width, h = ClientSize.Height; double k = K; Func<string, int> n = s => (int)Math.Round(shape.Num(s) * k);
            var all = new Rectangle(0, 0, w, h); bool cover = shape.Yes("cover") && !full;
            var r = full ? all : Rectangle.FromLTRB(n("l"), n("t"), Math.Max(n("l") + 1, w - n("r")), Math.Max(n("t") + 1, h - n("b")));
            under.Bounds = r; if (active != null) active.C.Bounds = new Rectangle(0, 0, r.Width, r.Height);
            top.Bounds = all; ui.Bounds = all;
            var old = top.Region; Region now = null;
            if (!cover)
            {
                now = new Region(all); now.Exclude(r);
                if (!full) foreach (var o in shape.List("pops"))
                    { var p = o as Map; if (p == null) continue; using (var q = Native.Round(Rectangle.FromLTRB((int)Math.Floor(p.Num("x") * k), (int)Math.Floor(p.Num("y") * k), (int)Math.Ceiling((p.Num("x") + p.Num("w")) * k), (int)Math.Ceiling((p.Num("y") + p.Num("h")) * k)), (int)Math.Round(p.Num("r") * k))) now.Union(q); }
            }
            top.Region = now; if (old != null) old.Dispose();
        }
        void Paint_(Map m)
        {
            Paper = ColorTranslator.FromHtml(m.Str("paper", "#ffffff")); BackColor = top.BackColor = under.BackColor = Paper; ui.DefaultBackgroundColor = Paper;
            foreach (var p in Awake()) p.C.DefaultBackgroundColor = Paper;
            Native.Dark(Handle, m.Yes("dark"), ColorTranslator.FromHtml(m.Str("edge", "#cccccc")));
            try { ui.CoreWebView2.Profile.PreferredColorScheme = m.Str("look") == "dark" ? CoreWebView2PreferredColorScheme.Dark : m.Str("look") == "light" ? CoreWebView2PreferredColorScheme.Light : CoreWebView2PreferredColorScheme.Auto; } catch { }
        }
        public void Full(Page p, bool on)
        {
            if (on == full || (on && p != active)) return;
            if (on) { was = WindowState; before = was == FormWindowState.Normal ? Bounds : RestoreBounds; full = true; WindowState = FormWindowState.Normal; FormBorderStyle = FormBorderStyle.None; Bounds = Screen.FromHandle(Handle).Bounds; }
            else { full = false; FormBorderStyle = FormBorderStyle.Sizable; Bounds = before; WindowState = was; }
            Arrange(); Post(new Map { { "on", "full" }, { "full", on } }); Focus_(true);
        }

        /// <summary>Coming back from maximised, Windows Forms adds room for a title bar there isn't, and would grow each time.</summary>
        protected override void SetBoundsCore(int x, int y, int w, int h, BoundsSpecified what) { if (coming && !full && w == normal.Width) h = normal.Height; base.SetBoundsCore(x, y, w, h, what); }
        FormWindowState last; Size normal; bool coming;

        /// <summary>The usual window without its title bar: the interface draws its own. Edges, shadow and snapping stay Windows'.</summary>
        protected override void WndProc(ref Message m)
        {
            if (m.Msg == 0x83 && m.WParam != IntPtr.Zero && !full)
            {
                var r = (Native.Rect)Marshal.PtrToStructure(m.LParam, typeof(Native.Rect)); int t = r.T; base.WndProc(ref m);
                r = (Native.Rect)Marshal.PtrToStructure(m.LParam, typeof(Native.Rect)); r.T = t + (IsZoomed() ? Native.Overhang(DeviceDpi) : 0);
                Marshal.StructureToPtr(r, m.LParam, false); return;
            }
            if (m.Msg == 0x24 && !full) // how big is maximised? The screen without the taskbar
            {
                base.WndProc(ref m); var s = Screen.FromHandle(Handle); Rectangle w = s.WorkingArea, b = s.Bounds; int o = Native.Overhang(DeviceDpi);
                var i = (Native.MinMax)Marshal.PtrToStructure(m.LParam, typeof(Native.MinMax)); i.MaxPosition = new Point(w.X - b.X - o, w.Y - b.Y - o); i.MaxSize = new Point(w.Width + 2 * o, w.Height + 2 * o - (Native.TaskbarHides() ? 1 : 0)); // a sliver, so a hidden taskbar can be found again
                Marshal.StructureToPtr(i, m.LParam, false); return;
            }
            base.WndProc(ref m);
        }
        [DllImport("user32.dll", EntryPoint = "IsZoomed")] static extern bool Zoomed(IntPtr h);
        bool IsZoomed() { return IsHandleCreated && Zoomed(Handle); }
        void Drag(int where) { Native.ReleaseCapture(); var c = Cursor.Position; Native.SendMessage(Handle, 0xA1, (IntPtr)where, (IntPtr)((c.Y << 16) | (c.X & 0xffff))); }
        protected override void OnResize(EventArgs e) { base.OnResize(e); if (WindowState == FormWindowState.Normal && last == WindowState && !full) normal = Size; if (WindowState == FormWindowState.Normal && last != WindowState && IsHandleCreated) { coming = true; BeginInvoke((Action)(() => coming = false)); } last = WindowState; Arrange(); if (ready && !full) Post(new Map { { "on", "win" }, { "max", WindowState == FormWindowState.Maximized }, { "min", WindowState == FormWindowState.Minimized } }); }
        protected override void OnMove(EventArgs e) { base.OnMove(e); if (ready) { ui.NotifyParentWindowPositionChanged(); if (active != null) active.C.NotifyParentWindowPositionChanged(); } }
        protected override void OnDpiChanged(DpiChangedEventArgs e) { base.OnDpiChanged(e); Arrange(); }
        protected override void OnActivated(EventArgs e) { base.OnActivated(e); if (ready) { Later(1, () => Focus_(InPage)); Post(new Map { { "on", "focus" }, { "yes", true } }); } }
        protected override void OnDeactivate(EventArgs e) { base.OnDeactivate(e); Post(new Map { { "on", "focus" }, { "yes", false } }); }
        void Front() { if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal; Activate(); Native.SetForegroundWindow(Handle); }

        // ── where the window was last time ──
        void Place()
        {
            var room = Screen.PrimaryScreen.WorkingArea; Size size = new Size(Math.Min((int)(1280 * K), room.Width * 9 / 10), Math.Min((int)(860 * K), room.Height * 9 / 10));
            Bounds = new Rectangle(room.X + (room.Width - size.Width) / 2, room.Y + (room.Height - size.Height) / 2, size.Width, size.Height);
            try
            {
                var m = Json.Read(Files.Read("window.json") ?? "{}"); var r = new Rectangle((int)m.Num("x"), (int)m.Num("y"), (int)m.Num("w"), (int)m.Num("h"));
                if (r.Width > 300 && r.Height > 200 && Screen.FromRectangle(r).WorkingArea.IntersectsWith(Rectangle.Inflate(r, -80, -80))) Bounds = r;
                if (m.Yes("max")) WindowState = FormWindowState.Maximized;
            }
            catch { /* the first time, or the screen it was on is gone */ }
            if (Testing) { WindowState = FormWindowState.Normal; Bounds = new Rectangle(SystemInformation.VirtualScreen.Right + 200, 40, 1280, 860); }
        }
        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            if (!leaving && ready)
            {
                // the interface gets a moment to write down what's open
                e.Cancel = e.CloseReason == CloseReason.UserClosing || e.CloseReason == CloseReason.None; Post(new Map { { "on", "bye" }, { "fetching", Downloads.Busy } });
                if (e.Cancel) return;
            }
            try { var r = full ? before : WindowState == FormWindowState.Normal ? Bounds : RestoreBounds; Files.Write("window.json", Json.Write(new Map { { "x", r.X }, { "y", r.Y }, { "w", r.Width }, { "h", r.Height }, { "max", WindowState == FormWindowState.Maximized || full && was == FormWindowState.Maximized } })); } catch { }
            base.OnFormClosing(e);
        }
        protected override void OnFormClosed(FormClosedEventArgs e) { ready = false; Microsoft.Win32.SystemEvents.UserPreferenceChanged -= Look; ear.DestroyHandle(); DropAll(); if (ui != null) try { ui.Close(); } catch { } base.OnFormClosed(e); }

        // ── small jobs ──
        /// <summary>Do this in a moment. The clock only runs while there's something waiting for it.</summary>
        public void Later(int ms, Action a) { later.Add(new KeyValuePair<DateTime, Action>(DateTime.UtcNow.AddMilliseconds(ms), a)); if (ms <= 1) BeginInvoke((Action)Tick); else clock.Start(); }
        void Tick()
        {
            var now = DateTime.UtcNow.AddMilliseconds(1); var due = new List<Action>();
            for (int i = 0; i < later.Count; i++) if (later[i].Key <= now) { due.Add(later[i].Value); later.RemoveAt(i--); }
            if (later.Count == 0) clock.Stop(); foreach (var a in due) try { a(); } catch { }
        }
        async Task<object> Memory()
        {
            long self = Native.Memory(Process.GetCurrentProcess().Id), all = self; var tabs = new Map(); var kinds = new Map { { "window", self } };
            var frames = new Dictionary<uint, Page>(); foreach (var p in Awake()) try { frames[p.V.FrameId] = p; } catch { }
            foreach (var x in await Env.GetProcessExtendedInfosAsync())
            {
                long m = Native.Memory(x.ProcessInfo.ProcessId); all += m; var kind = x.ProcessInfo.Kind.ToString(); var mine = new List<string>(); bool shell = false;
                foreach (var f in x.AssociatedFrameInfos) { Page p; if (frames.TryGetValue(f.FrameId, out p)) mine.Add(p.Id); else if (f.FrameId == ui.CoreWebView2.FrameId) shell = true; }
                foreach (var id in mine) tabs[id] = tabs.Num(id) + m / mine.Count;
                if (shell) kind = "Interface"; kinds[kind] = kinds.Num(kind) + m;
            }
            return new Map { { "all", all }, { "tabs", tabs }, { "kinds", kinds } };
        }
        async Task Clear(List<object> what)
        {
            CoreWebView2BrowsingDataKinds k = 0;
            if (what.Contains("cookies")) k |= CoreWebView2BrowsingDataKinds.AllSite; if (what.Contains("cache")) k |= CoreWebView2BrowsingDataKinds.DiskCache | CoreWebView2BrowsingDataKinds.CacheStorage;
            if (what.Contains("forms")) k |= CoreWebView2BrowsingDataKinds.GeneralAutofill;
            if (what.Contains("history")) k |= CoreWebView2BrowsingDataKinds.BrowsingHistory | CoreWebView2BrowsingDataKinds.DownloadHistory;
            if (k != 0) await ui.CoreWebView2.Profile.ClearBrowsingDataAsync(k);
        }
    }
}
