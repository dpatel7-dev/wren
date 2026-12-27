# The test site, for Windows: a few pages with places to sign in, on this PC only. The right password is "right-horse-9".
param([int]$Port = 9380)
$pages = Get-Content "$PSScriptRoot\site\pages.json" -Raw -Encoding UTF8 | ConvertFrom-Json; $l = New-Object Net.HttpListener; $l.Prefixes.Add("http://localhost:$Port/"); $l.Start()
while ($l.IsListening) {
  $c = $l.GetContext(); $r = $c.Response; $path = $c.Request.Url.AbsolutePath; $form = if ($c.Request.HasEntityBody) { (New-Object IO.StreamReader $c.Request.InputStream).ReadToEnd() } else { '' }
  if ($path -eq '/stop') { $r.Close(); $l.Stop(); break }
  if ($path -eq '/in') { $r.Redirect($(if ($form -match 'right-horse-9') { '/welcome' } else { '/login' })) } elseif ($path -eq '/joined') { $r.Redirect('/welcome') }
  else { $p = $pages.$path; if (-not $p) { $r.StatusCode = 404; $p = '<title>No</title>' }; $b = [Text.Encoding]::UTF8.GetBytes("<!doctype html><meta charset=utf-8>$p"); $r.ContentType = 'text/html'; $r.Headers['Cache-Control'] = 'no-store'; $r.OutputStream.Write($b, 0, $b.Length) }
  $r.Close()
}
