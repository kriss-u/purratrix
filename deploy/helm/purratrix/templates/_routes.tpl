{{/*
The paths the API answers, everything else going to the web app: the split Caddy makes in the Docker deployment. Keep this list in step with
deploy/caddy/Caddyfile and the web app's rewrites (apps/web/next.config.ts). Prefix paths match whole segments, so /auth
matches /auth/callback but not /authors.
*/}}
{{- define "purratrix.apiPaths" -}}
- { path: /graphql, type: Exact }
- { path: /auth, type: Prefix }
- { path: /uploads, type: Prefix }
- { path: /mcp, type: Exact }
- { path: /.well-known/oauth-protected-resource, type: Prefix }
- { path: /reminders/one-click, type: Exact }
- { path: /calendar, type: Prefix }
{{- end -}}
