// One tab that's awake. A tab that's asleep doesn't have one of these: it's only a name in the strip, and costs nothing.
//
// Pages can't talk to Nerdium. There is no channel from a page to this program at all: Nerdium asks, in a world of its
// own that the page's scripts can't see, and treats whatever comes back as plain words.

using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

namespace nerdium
{
    class Page
    {
        public readonly string Id; public readonly bool Private;
        public readonly CoreWebView2Controller C; public readonly CoreWebView2 V;
        readonly Window win; string going; int blocked; bool telling; double findAt;
        public bool Shown;

        public static async Task<Page> Make(Window win, CoreWebView2Environment env, IntPtr parent, string id, bool priv)
        {
            var o = env.CreateCoreWebView2ControllerOptions(); o.IsInPrivateModeEnabled = priv;
            return new Page(win, id, priv, await env.CreateCoreWebView2ControllerAsync(parent, o));
        }

        void Say(string on, Map m = null) { m = m ?? new Map(); m["on"] = on; m["id"] = Id; win.Post(m); }

        Page(Window win, string id, bool priv, CoreWebView2Controller c)
        {
            this.win = win; Id = id; Private = priv; C = c; V = c.CoreWebView2;
            c.IsVisible = false; c.DefaultBackgroundColor = win.Paper; Window.Scaled(c);
            var s = V.Settings;
            s.IsWebMessageEnabled = false; s.AreHostObjectsAllowed = false; s.IsStatusBarEnabled = false;
            s.IsPasswordAutosaveEnabled = false; s.IsGeneralAutofillEnabled = !priv; // passwords are Nerdium's own business: Vault.cs
            s.IsSwipeNavigationEnabled = true; s.IsPinchZoomEnabled = true;

            V.NavigationStarting += (o, e) =>
            {
                // the interface's own address is not a place on the web, and a page can't send you there
                if (e.Uri.StartsWith(Window.Here, StringComparison.OrdinalIgnoreCase)) { e.Cancel = true; return; }
                if (Raise(e)) return; going = e.Uri; blocked = 0;
                Say("tab.start", new Map { { "url", e.Uri }, { "user", e.IsUserInitiated }, { "again", e.IsRedirected } });
            };
            V.ContentLoading += (o, e) => { turn++; if (!e.IsErrorPage) { raised = null; raise++; } Say("tab.shown", new Map { { "error", e.IsErrorPage } }); };
            V.SourceChanged += (o, e) => { Where(); if (!e.IsNewDocument) Signs(turn, 900, false); };
            V.HistoryChanged += (o, e) => Where();
            V.DocumentTitleChanged += (o, e) => Say("tab.title", new Map { { "title", V.DocumentTitle } });
            V.DOMContentLoaded += (o, e) => { Say("tab.dom"); Signs(turn, 400, true); Watch(turn); };
            V.NavigationCompleted += (o, e) =>
            {
                if (skip.Remove(e.NavigationId)) return; // the http one we turned down ourselves
                if (!e.IsSuccess && raised != null && e.WebErrorStatus != CoreWebView2WebErrorStatus.HostNameNotResolved && e.WebErrorStatus != CoreWebView2WebErrorStatus.Disconnected && e.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled) { NoHttps(); return; }
                Say("tab.done", new Map { { "ok", e.IsSuccess }, { "why", e.IsSuccess ? null : e.WebErrorStatus.ToString() }, { "status", e.HttpStatusCode }, { "url", V.Source } });
            };
            V.FaviconChanged += async (o, e) => await Icon();
            V.IsDocumentPlayingAudioChanged += (o, e) => Sound(); V.IsMutedChanged += (o, e) => Sound();
            V.StatusBarTextChanged += (o, e) => { if (Shown) Say("tab.hover", new Map { { "text", V.StatusBarText } }); };
            V.ContainsFullScreenElementChanged += (o, e) => win.Full(this, V.ContainsFullScreenElement);
            V.WindowCloseRequested += (o, e) => Say("tab.bye");
            V.ProcessFailed += (o, e) => { if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) Say("tab.crash"); };
            V.NewWindowRequested += NewWindow;
            V.ContextMenuRequested += Menu;
            V.DownloadStarting += (o, e) => win.Downloads.Start(this, e);
            V.WebResourceRequested += Asked;
            c.ZoomFactorChanged += (o, e) => Say("tab.zoom", new Map { { "zoom", c.ZoomFactor } });
            c.AcceleratorKeyPressed += (o, e) => { if ((e.KeyEventKind == CoreWebView2KeyEventKind.KeyDown || e.KeyEventKind == CoreWebView2KeyEventKind.SystemKeyDown) && win.Key(e.VirtualKey)) e.Handled = true; };
            c.GotFocus += (o, e) => win.InPage = true;
            V.Find.MatchCountChanged += (o, e) => Found(); V.Find.ActiveMatchIndexChanged += (o, e) => Found();
            V.PermissionRequested += MayI;
            Guard(); Careful();
        }

        // ── being careful ──
        public void Careful() { try { V.Settings.IsReputationCheckingRequired = win.Smart; V.Profile.PreferredTrackingPreventionLevel = win.Track; } catch { /* an older engine: it keeps its own ways */ } }
        string raised, plain; int raise, turn; DateTime raisedAt; bool closed; readonly HashSet<ulong> skip = new HashSet<ulong>();
        static bool Near(Uri u) { return u.IsLoopback || u.HostNameType != UriHostNameType.Dns || !u.Host.Contains(".") || System.Text.RegularExpressions.Regex.IsMatch(u.Host, @"\.(localhost|test|local|internal|home\.arpa)\z", System.Text.RegularExpressions.RegexOptions.IgnoreCase); }
        /// <summary>An open http address: try the private one instead. If it isn't there, the interface asks you first.</summary>
        bool Raise(CoreWebView2NavigationStartingEventArgs e)
        {
            Uri u; if (!win.Https || !Uri.TryCreate(e.Uri, UriKind.Absolute, out u) || u.Scheme != "http" || Near(u) || win.Plain.Contains(u.Host)) return false;
            e.Cancel = true; skip.Add(e.NavigationId); var safe = "https" + e.Uri.Substring(4);
            if (raised == safe && (DateTime.UtcNow - raisedAt).TotalSeconds < 15) { win.Later(1, NoHttps); return true; } // it sent us straight back
            raised = safe; plain = e.Uri; raisedAt = DateTime.UtcNow; int mine = ++raise; win.Later(1, () => { if (mine == raise && !closed) V.Navigate(safe); }); win.Later(6000, () => { if (mine == raise && raised != null && !closed) { V.Stop(); NoHttps(); } }); return true;
        }
        void NoHttps() { raised = null; raise++; if (!closed) Say("tab.nohttps", new Map { { "url", plain } }); }
        public void GoPlain(string url) { Uri u; if (!Uri.TryCreate(url, UriKind.Absolute, out u) || u.Scheme != "http") return; win.Plain.Add(u.Host); raised = null; raise++; V.Navigate(url); }

        readonly List<string> asking = new List<string>(); static int perms;
        /// <summary>"May I use your camera?" The question goes to the interface, and the page waits.</summary>
        void MayI(object o, CoreWebView2PermissionRequestedEventArgs e)
        {
            var kind = e.PermissionKind; if (kind == CoreWebView2PermissionKind.Autoplay || kind == CoreWebView2PermissionKind.UnknownPermission) return;
            e.SavesInProfile = false; var wait = e.GetDeferral(); var k = "m" + ++perms; asking.Add(k);
            win.Perms[k] = yes => { asking.Remove(k); try { e.State = yes ? CoreWebView2PermissionState.Allow : CoreWebView2PermissionState.Deny; wait.Complete(); } catch { } };
            Say("tab.perm", new Map { { "perm", k }, { "kind", kind.ToString() }, { "url", e.Uri } });
        }
        public async Task ForgetSite(string host)
        {
            if (host == "") return; var all = await V.CookieManager.GetCookiesAsync(null); var sent = await V.CookieManager.GetCookiesAsync("https://" + host + "/"); foreach (var c in sent) V.CookieManager.DeleteCookie(c);
            foreach (var c in all) { var d = c.Domain.TrimStart('.'); if (d.Equals(host, StringComparison.OrdinalIgnoreCase) || d.EndsWith("." + host, StringComparison.OrdinalIgnoreCase)) V.CookieManager.DeleteCookie(c); }
            foreach (var a in new[] { "https://", "https://www.", "http://" }) try { await Tool("Storage.clearDataForOrigin", new Map { { "origin", a + host }, { "storageTypes", "all" } }); } catch { }
        }

        // ── signing in ── (ui/login.js is the half that runs in the page, in Nerdium's own world)
        static string half; Task<object> InPage(string call) { half = half ?? File.ReadAllText(Path.Combine(Files.App, "ui", "login.js")); return Eval("(() => {" + half + "\nreturn " + call + "; })()"); }
        /// <summary>The site, if this is a place a password may be used at all: over a private connection, or on this very PC.</summary>
        string Trusted() { Uri u; if (!Uri.TryCreate(V.Source, UriKind.Absolute, out u) || !(u.Scheme == "https" || u.Scheme == "http" && u.IsLoopback)) return null; return Vault.SiteOf(V.Source); }
        /// <summary>A page of search results. Nobody signs in there, so there's nothing to look for, and it's left to load in peace.</summary>
        bool Results() { return System.Text.RegularExpressions.Regex.IsMatch(V.Source ?? "", @"\Ahttps://(www\.google\.[a-z.]+/(search|sorry)|duckduckgo\.com/|www\.bing\.com/search|search\.brave\.com/|www\.ecosia\.org/search|www\.startpage\.com/)"); }
        async void Signs(int mine, int wait, bool again)
        {
            if (Results()) return;
            try
            {
                await Task.Delay(wait); if (closed || mine != turn || V.IsSuspended) return; var site = Trusted(); if (site == null) return; var l = await InPage("look()") as Map; if (l == null || mine != turn || closed) return; var mineHere = win.Vault.For(site);
                if (l.Yes("has") || l.Yes("name") && mineHere.Count > 0) { var users = new List<object>(); foreach (var x in mineHere) users.Add(new Map { { "id", x.Id }, { "user", x.User } }); Say("tab.login", new Map { { "users", users }, { "fresh", l.Yes("fresh") } }); }
                else if (again) Signs(mine, 1700, false);
            }
            catch { /* the page went somewhere else */ }
        }
        async void Watch(int mine)
        {
            if (Private || Results()) return;
            try
            {
                while (mine == turn && !closed && win.Keep && Trusted() != null)
                {
                    var g = await InPage("watch()") as Map; if (g == null || closed) return; var site = Vault.SiteOf(g.Str("host")); if (site == null) return; string user = g.Str("user", "").Trim(), pass = g.Str("pass", ""); KeyValuePair<DateTime, string> before;
                    if (pass == "") { if (user != "") win.Names[site] = new KeyValuePair<DateTime, string>(DateTime.UtcNow, user); }
                    else { if (user == "" && win.Names.TryGetValue(site, out before) && (DateTime.UtcNow - before.Key).TotalMinutes < 10) user = before.Value; Judge(site, user, pass, V.Source, 0, ++judged); }
                    await Task.Delay(600);
                }
            }
            catch { /* the page went somewhere else */ }
        }
        /// <summary>Did it work? If there's still a password box in the same place after a while, it probably didn't, and it isn't worth keeping.
        /// Trying again takes the place of the try before, or a mistyped one would look right once the next one gets you in.</summary>
        int judged;
        async void Judge(string site, string user, string pass, string at, int tries, int mine)
        {
            try
            {
                await Task.Delay(1500); if (closed || !win.Keep || mine != judged) return; bool still = false; Uri a, b;
                if (Uri.TryCreate(at, UriKind.Absolute, out a) && Uri.TryCreate(V.Source, UriKind.Absolute, out b) && a.AbsolutePath == b.AbsolutePath && a.Host == b.Host) try { var l = await InPage("look()") as Map; still = l != null && l.Yes("has"); } catch { }
                if (still) { if (tries < 5) Judge(site, user, pass, at, tries + 1, mine); return; }
                if (mine != judged) return;
                var ask = win.Vault.Offer(site, user, pass); if (ask != null) { ask["on"] = "vault.ask"; ask["id"] = Id; win.Post(ask); }
            }
            catch { /* closed in the meantime */ }
        }
        public async Task<bool> FillIn(Login l)
        {
            if (Trusted() != l.Site) throw new Exception("That password is for " + l.Site + ", and this isn’t it");
            return true.Equals(await InPage("fill(" + Json.Write(l.Site) + "," + Json.Write(l.User) + "," + Json.Write(l.Pass) + ")"));
        }
        public async Task<bool> MadeUp(string pass) { var site = Trusted(); if (site == null) throw new Exception("Not on a page without a private connection"); return true.Equals(await InPage("use(" + Json.Write(site) + "," + Json.Write(pass) + ")")); }

        void Where() { Say("tab.url", new Map { { "url", V.Source }, { "back", V.CanGoBack }, { "fwd", V.CanGoForward } }); }
        void Sound() { Say("tab.sound", new Map { { "playing", V.IsDocumentPlayingAudio }, { "muted", V.IsMuted } }); }
        async Task Icon()
        {
            try
            {
                if (string.IsNullOrEmpty(V.FaviconUri)) { Say("tab.icon", new Map { { "icon", null } }); return; }
                using (var s = await V.GetFaviconAsync(CoreWebView2FaviconImageFormat.Png)) using (var m = new MemoryStream())
                {
                    if (s == null) return; s.CopyTo(m); if (m.Length == 0) return;
                    Say("tab.icon", new Map { { "icon", "data:image/png;base64," + Convert.ToBase64String(Small(m)) } });
                }
            }
            catch { /* the tab closed, or the picture is broken: it keeps its letter */ }
        }
        /// <summary>Some sites' icons are huge. The tabs show them at 16, so 32 is plenty for any screen.</summary>
        static byte[] Small(MemoryStream m)
        {
            if (m.Length < 4096) return m.ToArray();
            m.Position = 0;
            using (var big = new Bitmap(m)) using (var b = new Bitmap(32, 32)) using (var g = Graphics.FromImage(b)) using (var o = new MemoryStream())
            { g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic; g.PixelOffsetMode = System.Drawing.Drawing2D.PixelOffsetMode.HighQuality; g.DrawImage(big, 0, 0, 32, 32); b.Save(o, System.Drawing.Imaging.ImageFormat.Png); return o.ToArray(); }
        }

        // ── ads and trackers ──
        // Asking about every request would slow every page down. Instead the engine is told which addresses matter,
        // and only those ever get here.
        readonly List<string> filters = new List<string>();
        public void Guard()
        {
            foreach (var f in filters) V.RemoveWebResourceRequestedFilter(f, CoreWebView2WebResourceContext.All, CoreWebView2WebResourceRequestSourceKinds.All);
            filters.Clear();
            foreach (var h in win.Blocked) { var f = "*://*" + h + "/*"; V.AddWebResourceRequestedFilter(f, CoreWebView2WebResourceContext.All, CoreWebView2WebResourceRequestSourceKinds.All); filters.Add(f); }
        }
        void Asked(object o, CoreWebView2WebResourceRequestedEventArgs e)
        {
            Uri u; if (e.Request.Uri == going || !Uri.TryCreate(e.Request.Uri, UriKind.Absolute, out u)) return; // you asked to go there yourself
            if (!Under(u.Host, win.Blocked)) return;
            Uri at; if (Uri.TryCreate(V.Source, UriKind.Absolute, out at) && (Under(at.Host, win.Allowed) || Under(at.Host, win.Blocked))) return;
            e.Response = win.No; blocked++;
            if (telling) return; telling = true;
            win.Later(400, () => { telling = false; Say("tab.blocked", new Map { { "n", blocked } }); });
        }
        static bool Under(string host, HashSet<string> set)
        {
            for (; ; ) { if (set.Contains(host)) return true; int dot = host.IndexOf('.'); if (dot < 0) return false; host = host.Substring(dot + 1); }
        }

        // ── pages that open other pages ──
        async void NewWindow(object o, CoreWebView2NewWindowRequestedEventArgs e)
        {
            e.Handled = true;
            if (!e.IsUserInitiated) { Say("tab.popup", new Map { { "url", e.Uri } }); return; }
            bool behind = Native.GetAsyncKeyState(0x11) < 0 || (Native.GetAsyncKeyState(0x04) & 0x8001) != 0; // Ctrl, or the middle button
            using (var wait = e.GetDeferral())
                try { var p = await win.Popup(this, behind, e.Uri); e.NewWindow = p.V; } catch { }
        }

        // ── the right-click menu: the engine's own, without the clutter, and with Nert' few things ──
        static readonly HashSet<string> Clutter = new HashSet<string> { "openLinkInNewWindow", "share", "webCapture", "webSelect", "createQrCode", "sendTabToSelf", "readAloud", "openLinkInNewPrivateWindow" };
        void Menu(object o, CoreWebView2ContextMenuRequestedEventArgs e)
        {
            var items = e.MenuItems; var t = e.ContextMenuTarget; int at = 0;
            for (int i = items.Count - 1; i >= 0; i--) if (Clutter.Contains(items[i].Name)) items.RemoveAt(i);
            Action<string, Action> add = (label, run) =>
            {
                var it = win.Env.CreateContextMenuItem(label, null, CoreWebView2ContextMenuItemKind.Command);
                it.CustomItemSelected += (x, y) => win.Later(1, run); items.Insert(at++, it);
            };
            if (t.HasLinkUri) { var u = t.LinkUri; add("Open in a new tab", () => Say("menu.open", new Map { { "url", u } })); if (!Private) add("Open in a private tab", () => Say("menu.open", new Map { { "url", u }, { "private", true } })); }
            if (t.HasSelection && !t.IsEditable) { var s = t.SelectionText; var cut = s.Trim().Replace("\n", " "); if (cut.Length > 28) cut = cut.Substring(0, 27) + "…"; if (cut.Length > 0) add("Look up “" + cut.Replace("&", "&&") + "”", () => Say("menu.search", new Map { { "text", s } })); }
            if (!t.HasLinkUri && !t.HasSelection && !t.IsEditable) { add("The gist", () => Say("menu.job", new Map { { "job", "gist" } })); add("Remove something from this page", () => Say("menu.job", new Map { { "job", "zap" } })); }
            if (at > 0 && items.Count > at) items.Insert(at, win.Env.CreateContextMenuItem("", null, CoreWebView2ContextMenuItemKind.Separator));
        }

        // ── finding words on the page ──
        public async Task Find(string text, bool back, bool again)
        {
            if (string.IsNullOrEmpty(text)) { V.Find.Stop(); return; }
            if (again) { if (back) V.Find.FindPrevious(); else V.Find.FindNext(); return; }
            var o = win.Env.CreateFindOptions(); o.FindTerm = text; o.SuppressDefaultFindDialog = true; o.ShouldHighlightAllMatches = true;
            await V.Find.StartAsync(o); Found();
        }
        void Found() { Say("tab.found", new Map { { "n", V.Find.MatchCount }, { "at", findAt = V.Find.ActiveMatchIndex } }); }

        // ── asking the page something, in Nerdium's own world ──
        async Task<Map> Tool(string method, Map m) { return Json.Read(await V.CallDevToolsProtocolMethodAsync(method, Json.Write(m))); }
        /// <summary>Just as one page makes way for the next, the engine can turn a question down ("Class not registered"). If it did so at once,
        /// the question never ran, so ask again. Not when it was meant as your click (hand): that must never happen twice.</summary>
        public async Task<object> Eval(string code, bool hand = false)
        {
            Map r;
            for (int i = 0; ; i++)
            {
                var asked = DateTime.UtcNow;
                try
                {
                    var frame = (await Tool("Page.getFrameTree", new Map())).Sub("frameTree").Sub("frame").Str("id");
                    var world = (await Tool("Page.createIsolatedWorld", new Map { { "frameId", frame }, { "worldName", "nerdium" } })).Num("executionContextId"); asked = DateTime.UtcNow;
                    r = await Tool("Runtime.evaluate", new Map { { "expression", code }, { "contextId", world }, { "awaitPromise", true }, { "returnByValue", true }, { "userGesture", hand } }); break;
                }
                catch (Exception) { if (hand || closed || i == 4 || (DateTime.UtcNow - asked).TotalMilliseconds > 400) throw; }
                await Task.Delay(150);
            }
            if (r.ContainsKey("exceptionDetails")) throw new Exception(r.Sub("exceptionDetails").Sub("exception").Str("description", "the page said no"));
            object v; r.Sub("result").TryGetValue("value", out v); return v;
        }
        /// <summary>Where Back and Forward would go, so a tab can remember that while it sleeps.</summary>
        public async Task<object> Past() { return await Tool("Page.getNavigationHistory", new Map()); }

        public async Task<bool> Rest()
        {
            if (Shown || V.IsDocumentPlayingAudio) return false;
            V.MemoryUsageTargetLevel = CoreWebView2MemoryUsageTargetLevel.Low; return await V.TrySuspendAsync();
        }
        public void Show(bool on)
        {
            Shown = on; if (on) V.MemoryUsageTargetLevel = CoreWebView2MemoryUsageTargetLevel.Normal; C.IsVisible = on;
        }
        public void Close() { Shown = false; closed = true; turn++; foreach (var k in asking.ToArray()) { Action<bool> f; if (win.Perms.TryGetValue(k, out f)) { win.Perms.Remove(k); f(false); } } try { C.Close(); } catch { } }
    }
}
