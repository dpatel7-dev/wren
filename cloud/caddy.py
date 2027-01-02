#!/usr/bin/env python3
"""Writes Caddy's settings. Each domain gets the website, cloud. and dashboard. The machine's first name (its number, at sslip.io) keeps working after you get a real one."""
import sys

APP, GET = '/opt/nerdium', 'https://github.com/dpatel7-dev/nerdium/releases/latest/download'
SAFE = 'header {\n\t\tStrict-Transport-Security "max-age=31536000"\n\t\tX-Content-Type-Options nosniff\n\t\tReferrer-Policy strict-origin-when-cross-origin\n\t\tX-Frame-Options DENY\n\t\t-Server\n\t}'
names = list(dict.fromkeys(n for n in sys.argv[1:] if n and not n.startswith('.'))); real = not names[0].endswith('.sslip.io')
every = lambda s='': ', '.join(s + n for n in names)
print(f'''{every()} {{
	{SAFE}
	encode zstd gzip
	handle_path /download/* {{
		redir {GET}{{uri}} 302
	}}
	root * {APP}/docs
	file_server
}}

{every("cloud.")} {{
	{SAFE}
	handle /style.css {{
		root * {APP}/cloud/dashboard
		file_server
	}}
	handle /fonts/* {{
		root * {APP}/docs
		file_server
	}}
	handle {{
		reverse_proxy 127.0.0.1:8723
	}}
}}

{every("dashboard.")} {{
	{SAFE}
	encode zstd gzip
	@api path /v1/* /link/* /auth/*
	handle @api {{
		reverse_proxy 127.0.0.1:8723
	}}
	handle /fonts/* {{
		root * {APP}/docs
		file_server
	}}
	handle {{
		root * {APP}/cloud/dashboard
		file_server
	}}
}}''')
if real:
    print(f'\nwww.{names[0]} {{\n\tredir https://{names[0]}{{uri}} permanent\n}}')
